# Deployment

MeroHisab runs entirely on free tiers:

| Layer | Service | Free plan |
| --- | --- | --- |
| Frontend | [Vercel](https://vercel.com) Hobby | Static Vite build, HTTPS, preview deployments |
| Auth + database | [Supabase](https://supabase.com) Free | 500 MB database, 50k monthly active users, RLS |
| ML service | [Render](https://render.com) Free | 512 MB RAM, 0.1 CPU, sleeps after 15 minutes idle |

```
Browser
  ├── https://<app>.vercel.app          static React app
  ├── Supabase Auth                     JWT for the browser and the ML service
  └── https://<app>-ml.onrender.com     FastAPI + scikit-learn
                     └── Postgres       Supabase Session pooler (port 5432)
```

The browser only ever holds the Supabase **anon** key. The ML service keeps the
database DSN and talks to Postgres directly; it never exposes those values.

---

## 1. Supabase (reuse the existing project)

This deployment reuses the Supabase project you already develop against, so no
new project is created and the Free plan's two-project limit stays available
for other work.

1. Use the existing `.env` connection string (Project Settings → Database →
   Connection string → **Session pooler**):

   ```bash
   SUPABASE_DB_URL=postgresql://postgres.<ref>:<password>@<host>:5432/postgres
   ```

   Use the **Session pooler** URI (port `5432`). The direct connection is
   IPv6-only, which Render cannot reach, and transaction mode (`6543`) breaks
   the prepared statements used by `psycopg`.

2. Make sure every migration is applied (safe to re-run on an existing
   database):

   ```bash
   npm install
   npm run db:migrate:all
   ```

   `db:migrate:all` runs `0001`–`0005` in filename order, one transaction per
   file. If you have been developing against this project, the tables already
   exist; the `if not exists` guards make the re-run harmless and the command
   prints a verification summary.

3. **Authentication → URL Configuration** — add the deployed URLs alongside
   the existing local ones (keep both):
   - Site URL: `https://<app>.vercel.app`
   - Redirect URLs:
     - `https://<app>.vercel.app/**`
     - `http://localhost:5500/**` (local development)
     - `http://127.0.0.1:5500/**`

4. **Email**: for a public demo, either turn off “Confirm email” under
   Authentication → Providers → Email, or configure custom SMTP (Resend and
   Brevo both have free tiers). Supabase's built-in email service is rate
   limited and is not meant for production traffic.

5. Collect the values needed by the frontend from the existing project:
   - Project URL (`https://<ref>.supabase.co`)
   - `anon` public key
   - Session pooler DSN (ML service only)

> **Shared data:** local development and production now point at the same
> database. Accounts and rows created while testing appear in the deployed app
> too; RLS still keeps each user's data private. Remove throwaway test users
> from Authentication → Users before sharing the demo. Avoid running
> `npm run db:verify` while the demo is public — it creates and deletes two
> temporary users.

---

## 2. ML service on Render

The repository contains a Render Blueprint (`render.yaml`).

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, connect the repository, and apply
   `render.yaml`.
3. Fill the values marked `sync: false`:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `DATABASE_URL` | Session pooler DSN from step 1 |
   | `CORS_ORIGINS` | `https://<app>.vercel.app` (exact origin, no trailing slash) |

4. Wait for the deploy to become healthy. Render checks
   `/api/v1/health`, which does not require authentication.

The Blueprint already sets:

```text
ENVIRONMENT=production
ML_DEFAULT_DATA_SOURCE=live
ML_ALLOW_DEBUG_USER=false
ML_CACHE_TTL_SECONDS=900
```

### Free-plan behaviour (on purpose)

- The instance **sleeps after 15 minutes without traffic**.
- The next request waits for a cold start, usually **30–90 seconds** on the
  free CPU.
- **No keep-alive ping is configured.** The frontend shows a “free server may
  be waking up” message in the AI panels after a few seconds, and requests use
  a 90-second timeout (120 seconds for the full insights summary) so a cold
  start can finish instead of failing.
- The in-memory model cache is lost whenever the instance restarts. The
  frontend keeps the last insights summary in `sessionStorage`, so the page
  still renders while the fresh request runs.

If the delay ever becomes unacceptable, upgrade the Render instance or move
the Docker image to a host with an always-on free allowance. No code changes
are needed: the service already binds to `$PORT` and reads all configuration
from the environment.

### Verify the service

```bash
curl https://<app>-ml.onrender.com/api/v1/health
curl https://<app>-ml.onrender.com/api/v1/readyz
```

`/api/v1/health` is a liveness check. `/api/v1/readyz` also pings Postgres and
returns `503` when the database is unreachable.

---

## 3. Frontend on Vercel

1. Import the same repository into Vercel.
2. Framework preset: **Vite** (also set in `vercel.json`).
   - Build command: `npm run build`
   - Output directory: `dist`
3. Add the production environment variables:

   ```text
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   VITE_ML_API_URL=https://<app>-ml.onrender.com
   ```

   Vite inlines these at **build time**, so changing any of them requires a
   redeploy. Do not add `DATABASE_URL` or the service-role key here.

4. Deploy, then copy the final `*.vercel.app` domain into the Render
   `CORS_ORIGINS` value and redeploy the ML service.

`vercel.json` adds the SPA rewrite (so deep links work on refresh) and a small
set of security headers.

---

## 4. CORS check

```bash
curl -i -X OPTIONS https://<app>-ml.onrender.com/api/v1/insights/summary \
  -H "Origin: https://<app>.vercel.app" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization"
```

The response must include:

```text
access-control-allow-origin: https://<app>.vercel.app
```

If the header is missing, `CORS_ORIGINS` does not match the browser origin
exactly (scheme, host and port must all match, with no trailing slash).

---

## 5. Smoke test

Run through this list on the deployed URL:

- [ ] Sign up, confirm email (if enabled), log in, log out, password reset.
- [ ] Add an expense and an income; edit and delete both (PIN prompt).
- [ ] Set, change and clear the PIN.
- [ ] Create budgets; apply AI budget recommendations.
- [ ] Create a savings goal and add a contribution.
- [ ] Add a borrow and a lend record; add a repayment.
- [ ] Open **AI insights** after the service has been idle for 15+ minutes and
      confirm the warm-up message appears, then the results load.
- [ ] Open **Reports** and confirm the forecast and unusual-spending panels
      load.
- [ ] Export a CSV.
- [ ] Open the app on a phone-sized viewport.
- [ ] Sign in as a second user and confirm neither user sees the other's data
      (RLS).
- [ ] Open `?demo=1` and confirm synthetic insights still work.

---

## 6. Supabase inactivity (optional)

Supabase Free pauses projects after about a week of low database activity. A
few requests per day are usually enough to keep a project active. If the demo
may go unused for long periods, point a free uptime monitor at the Supabase
REST endpoint once a day with the `apikey` header, or accept the pause and
restore the project from the dashboard when needed.

This is separate from the ML service: do **not** keep the Render instance
awake, because the frontend is designed around its cold start.

---

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| AI panels show “may be waking up” for a minute | Expected on Render Free after 15 minutes idle. The request is still running. |
| `502`/`503` from Render during a deploy | The new instance is starting. Retry after the health check passes. |
| `401` from the ML service | Supabase session expired, or `SUPABASE_URL` is wrong. The client refreshes the token once automatically. |
| `database not configured` in `/api/v1/health` | `DATABASE_URL` is missing on Render. |
| `readyz` returns `503` | Wrong DSN, wrong password, or the direct IPv6-only host was used instead of the Session pooler. |
| CORS error in the browser | `CORS_ORIGINS` does not exactly match the Vercel origin, or the ML service was not redeployed after changing it. |
| Insights never load | Check the browser network tab for the ML request, then check Render logs. The frontend timeout is 120 seconds for the summary. |

---

## Security checklist

- [ ] `.env` and `ml-service/.env` are not committed. They are ignored by
      `.gitignore`; run `git grep -n "service_role\|postgresql://"` before
      publishing the repository.
- [ ] Only the Supabase anon key is present in Vercel environment variables.
- [ ] `ENVIRONMENT=production` and `ML_ALLOW_DEBUG_USER=false` on Render.
- [ ] `CORS_ORIGINS` lists only the deployed frontend origin.
- [ ] Row Level Security is enabled on every financial table (the migrations
      do this).
- [ ] GitHub secret scanning and push protection are enabled on the public
      repository.
- [ ] Supabase Auth redirect URLs contain only the deployed domain and local
      development origins.
