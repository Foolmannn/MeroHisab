<div align="center">

# MeroHisab

**"Mero Hisab" — my own account. Your money, written down.**

A private, self-hosted personal finance ledger for expenses, income, loans,
budgets, savings goals and AI-powered insights.

[![Live demo](https://img.shields.io/badge/live%20demo-merohisab--vert.vercel.app-c2593f?style=for-the-badge&logo=vercel&logoColor=white)](https://merohisab-vert.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-c2593f?style=for-the-badge)](LICENSE)
[![React](https://img.shields.io/badge/React-19-61dafb?style=for-the-badge&logo=react&logoColor=20232a)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=ffd028)](https://vite.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)

[Live demo →](https://merohisab-vert.vercel.app/) · [Deployment guide →](DEPLOYMENT.md) · [ML service →](ml-service/README.md) · [Database →](supabase/README.md)

</div>

---

## What it does

MeroHisab is a digital **khata** (ledger). Instead of a spreadsheet that drifts
out of sync and a notes app that never balances, everything lives in one place:
what you spent, what you earned, what you owe, what you are saving for, and
what the numbers suggest you should do next.

Every account is isolated at the database level. Your data belongs to you — the
app never sends your transactions to a third party, and the browser only ever
holds a read-only Supabase key.

## Pages at a glance

| Dashboard | AI insights | Reports |
| --- | --- | --- |
| Balance, cash flow, category split, budget progress, recent activity | Financial health score, spending patterns, savings projections | Period summaries, 6-month trend, category breakdown, CSV export |

## Features

### Core ledger

- **Expenses & income** — record either against a category, with notes, dates and optional recurring rules generated server-side.
- **Borrow & lend** — track money you borrowed or lent, each with a repayment ledger, due dates and automatic outstanding-balance and status calculation.
- **Quick entry** — a keyboard-first command bar: type `e-500-Food-Momo` to log a 500 expense on Food.
- **Categories** — income/expense categories per account, seeded with sensible defaults on first sign-in.

### Planning

- **Budgets** — a monthly budget per category plus one overall budget, with live spend progress and remaining-amount feedback.
- **Savings goals** — set a target and deadline, log contributions, and watch the remaining amount and completion percentage update.
- **Reports** — monthly, quarterly, yearly or all-time summaries, a six-month income/expense trend, a category breakdown, and CSV export.

### AI & machine learning

A separate FastAPI + scikit-learn service owns every model. The React app calls it with the signed-in user's Supabase access token; no service credentials ever reach the browser.

| Capability | Model / approach | Endpoint |
| --- | --- | --- |
| Smart expense categorisation | TF-IDF (word + character n-grams) + logistic regression, with a keyword fallback | `POST /api/v1/categorize` |
| Expense forecasting | Linear trend, seasonal linear model, ARIMA for 24+ months | `GET /api/v1/forecast/expenses` |
| Anomaly detection | Isolation Forest + robust median/MAD baselines | `GET /api/v1/anomalies` |
| Budget recommendations | Robust monthly medians with income capping | `GET /api/v1/budgets/recommendations` |
| Spending patterns | K-Means over monthly category-share vectors | `GET /api/v1/insights/spending-patterns` |
| Financial health score | Six explainable, weighted components | `GET /api/v1/insights/health-score` |
| Savings goal prediction | Trailing contributions, with a cash-flow fallback | `GET /api/v1/insights/savings-goals` |
| Insights summary | Composes the three insight features into one dashboard call | `GET /api/v1/insights/summary` |

On top of that, the app adds **note-based category suggestions** while you type,
surfaces **unusual spending** and **expense forecasts** in Reports, and can
**apply AI budget recommendations** to your budgets in one click.

### Security & privacy

- Passwords are handled by Supabase Auth — never stored in the browser.
- A 4-digit **transaction PIN** (bcrypt-hashed, stored in a locked-down table) gates edits, deletes and bulk data removal.
- Every financial table has Row Level Security scoped to `auth.uid()`.
- Dashboard summaries and reports are computed by Postgres `security invoker` functions, so the browser never receives rows it is not entitled to.
- The service-role key and database DSN exist only on the ML service.

### Interface

- Light and dark themes, both designed as warm paper-and-ink rather than default greys.
- Fully responsive: a fixed sidebar on desktop, a bottom navigation bar on mobile.
- Empty states, loading skeletons and clear error messaging on every panel.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19 + Vite 8 + React Router 7 |
| Styling | Tailwind CSS 4 (CSS-variable design tokens) |
| Charts | Recharts 3 |
| Animation | Framer Motion 12 |
| Icons | React Icons 5 |
| Auth & database | Supabase (Auth, PostgreSQL, Row Level Security) |
| State | React Context + service modules |
| ML backend | Python 3.12 + FastAPI + scikit-learn |
| Hosting | Vercel (frontend) + Render (ML service) + Supabase (database) |

## Architecture

```
Browser
  ├── https://<your-app>.vercel.app       static React app
  │     └── Supabase Auth                 JWT issued to the browser
  ├── Supabase Postgres                   RLS-scoped tables + RPC functions
  └── https://<your-ml>.onrender.com      FastAPI + scikit-learn
                └── Supabase Postgres      session pooler (port 5432)
```

The browser holds **only** the Supabase anon key. The ML service holds the
database DSN and talks to Postgres directly over user-scoped queries — it
never exposes those values.

## Getting started

### Prerequisites

- **Node.js 20.19+ or 22.12+** (required by Vite 8) and npm
- **Python 3.12** (or [conda](https://docs.conda.io/en/latest/miniconda.html)) for the ML service
- A free **Supabase** project
- A free **GitHub** account (to deploy)

### 1. Clone and install

```bash
git clone https://github.com/Foolmannn/merohisab.git
cd merohisab
npm install
```

### 2. Create a Supabase project

1. Create a free project at [supabase.com](https://supabase.com/dashboard).
2. Go to **Project Settings → API** and copy the **Project URL** and the
   **anon / publishable** key.
3. Go to **Project Settings → Database → Connection string** and copy the
   **Session pooler** URI (port `5432`).

### 3. Configure the environment

```bash
cp .env.example .env
```

Fill it in:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_ML_API_URL=http://127.0.0.1:7000
SUPABASE_DB_URL=postgresql://postgres.<ref>:<password>@<host>:5432/postgres
```

> Use the **Session pooler** URI (`5432`), not the direct connection. The
> direct host is IPv6-only and will not work from most CI and container
> environments.

### 4. Apply the database migrations

```bash
npm run db:migrate:all
```

This applies every file in `supabase/migrations/` in filename order, one
transaction per file, and prints a verification summary of tables, RLS
policies, triggers and functions. The migrations are idempotent, so re-running
is safe. You can also paste each `.sql` file into the Supabase **SQL Editor**.

To apply a single file:

```bash
npm run db:migrate -- supabase/migrations/0004_dashboard_summary.sql
```

### 5. Allow your local URL in Supabase Auth

Under **Authentication → URL Configuration**, set:

- Site URL: `http://127.0.0.1:5500`
- Redirect URLs: `http://127.0.0.1:5500/**`

> For a public demo, turn off **Confirm email** under
> **Authentication → Providers → Email**, or configure a custom SMTP provider
> (Resend and Brevo both have free tiers). Supabase's built-in email service is
> rate limited and not intended for production traffic.

### 6. Run the ML service (optional but recommended)

```bash
conda create -n ml312 python=3.12 -y   # first time only
conda activate ml312
pip install -r ml-service/requirements-dev.txt
cp ml-service/.env.example ml-service/.env
```

Then start it:

```bash
npm run ml:dev      # http://127.0.0.1:7000, docs at /docs
```

See [`ml-service/README.md`](ml-service/README.md) for the full setup,
environment variables, endpoint list and authentication troubleshooting.

### 7. Start the frontend

```bash
npm run dev        # http://127.0.0.1:5500
```

Sign up, and your profile plus a set of default categories are created
automatically.

## Project structure

```
merohisab/
├── src/
│   ├── components/       UI primitives, layout, insights panels
│   ├── contexts/         Auth, theme, transaction and insights providers
│   ├── hooks/            useMlQuery, usePinPrompt, useCategorySuggestion
│   ├── lib/              Supabase client and ML API transport
│   ├── pages/            Route components (Dashboard, Reports, Settings, …)
│   ├── services/         Data access layer, one module per domain
│   └── utils/            Date and insight formatting helpers
├── ml-service/           FastAPI + scikit-learn ML backend
│   ├── app/
│   │   ├── api/v1/       HTTP endpoints
│   │   ├── models/       Model implementations
│   │   ├── repositories/ Live (Postgres) and synthetic data sources
│   │   ├── schemas/      Pydantic response contracts
│   │   └── services/     Feature orchestration and caching
│   └── tests/            Pytest suite (fully offline)
├── supabase/
│   ├── migrations/       Idempotent SQL schema, RLS and RPC functions
│   └── README.md         Supabase-specific setup notes
├── scripts/              Migration runner and RLS verification suite
└── vercel.json           SPA rewrites and security headers
```

## Routes

| Route | Page |
| --- | --- |
| `/` | Dashboard — balance, cash flow, category chart, budget progress, recent activity |
| `/insights` | AI insights — health score, spending patterns, savings projections |
| `/add-expense` | Record an expense, optionally as a recurring rule |
| `/add-income` | Record income against a category |
| `/add-borrow` | Record money borrowed, with a repayment ledger |
| `/add-lend` | Record money lent, with a repayment ledger |
| `/loan/:id` | Loan detail — repayment history, progress, automatic status sync |
| `/budgets` | Monthly budgets per category and overall |
| `/savings` | Savings goals and contributions |
| `/reports` | Period summaries, 6-month trend, category breakdown, CSV export |
| `/settings` | Profile, password, PIN, currency, theme and data management |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on `127.0.0.1:5500` |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint over the project |
| `npm run db:migrate:all` | Apply every migration in order |
| `npm run db:migrate` | Apply one migration (`npm run db:migrate -- <file>`) |
| `npm run db:verify` | Run the database/RLS verification suite |
| `npm run ml:dev` | Start the FastAPI ML service on port 7000 |
| `npm run ml:test` | Run the ML service test suite |
| `npm run ml:lint` | Run Ruff over the ML service |

## Deployment

The app runs entirely on free tiers: **Vercel** for the frontend, **Supabase
Free** for auth and Postgres, and **Render Free** for the ML service.

- The repository ships a `render.yaml` Render Blueprint for the ML service.
- `vercel.json` configures the SPA rewrite (so deep links survive a refresh)
  and a small set of security headers.
- Render's free instance sleeps after 15 minutes without traffic, so the first
  AI request after a break can take up to a minute. The UI explains this while
  it waits, and requests use a 90-second timeout (120 seconds for the insights
  summary) so a cold start can finish instead of failing.

**[Follow the full deployment guide →](DEPLOYMENT.md)** — it walks a beginner
through cloning the repository, creating the Supabase project, applying the
migrations, deploying the ML service to Render, deploying the frontend to
Vercel, and verifying the result end to end.

## Security notes

- Passwords are handled by Supabase Auth and never stored in the browser.
- All financial tables use Row Level Security scoped to `auth.uid()`.
- Report and summary calculations run in Postgres (`security invoker` functions),
  so the browser never receives data it is not entitled to.
- The service-role key is used only by the ML service, never by the browser.
- LocalStorage is used only for UI preferences and the one-time legacy import.
- Before publishing, run `git grep -n "service_role\|postgresql://"` to confirm
  no secrets are committed.

## Contributing

Contributions are welcome. Please:

1. Fork the repository and create a branch for your change.
2. Run `npm run lint` and `npm run build` before opening a pull request.
3. Run `npm run ml:test` and `npm run ml:lint` if you touched `ml-service/`.
4. Keep new database changes as an idempotent migration in `supabase/migrations/`.

CI runs the frontend lint/build and the ML service lint/test suite on every
push and pull request.

## License

[MIT](LICENSE) © 2026 Foolmannn
