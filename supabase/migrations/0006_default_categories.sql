-- MeroHisab: expanded default category set
-- Requires: supabase/migrations/0001_initial_schema.sql
--
-- Adds the full default catalogue (20 expense + 12 income categories) and
-- backfills it for every account that already exists. Existing rows are left
-- untouched, so category ids — and the transactions pointing at them — stay
-- valid.

-- ---------------------------------------------------------------------------
-- New accounts: seed the full catalogue on sign-up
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
    (p_user_id, 'Rent', 'expense', true),
    (p_user_id, 'Utilities', 'expense', true),
    (p_user_id, 'Shopping', 'expense', true),
    (p_user_id, 'Health', 'expense', true),
    (p_user_id, 'Education', 'expense', true),
    (p_user_id, 'Entertainment', 'expense', true),
    (p_user_id, 'Subscriptions', 'expense', true),
    (p_user_id, 'Household', 'expense', true),
    (p_user_id, 'Communication', 'expense', true),
    (p_user_id, 'Personal Care', 'expense', true),
    (p_user_id, 'Travel', 'expense', true),
    (p_user_id, 'Insurance', 'expense', true),
    (p_user_id, 'Gifts & Donations', 'expense', true),
    (p_user_id, 'Loan Repayment', 'expense', true),
    (p_user_id, 'Bank Charges', 'expense', true),
    (p_user_id, 'Taxes', 'expense', true),
    (p_user_id, 'Pets', 'expense', true),
    (p_user_id, 'Other', 'expense', true),
    (p_user_id, 'Salary', 'income', true),
    (p_user_id, 'Freelance', 'income', true),
    (p_user_id, 'Business', 'income', true),
    (p_user_id, 'Investments', 'income', true),
    (p_user_id, 'Interest', 'income', true),
    (p_user_id, 'Rental Income', 'income', true),
    (p_user_id, 'Gift', 'income', true),
    (p_user_id, 'Scholarship', 'income', true),
    (p_user_id, 'Allowance', 'income', true),
    (p_user_id, 'Refund', 'income', true),
    (p_user_id, 'Selling', 'income', true),
    (p_user_id, 'Other', 'income', true)
  on conflict (user_id, kind, name) do nothing;
$$;

-- ---------------------------------------------------------------------------
-- Existing accounts: add only the categories they are missing
-- ---------------------------------------------------------------------------

insert into public.categories (user_id, name, kind, is_default)
select
  u.id,
  d.name,
  d.kind,
  true
from auth.users u
cross join (
  values
    ('Food', 'expense'),
    ('Transport', 'expense'),
    ('Rent', 'expense'),
    ('Utilities', 'expense'),
    ('Shopping', 'expense'),
    ('Health', 'expense'),
    ('Education', 'expense'),
    ('Entertainment', 'expense'),
    ('Subscriptions', 'expense'),
    ('Household', 'expense'),
    ('Communication', 'expense'),
    ('Personal Care', 'expense'),
    ('Travel', 'expense'),
    ('Insurance', 'expense'),
    ('Gifts & Donations', 'expense'),
    ('Loan Repayment', 'expense'),
    ('Bank Charges', 'expense'),
    ('Taxes', 'expense'),
    ('Pets', 'expense'),
    ('Other', 'expense'),
    ('Salary', 'income'),
    ('Freelance', 'income'),
    ('Business', 'income'),
    ('Investments', 'income'),
    ('Interest', 'income'),
    ('Rental Income', 'income'),
    ('Gift', 'income'),
    ('Scholarship', 'income'),
    ('Allowance', 'income'),
    ('Refund', 'income'),
    ('Selling', 'income'),
    ('Other', 'income')
) as d(name, kind)
on conflict (user_id, kind, name) do nothing;
