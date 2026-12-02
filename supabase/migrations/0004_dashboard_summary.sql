-- MeroHisab Stage 4: repayment-aware dashboard summary
-- Requires: supabase/migrations/0001_initial_schema.sql

drop function if exists public.get_dashboard_summary();

create or replace function public.get_dashboard_summary()
returns table (
  total_income numeric,
  total_expense numeric,
  balance numeric,
  pending_borrowed numeric,
  pending_lent numeric,
  repaid_this_period numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with loan_balances as (
    select
      l.id,
      l.direction,
      l.status,
      l.principal_amount,
      coalesce(r.total, 0) as repaid
    from public.loans l
    left join lateral (
      select sum(lr.amount) as total
      from public.loan_repayments lr
      where lr.loan_id = l.id
    ) r on true
    where l.user_id = auth.uid()
  )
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
      select sum(principal_amount - repaid)
      from loan_balances
      where direction = 'borrow'
        and status in ('pending', 'partially_repaid')
    ), 0)::numeric as pending_borrowed,
    coalesce((
      select sum(principal_amount - repaid)
      from loan_balances
      where direction = 'lend'
        and status in ('pending', 'partially_repaid')
    ), 0)::numeric as pending_lent,
    coalesce((
      select sum(lr.amount)
      from public.loan_repayments lr
      where lr.user_id = auth.uid()
        and lr.date >= date_trunc('month', current_date)::date
        and lr.date < (date_trunc('month', current_date) + interval '1 month')::date
    ), 0)::numeric as repaid_this_period;
$$;

grant execute on function public.get_dashboard_summary() to authenticated;
