-- MeroHisab: transaction PIN security
-- Requires: supabase/migrations/0001_initial_schema.sql
--
-- Adds a 4-digit transaction PIN (stored as a bcrypt hash) that gates
-- destructive/sensitive actions: deleting all financial data and editing
-- recent activity. The hash lives in a separate, locked-down table so it
-- never leaves the database; all reads/writes go through security-definer
-- functions scoped to auth.uid().

-- ---------------------------------------------------------------------------
-- Clean up any earlier attempt that put the hash on profiles
-- ---------------------------------------------------------------------------

alter table public.profiles drop column if exists pin_hash;

-- Restore the normal table-level SELECT on profiles in case a column-level
-- revoke was applied (PostgREST relies on `select *`).
grant select on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Secret storage: one row per user, never readable by the client
-- ---------------------------------------------------------------------------

create table if not exists public.profile_secrets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pin_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profile_secrets enable row level security;
-- Intentionally NO policies for `authenticated`: the client can never read or
-- write this table directly. Only the security-definer functions below touch
-- it (they run as the function owner and bypass RLS).
revoke all on public.profile_secrets from authenticated;

drop trigger if exists profile_secrets_set_updated_at on public.profile_secrets;
create trigger profile_secrets_set_updated_at
  before update on public.profile_secrets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- PIN management (security definer: only ever touches auth.uid()'s row)
-- ---------------------------------------------------------------------------

create or replace function public.set_user_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'PIN must be exactly 4 digits';
  end if;

  insert into public.profile_secrets (user_id, pin_hash)
  values (auth.uid(), extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (user_id) do update
    set pin_hash = excluded.pin_hash;
end;
$$;

create or replace function public.verify_user_pin(p_pin text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select pin_hash is not null
       and extensions.crypt(p_pin, pin_hash) = pin_hash
    from public.profile_secrets
    where user_id = auth.uid()
  ), false);
$$;

create or replace function public.clear_user_pin()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profile_secrets set pin_hash = null where user_id = auth.uid();
end;
$$;

create or replace function public.has_user_pin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select pin_hash is not null
    from public.profile_secrets
    where user_id = auth.uid()
  ), false);
$$;

-- ---------------------------------------------------------------------------
-- Replace delete_user_financial_data with a PIN-gated version
-- ---------------------------------------------------------------------------

drop function if exists public.delete_user_financial_data();

create or replace function public.delete_user_financial_data(p_pin text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.verify_user_pin(p_pin) then
    raise exception 'Invalid PIN';
  end if;

  delete from public.savings_contributions where user_id = auth.uid();
  delete from public.savings_goals where user_id = auth.uid();
  delete from public.loan_repayments where user_id = auth.uid();
  delete from public.loans where user_id = auth.uid();
  delete from public.recurring_expenses where user_id = auth.uid();
  delete from public.budgets where user_id = auth.uid();
  delete from public.transactions where user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

grant execute on function public.set_user_pin(text) to authenticated;
grant execute on function public.verify_user_pin(text) to authenticated;
grant execute on function public.clear_user_pin() to authenticated;
grant execute on function public.has_user_pin() to authenticated;
grant execute on function public.delete_user_financial_data(text) to authenticated;