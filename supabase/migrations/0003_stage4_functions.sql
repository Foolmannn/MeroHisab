-- MeroHisab Stage 4: budgets, savings goals, and report summaries
-- Requires: supabase/migrations/0001_initial_schema.sql

-- ---------------------------------------------------------------------------
-- Budget progress
-- Returns every budget for a month with the amount actually spent in that
-- budget's category (or across all categories for an overall budget).
-- ---------------------------------------------------------------------------

create or replace function public.get_budget_progress(p_month date default null)
returns table (
  id uuid,
  month date,
  category_id uuid,
  category_name text,
  budget_amount numeric,
  spent_amount numeric,
  remaining_amount numeric,
  percent_used numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with target_month as (
    select coalesce(
      date_trunc('month', p_month)::date,
      date_trunc('month', current_date)::date
    ) as month
  )
  select
    b.id,
    b.month,
    b.category_id,
    c.name as category_name,
    b.amount as budget_amount,
    coalesce(spent.total, 0)::numeric as spent_amount,
    (b.amount - coalesce(spent.total, 0))::numeric as remaining_amount,
    case
      when b.amount = 0 then 0
      else round((coalesce(spent.total, 0) / b.amount) * 100, 2)
    end as percent_used
  from public.budgets b
  cross join target_month tm
  left join public.categories c on c.id = b.category_id
  left join lateral (
    select sum(t.amount) as total
    from public.transactions t
    where t.user_id = b.user_id
      and t.type = 'expense'
      and t.date >= b.month
      and t.date < (b.month + interval '1 month')::date
      and (b.category_id is null or t.category_id = b.category_id)
  ) spent on true
  where b.user_id = auth.uid()
    and b.month = tm.month
  order by c.name nulls first, b.amount desc;
$$;

grant execute on function public.get_budget_progress(date) to authenticated;

-- ---------------------------------------------------------------------------
-- Savings goal progress
-- ---------------------------------------------------------------------------

create or replace function public.get_savings_progress()
returns table (
  id uuid,
  name text,
  target_amount numeric,
  target_date date,
  status text,
  contributed_amount numeric,
  remaining_amount numeric,
  percent_complete numeric,
  contribution_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    g.id,
    g.name,
    g.target_amount,
    g.target_date,
    g.status,
    coalesce(c.total, 0)::numeric as contributed_amount,
    greatest(g.target_amount - coalesce(c.total, 0), 0)::numeric as remaining_amount,
    case
      when g.target_amount = 0 then 0
      else round((coalesce(c.total, 0) / g.target_amount) * 100, 2)
    end as percent_complete,
    coalesce(c.count, 0) as contribution_count
  from public.savings_goals g
  left join lateral (
    select sum(sc.amount) as total, count(*) as count
    from public.savings_contributions sc
    where sc.goal_id = g.id
  ) c on true
  where g.user_id = auth.uid()
  order by
    case g.status when 'active' then 0 when 'completed' then 1 else 2 end,
    g.created_at desc;
$$;

grant execute on function public.get_savings_progress() to authenticated;

-- ---------------------------------------------------------------------------
-- Reporting summary for an arbitrary period
-- Powers the Reports page without shipping raw rows to the browser.
-- ---------------------------------------------------------------------------

create or replace function public.get_period_summary(
  p_start date,
  p_end date default null
)
returns table (
  total_income numeric,
  total_expense numeric,
  net_balance numeric,
  transaction_count bigint,
  borrowed_total numeric,
  lent_total numeric,
  borrowed_outstanding numeric,
  lent_outstanding numeric,
  loan_repaid_total numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with bounds as (
    select
      coalesce(p_start, date_trunc('month', current_date)::date) as start_date,
      coalesce(p_end, (date_trunc('month', current_date)::date + interval '1 month')::date - 1) as end_date
  ),
  txn as (
    select
      t.type,
      sum(t.amount) as total,
      count(*) as count
    from public.transactions t
    cross join bounds b
    where t.user_id = auth.uid()
      and t.date between b.start_date and b.end_date
    group by t.type
  ),
  loan_totals as (
    select
      coalesce(sum(l.principal_amount) filter (where l.direction = 'borrow'), 0) as borrowed_total,
      coalesce(sum(l.principal_amount) filter (where l.direction = 'lend'), 0) as lent_total,
      coalesce(sum(l.principal_amount) filter (
        where l.direction = 'borrow' and l.status in ('pending', 'partially_repaid')
      ), 0) as borrowed_outstanding,
      coalesce(sum(l.principal_amount) filter (
        where l.direction = 'lend' and l.status in ('pending', 'partially_repaid')
      ), 0) as lent_outstanding
    from public.loans l
    cross join bounds b
    where l.user_id = auth.uid()
      and l.date between b.start_date and b.end_date
  ),
  repayment_totals as (
    select coalesce(sum(r.amount), 0) as total
    from public.loan_repayments r
    cross join bounds b
    where r.user_id = auth.uid()
      and r.date between b.start_date and b.end_date
  )
  select
    coalesce((select total from txn where type = 'income'), 0)::numeric as total_income,
    coalesce((select total from txn where type = 'expense'), 0)::numeric as total_expense,
    (
      coalesce((select total from txn where type = 'income'), 0)
      - coalesce((select total from txn where type = 'expense'), 0)
    )::numeric as net_balance,
    coalesce((select sum(count) from txn), 0) as transaction_count,
    borrowed_total::numeric as borrowed_total,
    lent_total::numeric as lent_total,
    borrowed_outstanding::numeric as borrowed_outstanding,
    lent_outstanding::numeric as lent_outstanding,
    repayment_totals.total::numeric as loan_repaid_total
  from loan_totals, repayment_totals;
$$;

grant execute on function public.get_period_summary(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Spending by category for a period (drives the report breakdown chart)
-- ---------------------------------------------------------------------------

create or replace function public.get_category_breakdown(
  p_start date,
  p_end date default null
)
returns table (
  category_id uuid,
  category_name text,
  total numeric,
  percent numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with bounds as (
    select
      coalesce(p_start, date_trunc('month', current_date)::date) as start_date,
      coalesce(p_end, (date_trunc('month', current_date)::date + interval '1 month')::date - 1) as end_date
  ),
  agg as (
    select
      t.category_id,
      coalesce(c.name, 'Uncategorized') as category_name,
      sum(t.amount) as total
    from public.transactions t
    cross join bounds b
    left join public.categories c on c.id = t.category_id
    where t.user_id = auth.uid()
      and t.type = 'expense'
      and t.date between b.start_date and b.end_date
    group by t.category_id, coalesce(c.name, 'Uncategorized')
  )
  select
    category_id,
    category_name,
    total::numeric,
    case
      when sum(total) over () = 0 then 0
      else round((total / sum(total) over ()) * 100, 2)
    end as percent
  from agg
  order by total desc;
$$;

grant execute on function public.get_category_breakdown(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Monthly trend for the last N months (used by the report chart)
-- ---------------------------------------------------------------------------

create or replace function public.get_monthly_trend(p_months integer default 6)
returns table (
  month date,
  income numeric,
  expense numeric,
  net numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with months as (
    select generate_series(
      (date_trunc('month', current_date) - make_interval(months => greatest(p_months, 1) - 1))::date,
      date_trunc('month', current_date)::date,
      interval '1 month'
    )::date as month
  )
  select
    m.month,
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0)::numeric as income,
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::numeric as expense,
    (
      coalesce(sum(t.amount) filter (where t.type = 'income'), 0)
      - coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)
    )::numeric as net
  from months m
  left join public.transactions t
    on t.user_id = auth.uid()
    and t.date >= m.month
    and t.date < (m.month + interval '1 month')::date
  group by m.month
  order by m.month;
$$;

grant execute on function public.get_monthly_trend(integer) to authenticated;
