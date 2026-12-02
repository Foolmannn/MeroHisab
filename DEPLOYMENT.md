# Deployment guide

This guide takes you from **zero** to a working deployment of MeroHisab. It is
written for someone who has never deployed a full-stack app before. Every step
explains *what* it does and *why* it matters, so you can adapt it rather than
just copy it.

**Live example:** the reference deployment runs at
<https://merohisab-vert.vercel.app/>. Follow this guide and you will end up
with the same three-part setup.

---

## What you are building

MeroHisab is made of three pieces. You deploy each one separately.

| Piece | What it does | Where it goes | Cost |
| --- | --- | --- | --- |
| **Frontend** | The React interface users see and click | [Vercel](https://vercel.com) | Free (Hobby) |
| **ML service** | The Python service that runs the models | [Render](https://render.com) | Free |
| **Auth + database** | Accounts, tables, row-level security | [Supabase](https://supabase.com) | Free |

They talk to each other like this:

```
  User's browser
        │
        ├──────────────────────►  Frontend on Vercel  (React app)
        │                              │
        │  Supabase anon key ─────────┤  reads/writes via RLS
        │  + JWT                      │
        │                             ▼
        │                      Supabase Auth  ──►  Supabase Postgres
        │                                                (session pooler)
        │                                                     ▲
        └────────────  Supabase JWT  ──►  ML service on Render (FastAPI)
                                                       │
                                          user-scoped SQL over the pooler
```

**The one rule to remember:** the browser only ever holds the Supabase
**anon / publishable** key. The database password and the service-role key
live only on the ML service. Never put them in a `VITE_*` variable, because
Vite inlines those into the JavaScript bundle that every visitor downloads.

---

## Before you start

You need three free accounts. Creating them takes about ten minutes.

- [ ] **GitHub** — <https://github.com/signup>
- [ ] **Supabase** — <https://supabase.com/dashboard>
- [ ] **Vercel** — <https://vercel.com/signup> (sign in with GitHub)
- [ ] **Render** — <https://render.com/register> (sign in with GitHub)

You also need these installed locally:

- **Git** — <https://git-scm.com/downloads>
- **Node.js 20.19+ or 22.12+** — required by Vite 8; check with `node -v`
- **Python 3.12** — only needed if you want to run the ML service locally
  (optional; the deployed version runs on Render)

Check your setup:

```bash
node -v     # should print v20.19.0 or newer
git --version
```

---

## Step 1 — Get the code

Either fork the repository (recommended if you want to customise it) or clone
it directly.

```bash
git clone https://github.com/Foolmannn/merohisab.git
cd merohisab
```

If you forked it, clone **your** fork instead:

```bash
git clone https://github.com/<your-username>/merohisab.git
cd merohisab
```

Install the frontend dependencies:

```bash
npm install
```

> The `ml-service/` folder has its own Python dependencies, but you do **not**
> need to install them locally. Render installs them for you when it builds
> the Docker image.

---

## Step 2 — Create the Supabase project

Supabase is where the accounts and the financial data live.

1. Go to <https://supabase.com/dashboard> and click **New project**.
2. Name it (for example `merohisab`), pick a strong database password and
   save it somewhere safe — you will need it in a moment — and pick the region
   closest to your users.
3. Wait a minute or two while the project is provisioned.

### 2a. Copy the frontend keys

Go to **Project Settings → API** and copy:

| Value | Where it is used | Safe to share? |
| --- | --- | --- |
| **Project URL** | `VITE_SUPABASE_URL` | Yes |
| **anon / publishable** key | `VITE_SUPABASE_ANON_KEY` | Yes — it is public by design |
| **service_role** key | nowhere in the frontend | **No.** Never put it in a `VITE_*` variable |

### 2b. Copy the database connection string

Go to **Project Settings → Database → Connection string** and copy the
**Session pooler** URI (the one with port **5432**).

It looks like this:

```
postgresql://postgres.<project-ref>:<your-password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

> **Use the Session pooler (`5432`), not the direct connection.** The direct
> host is IPv6-only and most container hosts — Render included — cannot reach
> it. The transaction pooler (`6543`) also breaks the prepared statements the
> Python service relies on.

---

## Step 3 — Apply the database schema

The repository contains the complete schema as ordered, idempotent SQL
migrations in `supabase/migrations/`.

### Option A — with the command line (recommended)

Create your `.env` file first:

```bash
cp .env.example .env
```

Open `.env` and fill it in:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_ML_API_URL=http://127.0.0.1:7000
SUPABASE_DB_URL=postgresql://postgres.<ref>:<password>@<host>:5432/postgres
```

Now apply every migration:

```bash
npm run db:migrate:all
```

You should see the tables, RLS policies, triggers and functions listed. The
command is safe to run more than once.

### Option B — with the Supabase SQL Editor (no local database tools needed)

1. Open **SQL Editor → New query** in your Supabase dashboard.
2. Open `supabase/migrations/0001_initial_schema.sql` from this repository,
   paste it in and click **Run**.
3. Repeat for `0002_default_currency_ru.sql`, `0003_report_functions.sql`,
   `0004_dashboard_summary.sql`, `0005_pin_security.sql` and
   `0006_default_categories.sql`, in that order.

> Do **not** skip a file. Later migrations depend on the tables and functions
> created by earlier ones.

### What the migrations create

| File | What it adds |
| --- | --- |
| `0001_initial_schema.sql` | All tables, indexes, triggers, RLS policies and base functions |
| `0002_default_currency_ru.sql` | Aligns the default profile currency with `रू` |
| `0003_report_functions.sql` | Budget progress, savings progress, report summaries and monthly trend |
| `0004_dashboard_summary.sql` | Repayment-aware dashboard summary |
| `0005_pin_security.sql` | Hashed transaction PIN storage and PIN-gated write verification |
| `0006_default_categories.sql` | The full default category list (20 expense + 12 income) and a backfill for accounts created before it |

A `profiles` row and a set of default categories are created automatically for
every new account.

---

## Step 4 — Configure Supabase authentication

Go to **Authentication → URL Configuration** in your Supabase dashboard.

Set the **Site URL** and add your **Redirect URLs**:

| Field | Value |
| --- | --- |
| Site URL | `https://your-app.vercel.app` |
| Redirect URL 1 | `https://your-app.vercel.app/**` |
| Redirect URL 2 | `http://127.0.0.1:5500/**` (local development) |
| Redirect URL 3 | `http://localhost:5500/**` (local development) |

> You do not know your Vercel URL yet at this point — deploy the frontend
> first (Step 6), then come back and add it. You can leave this step until
> after Step 6 if you prefer.

### Email confirmation

Under **Authentication → Providers → Email** you have two choices:

- **Turn off "Confirm email"** — sign-up returns a session immediately. This
  is the simplest option for a personal or demo deployment.
- **Keep it on and configure SMTP** — for a real public launch, add a custom
  email provider. [Resend](https://resend.com) and [Brevo](https://www.brevo.com)
  both have free tiers.

Supabase's built-in email service is rate limited and is not meant for
production traffic.

---

## Step 5 — Deploy the ML service to Render

The ML service is the Python FastAPI service that runs the categoriser,
forecaster, anomaly detector, budget recommender and the insight models. It
needs the database, so deploy it before the frontend.

The repository already contains a **Render Blueprint** (`render.yaml`), so
most of the configuration is done for you.

1. Push your code to GitHub if you have not already:

   ```bash
   git add -A
   git commit -m "Deploy MeroHisab"
   git push origin main
   ```

2. Go to <https://render.com> and click **New → Blueprint**.
3. Connect your GitHub repository.
4. Render detects `render.yaml` and shows the blueprint. Give the service a
   name, or accept the default (`merohisab-ml`).
5. Render asks you to fill in the three values marked `sync: false`:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | Your Supabase project URL, e.g. `https://your-project-ref.supabase.co` |
   | `DATABASE_URL` | Your **Session pooler** DSN (port `5432`) |
   | `CORS_ORIGINS` | Your frontend origin, e.g. `https://your-app.vercel.app` |

   > `CORS_ORIGINS` must match the browser origin **exactly** — same scheme,
   > host and port, with **no trailing slash**.

6. Click **Apply** and wait for the build. The first build installs
   scikit-learn and can take a few minutes.
7. When the deploy finishes, Render gives you a URL like
   `https://merohisab-ml.onrender.com`.

The blueprint already sets these for you:

```text
ENVIRONMENT=production
LOG_LEVEL=INFO
ML_DEFAULT_DATA_SOURCE=live
ML_ALLOW_DEBUG_USER=false
ML_CACHE_TTL_SECONDS=900
```

> `ML_ALLOW_DEBUG_USER=false` is important: the debug bypass accepts requests
> with no token at all and must never be enabled in production.

### Verify the ML service

Run this in your terminal, replacing the URL with yours:

```bash
curl https://merohisab-ml.onrender.com/api/v1/health
```

You should see something like:

```json
{
  "status": "ok",
  "service": "merohisab-ml",
  "version": "0.1.0",
  "environment": "production",
  "database_configured": true
}
```

`database_configured` must be `true`. If it is `false`, `DATABASE_URL` is
missing or wrong.

Also check readiness, which pings the database:

```bash
curl https://merohisab-ml.onrender.com/api/v1/readyz
```

A `503` here means the database is unreachable — check that you used the
**Session pooler** URI and the correct password.

### About the free tier

Render's free instance **sleeps after 15 minutes without traffic**. The next
request waits for a cold start, usually 30–90 seconds. This is expected and
the frontend handles it: it shows a "free server may be waking up" message in
the AI panels and allows up to 90 seconds (120 seconds for the insights
summary) for the request to finish.

No keep-alive ping is configured on purpose, and the in-memory model cache is
lost whenever the instance restarts. The frontend keeps the last insights
summary in `sessionStorage`, so the page still renders while the fresh
request runs.

If the delay becomes unacceptable, upgrade the Render instance or move the
Docker image to a host with an always-on free allowance. No code changes are
needed — the service binds to `$PORT` and reads all configuration from the
environment.

---

## Step 6 — Deploy the frontend to Vercel

1. Go to <https://vercel.com> and click **Add New → Project**.
2. Import your GitHub repository. Vercel detects the framework automatically;
   confirm the settings:

   | Setting | Value |
   | --- | --- |
   | Framework preset | **Vite** |
   | Build command | `npm run build` |
   | Output directory | `dist` |

3. Open **Environment Variables** and add these three:

   | Name | Value | Environment |
   | --- | --- | --- |
   | `VITE_SUPABASE_URL` | `https://your-project-ref.supabase.co` | Production, Preview, Development |
   | `VITE_SUPABASE_ANON_KEY` | Your anon / publishable key | Production, Preview, Development |
   | `VITE_ML_API_URL` | `https://merohisab-ml.onrender.com` (your Render URL) | Production, Preview, Development |

   > Do **not** add `DATABASE_URL` or the service-role key here. Vite inlines
   > every `VITE_*` variable into the JavaScript bundle, which means it is
   > visible to anyone who opens the browser's network tab.

4. Click **Deploy**. The build takes about a minute.
5. When it finishes, you get a URL like `https://merohisab-vert.vercel.app`.

### Go back and finish the CORS + auth setup

Now that you know your frontend URL:

1. Go back to Render and update `CORS_ORIGINS` to your exact Vercel origin,
   then trigger a new deploy (Render applies env changes on redeploy).
2. Go back to Supabase → **Authentication → URL Configuration** and set the
   Site URL and Redirect URLs to your Vercel domain (Step 4).

`vercel.json` in this repository adds the SPA rewrite, so deep links such as
`/reports` survive a page refresh, plus a small set of security headers.

---

## Step 7 — Check that everything works

Open your Vercel URL and run through this checklist.

### The basics

- [ ] Sign up with a new email address.
- [ ] Sign out, sign back in.
- [ ] Add an expense and an income, then edit and delete one of them.
- [ ] The PIN prompt appears when you try to edit or delete.

### The planning features

- [ ] Create a budget for a category and watch the progress bar fill.
- [ ] Create a savings goal and add a contribution.
- [ ] Add a borrow and a lend record, then record a repayment.
- [ ] The loan status changes automatically as you repay.

### The AI features

- [ ] Open **AI insights** and wait for the health score and spending patterns.
- [ ] Open **Reports** and confirm the forecast and unusual-spending panels load.
- [ ] Type a note on a new expense and check that a category suggestion appears.
- [ ] Apply an AI budget recommendation from the insights page.

### The rest

- [ ] Export a CSV from Reports.
- [ ] Resize the browser to a phone width and check the bottom navigation.
- [ ] Open the app in a private window and sign in as a second user — neither
      account should see the other's data.
- [ ] Open `?demo=1` and confirm synthetic insights still work without real
      history.

### The cold start

- [ ] Leave the app alone for 15+ minutes, then open AI insights again. You
      should see the warm-up message, and the results should load within about
      a minute.

---

## Common problems

| Symptom | What it means and how to fix it |
| --- | --- |
| AI panels say "may be waking up" for a minute | Expected on Render Free after 15 minutes idle. The request is still running — wait for it. |
| `502` or `503` from Render | The new instance is still starting. Retry after the health check passes. |
| `401` from the ML service | The Supabase session expired, or `SUPABASE_URL` is wrong. The client refreshes the token once automatically. |
| `database not configured` in `/api/v1/health` | `DATABASE_URL` is missing on Render. Add it and redeploy. |
| `/api/v1/readyz` returns `503` | Wrong DSN, wrong password, or you used the direct IPv6-only host instead of the Session pooler. |
| CORS error in the browser console | `CORS_ORIGINS` does not exactly match the Vercel origin, or the ML service was not redeployed after you changed it. |
| Insights never load | Open the browser's network tab and look for the ML request, then check the Render logs. The frontend timeout is 120 seconds for the summary. |
| "Missing Supabase configuration" on load | `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing. Vite inlines env vars at build time — after changing them, redeploy. |
| Sign-up asks for email confirmation forever | Turn **Confirm email** off in Supabase → Authentication → Providers → Email, or configure a custom SMTP provider. |
| Redirect to a Supabase error page after sign-in | The app URL is missing from Supabase → Authentication → URL Configuration. |
| The database has no tables | The migrations were not applied. Run `npm run db:migrate:all` or paste each `.sql` file into the SQL Editor. |
| AI insights show "insufficient data" | The models need history. The service falls back to robust baselines until there is enough data — this is expected for a new account. |

### Checking the browser console

Most problems are visible in **DevTools → Console** and
**DevTools → Network**. Look for:

- a **CORS** message → fix `CORS_ORIGINS` on Render;
- a **404** on an `/api/v1/...` request → check `VITE_ML_API_URL`;
- a **401** → the session expired; sign out and back in.

### Checking the ML service directly

```bash
curl https://merohisab-ml.onrender.com/api/v1/health
curl https://merohisab-ml.onrender.com/api/v1/readyz
curl -i -X OPTIONS https://merohisab-ml.onrender.com/api/v1/insights/summary \
  -H "Origin: https://your-app.vercel.app" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization"
```

The last command must include this header:

```text
access-control-allow-origin: https://your-app.vercel.app
```

---

## Updating a live deployment

Both Vercel and Render redeploy automatically when you push to the branch they
are watching (`main` by default).

```bash
git add -A
git commit -m "Describe your change"
git push origin main
```

Watch the build in the Vercel or Render dashboard. Nothing else is needed —
the environment variables stay put.

> **Schema changes need an extra step.** If your change adds a migration, run
> it against the database before or right after deploying:
>
> ```bash
> npm run db:migrate:all
> ```

---

## Keeping the project alive

**Supabase pauses inactive projects.** A free project may be paused after
about a week of very low database activity. A few requests a day are usually
enough to keep it active. If your deployment may sit unused for long periods,
either point a free uptime monitor at the Supabase REST endpoint once a day
(with the `apikey` header), or restore the project from the dashboard when
you need it again.

This is separate from the ML service. Do **not** try to keep the Render
instance awake with a ping — the frontend is designed around the cold start
and handles it gracefully.

---

## Security checklist

Before you share your deployment publicly:

- [ ] `.env` and `ml-service/.env` are not committed. They are already in
      `.gitignore`, but double-check with
      `git grep -n "service_role\|postgresql://"`.
- [ ] Only the Supabase anon / publishable key is present in the Vercel
      environment variables.
- [ ] `ENVIRONMENT=production` and `ML_ALLOW_DEBUG_USER=false` on Render.
- [ ] `CORS_ORIGINS` lists only your deployed frontend origin.
- [ ] Row Level Security is enabled on every financial table — the migrations
      do this for you.
- [ ] GitHub secret scanning and push protection are enabled on the public
      repository.
- [ ] Supabase Auth redirect URLs contain only your deployed domain and the
      local development origins.
- [ ] You ran the database verification suite (`npm run db:verify`) and it
      passed.

> `npm run db:verify` creates and then deletes two temporary users. Avoid
> running it against a database that a live demo is actively using.

---

## What you will have at the end

- A frontend at `https://your-app.vercel.app`
- An ML service at `https://your-ml.onrender.com`
- A Supabase project holding the schema and your data

Everything runs on free tiers. When you are ready to make it real, the
inexpensive upgrades are a paid Render instance (no more cold starts) and a
custom SMTP provider (reliable email confirmation and password resets).
