# Supabase  setup

This folder contains the database migrations that create the MeroHisab schema,
Row Level Security policies, triggers, and helper functions.

## 1. Apply the schema

Add your database connection string to `.env`:

```bash
SUPABASE_DB_URL="postgresql://..."
```

Use the **Session pooler** URI from Supabase if your network cannot reach the
direct IPv6 endpoint. Then run:

```bash
npm run db:migrate:all
```

This applies every migration in filename order (each in its own transaction)
and prints a verification summary of tables, RLS, policies, triggers, and
functions. To apply a specific file:

```bash
npm run db:migrate -- supabase/migrations/0004_dashboard_summary.sql
```

You can also paste each `.sql` file into the Supabase **SQL Editor** manually.

### Migrations

| File | Purpose |
| --- | --- |
| `0001_initial_schema.sql` | All 9 tables, indexes, triggers, RLS policies, base functions |
| `0002_default_currency_ru.sql` | Aligns the profile currency default with `रू` |
| `0003_report_functions.sql` | Budget progress, savings progress, report summaries, trend |
| `0004_dashboard_summary.sql` | Repayment-aware dashboard summary |
| `0005_pin_security.sql` | Hashed PIN storage and PIN-gated write verification |
| `0006_default_categories.sql` | Expanded default category catalogue and backfill for existing accounts |

After the migrations:

- A `profiles` row and default categories are created automatically for each
  new `auth.users` row.
- Every table has RLS enabled and is scoped to `auth.uid()`.
- Recurring expenses, dashboard summaries, budget progress, savings progress,
  and report figures are all computed by Postgres functions.

## 2. Configure authentication

In **Authentication → Providers → Email**:

- Enable email/password sign-in.
- For local development you can disable **Confirm email** so sign-up returns a
  session immediately.
- For production, keep email confirmation enabled and configure your site URL.

## 3. Environment variables

Create `.env` from `.env.example`:

```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_DB_URL=postgresql://...
```

Only the anon key belongs in the frontend. The ML service connects to Postgres
with `DATABASE_URL` and must never expose that value or the service-role key to
the browser.

## 4. Verify isolation

Run the automated verification suite. It creates two throwaway users, exercises
every write/read path under the real `authenticated` role (so RLS is
enforced exactly as in the browser), asserts cross-user isolation, then removes
all test data:

```bash
npm run db:verify
```

RLS is the enforcement layer, not the UI.

## 5. Database functions

| Function | Returns |
| --- | --- |
| `process_due_recurring_expenses()` | Number of recurring transactions generated |
| `get_dashboard_summary()` | Income, expense, balance, outstanding borrow/lend, repayments this period |
| `get_budget_progress(p_month)` | Per-budget amount, spend, remaining, percent used |
| `get_savings_progress()` | Per-goal target, contributed, remaining, percent complete |
| `get_period_summary(p_start, p_end)` | Income, expense, net, counts, loan totals for a period |
| `get_category_breakdown(p_start, p_end)` | Expense totals and percentages per category |
| `get_monthly_trend(p_months)` | Income/expense/net per month for the last N months |
| `delete_user_financial_data()` | Deletes all financial rows for the current user |

All of these are `security invoker`, so RLS applies to them as well.

## 6. Legacy localStorage migration

After a user signs in for the first time, the app detects old localStorage data
and offers to import it. The import is idempotent through `legacy_id` columns,
and old financial keys are removed only after a successful import.

The following keys are migrated:

- `transactions`
- `vault_finance_user_data`
- `app_currency`

`theme` remains a browser UI preference.
