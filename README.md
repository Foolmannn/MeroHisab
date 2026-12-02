# MeroHisab

MeroHisab is a personal finance tracker for expenses, income, debt, budgets, savings,
and AI-powered insights. It is built with React + Vite + Tailwind CSS and
uses Supabase for authentication and PostgreSQL storage, with a FastAPI +
scikit-learn service for the machine-learning features.

**Live demo:** <https://merohisab.vercel.app>

AI features run on a free server that sleeps when idle, so the first insights
request after a break can take up to a minute. The app explains this while it
waits.

## Current status

- Multi-user authentication with Supabase Auth
- PostgreSQL schema with Row Level Security for all financial tables
- Expense, income, borrowing, and lending tracking
- Loan repayment ledger with automatic outstanding-balance and status calculation
- Monthly budgets per category (and overall) with live spend progress
- Savings goals with contribution tracking
- Database-computed dashboard summaries and financial reports with CSV export
- Recurring expense rules generated server-side
- One-time import of legacy localStorage data into the signed-in account
- FastAPI ML service (`ml-service/`) with smart categorisation, expense
  forecasting, anomaly detection, budget recommendations, spending patterns,
  a financial health score and savings goal predictions
- AI Insights dashboard, health score, spending patterns, savings projections,
  expense forecasts, anomaly alerts, budget recommendations and note-based
  category suggestions, all consumed from the ML service (see
  `ml-service/README.md`)

## Tech stack

- **Frontend:** React.js + Vite
- **Styling:** Tailwind CSS
- **Auth & database:** Supabase (Auth, PostgreSQL, RLS)
- **State:** React Context + service modules
- **Charts:** Recharts
- **ML backend:** Python + FastAPI + scikit-learn (`ml-service/`)

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a Supabase project and apply the migrations. Add your database
   connection string to `.env` as `SUPABASE_DB_URL` (use the **Session pooler**
   URI if your network does not support IPv6), then run:

   ```bash
   npm run db:migrate:all
   ```

   `db:migrate:all` applies every file in `supabase/migrations/` in order. To
   apply a single file, use `npm run db:migrate -- <path>`. Migrations are
   idempotent, so re-running is safe. Alternatively, paste each `.sql` file into
   the Supabase SQL Editor. See `supabase/README.md`.

3. Copy `.env.example` to `.env` and fill in:

   ```bash
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   SUPABASE_DB_URL=...
   ```

4. Start the dev server:

   ```bash
   npm run dev
   ```

## Features

| Route | Feature |
| --- | --- |
| `/` | Dashboard: balance, cash flow, category chart, budget progress, recent activity |
| `/add-expense` | Record expenses, optionally as a recurring rule |
| `/add-income` | Record income against a category |
| `/add-borrow` | Record money borrowed, with a repayment ledger |
| `/add-lend` | Record money lent, with a repayment ledger |
| `/loan/:id` | Loan detail: repayment history, progress, automatic status sync |
| `/budgets` | Monthly budgets per category and overall |
| `/savings` | Savings goals and contributions |
| `/reports` | Period summaries, 6-month trend, category breakdown, CSV export |
| `/settings` | Profile, password, currency, and data management |

## Security notes

- Passwords are handled by Supabase Auth, never stored in the browser.
- All financial tables use Row Level Security scoped to `auth.uid()`.
- Report and summary calculations run in Postgres (`security invoker` functions),
  so the browser never receives data it is not entitled to.
- The service-role key must only be used by the ML service, never by the browser.
- LocalStorage is used only for UI preferences and one-time legacy migration.

## ML service

The FastAPI service lives in `ml-service/` and uses the `ml312` conda environment
(Python 3.12). See `ml-service/README.md` for setup, endpoints and security
details. The React app reads `VITE_ML_API_URL` (default
`http://127.0.0.1:7000`) and sends the signed-in user's Supabase access token;
no service credentials are shipped to the browser. Live data is the default;
open the app with `?demo=1` to use synthetic ML data instead.

```bash
conda activate ml312
cd ml-service
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 7000
```

## Deployment

The app runs entirely on free tiers: **Vercel** for the frontend, **Supabase
Free** for Auth/Postgres, and **Render Free** for the ML service. The complete
runbook (migrations, environment variables, CORS, smoke tests and
troubleshooting) is in [`DEPLOYMENT.md`](DEPLOYMENT.md).

Render's free instance sleeps after 15 minutes without traffic. The UI shows a
"free server may be waking up" message in the AI panels, and ML requests allow
90 seconds (120 seconds for the insights summary) so a cold start can finish
instead of failing.

## Scripts

- `npm run dev` — start Vite
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm run preview` — preview the built app
- `npm run db:migrate:all` — apply every migration in order
- `npm run db:migrate` — apply one migration (`npm run db:migrate -- <file>`)
- `npm run db:verify` — run the Stage 4 database verification suite
- `npm run ml:dev` — start the FastAPI ML service
- `npm run ml:test` — run the ML service tests
- `npm run ml:lint` — lint the ML service

## License

[MIT](LICENSE)
