-- MeroHisab initial schema
-- Run this in the Supabase SQL editor, or with `supabase db push` after `supabase link`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  email text not null default '',
  bio text not null default '',
  currency text not null default 'रू',
  theme text not null default 'dark' check (theme in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  color text not null default '#10b981',
  icon text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, kind, name)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  category_id uuid references public.categories (id) on delete set null,
  date date not null default current_date,
  note text not null default '',
  source text not null default '',
  recurring_id uuid,
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  category_id uuid references public.categories (id) on delete set null,
  note text not null default '',
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date not null default current_date,
  end_date date,
  next_run_date date not null default current_date,
  last_generated_date date,
  is_active boolean not null default true,
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.transactions
  drop constraint if exists transactions_recurring_id_fkey;
alter table public.transactions
  add constraint transactions_recurring_id_fkey
  foreign key (recurring_id) references public.recurring_expenses (id) on delete set null;

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null,
  category_id uuid references public.categories (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_month_is_first_of_month
    check (month = date_trunc('month', month)::date)
);

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  direction text not null check (direction in ('borrow', 'lend')),
  counterparty text not null,
  principal_amount numeric(14, 2) not null check (principal_amount > 0),
  date date not null default current_date,
  due_date date,
  status text not null default 'pending'
    check (status in ('pending', 'partially_repaid', 'repaid', 'cancelled')),
  note text not null default '',
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loan_repayments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  target_amount numeric(14, 2) not null check (target_amount > 0),
  target_date date,
  status text not null default 'active'
    check (status in ('active', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists categories_user_kind_idx
  on public.categories (user_id, kind);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc);
create index if not exists transactions_user_type_idx
  on public.transactions (user_id, type);
create index if not exists transactions_category_idx
  on public.transactions (category_id);
create unique index if not exists transactions_user_legacy_idx
  on public.transactions (user_id, legacy_id)
  where legacy_id is not null;

create index if not exists recurring_user_active_idx
  on public.recurring_expenses (user_id, is_active, next_run_date);
create unique index if not exists recurring_user_legacy_idx
  on public.recurring_expenses (user_id, legacy_id)
  where legacy_id is not null;

create index if not exists budgets_user_month_idx
  on public.budgets (user_id, month);
create unique index if not exists budgets_user_month_overall_idx
  on public.budgets (user_id, month)
  where category_id is null;
create unique index if not exists budgets_user_month_category_idx
  on public.budgets (user_id, month, category_id)
  where category_id is not null;

create index if not exists loans_user_direction_idx
  on public.loans (user_id, direction, status);
create index if not exists loans_user_date_idx
  on public.loans (user_id, date desc);
create unique index if not exists loans_user_legacy_idx
  on public.loans (user_id, legacy_id)
  where legacy_id is not null;

create index if not exists loan_repayments_loan_idx
  on public.loan_repayments (loan_id);
create index if not exists loan_repayments_user_date_idx
  on public.loan_repayments (user_id, date desc);

create index if not exists savings_goals_user_status_idx
  on public.savings_goals (user_id, status);
create index if not exists savings_contributions_goal_idx
  on public.savings_contributions (goal_id);
create index if not exists savings_contributions_user_date_idx
  on public.savings_contributions (user_id, date desc);

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists transactions_set_updated_at on public.transactions;
create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

drop trigger if exists recurring_expenses_set_updated_at on public.recurring_expenses;
create trigger recurring_expenses_set_updated_at
  before update on public.recurring_expenses
  for each row execute function public.set_updated_at();

drop trigger if exists budgets_set_updated_at on public.budgets;
create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

drop trigger if exists loans_set_updated_at on public.loans;
create trigger loans_set_updated_at
  before update on public.loans
  for each row execute function public.set_updated_at();

drop trigger if exists savings_goals_set_updated_at on public.savings_goals;
create trigger savings_goals_set_updated_at
  before update on public.savings_goals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New-user bootstrap: profile + default categories
-- ---------------------------------------------------------------------------

create or replace function public.seed_default_categories(p_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.categories (user_id, name, kind, is_default)
  values
    (p_user_id, 'Food', 'expense', true),
    (p_user_id, 'Transport', 'expense', true),
    (p_user_id, 'Shopping', 'expense', true),
    (p_user_id, 'Health', 'expense', true),
    (p_user_id, 'Other', 'expense', true),
    (p_user_id, 'Salary', 'income', true),
    (p_user_id, 'Freelance', 'income', true),
    (p_user_id, 'Gift', 'income', true),
    (p_user_id, 'Investments', 'income', true),
    (p_user_id, 'Refund', 'income', true),
    (p_user_id, 'Other', 'income', true)
  on conflict (user_id, kind, name) do nothing;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, first_name, last_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;

  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.budgets enable row level security;
alter table public.loans enable row level security;
alter table public.loan_repayments enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_contributions enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (id = auth.uid());

-- categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories
  for select using (user_id = auth.uid());
drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert with check (user_id = auth.uid());
drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete using (user_id = auth.uid());

-- transactions
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using (user_id = auth.uid());
drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert with check (user_id = auth.uid());
drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete using (user_id = auth.uid());

-- recurring_expenses
drop policy if exists "recurring_expenses_select_own" on public.recurring_expenses;
create policy "recurring_expenses_select_own" on public.recurring_expenses
  for select using (user_id = auth.uid());
drop policy if exists "recurring_expenses_insert_own" on public.recurring_expenses;
create policy "recurring_expenses_insert_own" on public.recurring_expenses
  for insert with check (user_id = auth.uid());
drop policy if exists "recurring_expenses_update_own" on public.recurring_expenses;
create policy "recurring_expenses_update_own" on public.recurring_expenses
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "recurring_expenses_delete_own" on public.recurring_expenses;
create policy "recurring_expenses_delete_own" on public.recurring_expenses
  for delete using (user_id = auth.uid());

-- budgets
drop policy if exists "budgets_select_own" on public.budgets;
create policy "budgets_select_own" on public.budgets
  for select using (user_id = auth.uid());
drop policy if exists "budgets_insert_own" on public.budgets;
create policy "budgets_insert_own" on public.budgets
  for insert with check (user_id = auth.uid());
drop policy if exists "budgets_update_own" on public.budgets;
create policy "budgets_update_own" on public.budgets
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "budgets_delete_own" on public.budgets;
create policy "budgets_delete_own" on public.budgets
  for delete using (user_id = auth.uid());

-- loans
drop policy if exists "loans_select_own" on public.loans;
create policy "loans_select_own" on public.loans
  for select using (user_id = auth.uid());
drop policy if exists "loans_insert_own" on public.loans;
create policy "loans_insert_own" on public.loans
  for insert with check (user_id = auth.uid());
drop policy if exists "loans_update_own" on public.loans;
create policy "loans_update_own" on public.loans
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "loans_delete_own" on public.loans;
create policy "loans_delete_own" on public.loans
  for delete using (user_id = auth.uid());

-- loan_repayments
drop policy if exists "loan_repayments_select_own" on public.loan_repayments;
create policy "loan_repayments_select_own" on public.loan_repayments
  for select using (
    user_id = auth.uid()
    and exists (
      select 1 from public.loans l
      where l.id = loan_id and l.user_id = auth.uid()
    )
  );
drop policy if exists "loan_repayments_insert_own" on public.loan_repayments;
create policy "loan_repayments_insert_own" on public.loan_repayments
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.loans l
      where l.id = loan_id and l.user_id = auth.uid()
    )
  );
drop policy if exists "loan_repayments_update_own" on public.loan_repayments;
create policy "loan_repayments_update_own" on public.loan_repayments
  for update using (
    user_id = auth.uid()
    and exists (
      select 1 from public.loans l
      where l.id = loan_id and l.user_id = auth.uid()
    )
  ) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.loans l
      where l.id = loan_id and l.user_id = auth.uid()
    )
  );
drop policy if exists "loan_repayments_delete_own" on public.loan_repayments;
create policy "loan_repayments_delete_own" on public.loan_repayments
  for delete using (
    user_id = auth.uid()
    and exists (
      select 1 from public.loans l
      where l.id = loan_id and l.user_id = auth.uid()
    )
  );

-- savings_goals
drop policy if exists "savings_goals_select_own" on public.savings_goals;
create policy "savings_goals_select_own" on public.savings_goals
  for select using (user_id = auth.uid());
drop policy if exists "savings_goals_insert_own" on public.savings_goals;
create policy "savings_goals_insert_own" on public.savings_goals
  for insert with check (user_id = auth.uid());
drop policy if exists "savings_goals_update_own" on public.savings_goals;
create policy "savings_goals_update_own" on public.savings_goals
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "savings_goals_delete_own" on public.savings_goals;
create policy "savings_goals_delete_own" on public.savings_goals
  for delete using (user_id = auth.uid());

-- savings_contributions
drop policy if exists "savings_contributions_select_own" on public.savings_contributions;
create policy "savings_contributions_select_own" on public.savings_contributions
  for select using (
    user_id = auth.uid()
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = auth.uid()
    )
  );
drop policy if exists "savings_contributions_insert_own" on public.savings_contributions;
create policy "savings_contributions_insert_own" on public.savings_contributions
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = auth.uid()
    )
  );
drop policy if exists "savings_contributions_update_own" on public.savings_contributions;
create policy "savings_contributions_update_own" on public.savings_contributions
  for update using (
    user_id = auth.uid()
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = auth.uid()
    )
  ) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = auth.uid()
    )
  );
drop policy if exists "savings_contributions_delete_own" on public.savings_contributions;
create policy "savings_contributions_delete_own" on public.savings_contributions
  for delete using (
    user_id = auth.uid()
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Functions used by the frontend
-- ---------------------------------------------------------------------------

create or replace function public.process_due_recurring_expenses()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  rule record;
  next_date date;
  last_date date;
  generated integer := 0;
  guard integer;
begin
  for rule in
    select *
    from public.recurring_expenses
    where user_id = auth.uid()
      and is_active = true
      and next_run_date <= current_date
  loop
    next_date := rule.next_run_date;
    last_date := null;
    guard := 0;

    while next_date <= current_date and guard < 366 loop
      if rule.end_date is not null and next_date > rule.end_date then
        update public.recurring_expenses
          set is_active = false
          where id = rule.id;
        exit;
      end if;

      insert into public.transactions (
        user_id, type, amount, category_id, date, note, recurring_id, legacy_id
      )
      values (
        rule.user_id,
        'expense',
        rule.amount,
        rule.category_id,
        next_date,
        rule.note,
        rule.id,
        'rec-' || rule.id::text || '-' || next_date::text
      )
      on conflict (user_id, legacy_id) where legacy_id is not null do nothing;

      generated := generated + 1;
      last_date := next_date;
      next_date := next_date + (
        case rule.frequency
          when 'daily' then interval '1 day'
          when 'weekly' then interval '1 week'
          when 'monthly' then interval '1 month'
          when 'yearly' then interval '1 year'
        end
      );
      guard := guard + 1;
    end loop;

    update public.recurring_expenses
      set next_run_date = next_date,
          last_generated_date = coalesce(last_date, last_generated_date)
      where id = rule.id;
  end loop;

  return generated;
end;
$$;

-- Later migrations replace this function with a different return type, so it
-- has to be dropped first: CREATE OR REPLACE cannot change a return type.
drop function if exists public.get_dashboard_summary();

create or replace function public.get_dashboard_summary()
returns table (
  total_income numeric,
  total_expense numeric,
  balance numeric,
  pending_borrowed numeric,
  pending_lent numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    coalesce((
      select sum(amount) from public.transactions
      where user_id = auth.uid() and type = 'income'
    ), 0)::numeric as total_income,
    coalesce((
      select sum(amount) from public.transactions
      where user_id = auth.uid() and type = 'expense'
    ), 0)::numeric as total_expense,
    (
      coalesce((
        select sum(amount) from public.transactions
        where user_id = auth.uid() and type = 'income'
      ), 0)
      - coalesce((
        select sum(amount) from public.transactions
        where user_id = auth.uid() and type = 'expense'
      ), 0)
    )::numeric as balance,
    coalesce((
      select sum(principal_amount) from public.loans
      where user_id = auth.uid()
        and direction = 'borrow'
        and status in ('pending', 'partially_repaid')
    ), 0)::numeric as pending_borrowed,
    coalesce((
      select sum(principal_amount) from public.loans
      where user_id = auth.uid()
        and direction = 'lend'
        and status in ('pending', 'partially_repaid')
    ), 0)::numeric as pending_lent;
$$;

-- Later migrations replace this function with a PIN-taking signature, so it
-- has to be dropped first: CREATE OR REPLACE cannot change a signature.
drop function if exists public.delete_user_financial_data();

create or replace function public.delete_user_financial_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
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

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.process_due_recurring_expenses() to authenticated;
grant execute on function public.get_dashboard_summary() to authenticated;
grant execute on function public.delete_user_financial_data() to authenticated;

-- Internal bootstrap helpers should only be callable by the trigger owner.
revoke all on function public.seed_default_categories(uuid) from public;
revoke all on function public.handle_new_user() from public;
