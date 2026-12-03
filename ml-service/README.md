# MeroHisab ML Service

FastAPI + scikit-learn service that owns all machine-learning work for MeroHisab.
It is **server-side only**: the React app never talks to Supabase with elevated
credentials, and the browser only renders what this API returns.

## What is implemented

| Capability | Model / approach | Endpoint |
| --- | --- | --- |
| Smart expense and income categorisation | TF-IDF (word + character n-grams) + Logistic Regression, seeded with the default catalogue, keyword fallback | `POST /api/v1/categorize` |
| Expense forecasting | Linear trend, seasonal linear model, ARIMA for 24+ months | `GET /api/v1/forecast/expenses` |
| Anomaly detection | Isolation Forest + robust median/MAD baselines | `GET /api/v1/anomalies` |
| Budget recommendations | Robust monthly medians with income capping | `GET /api/v1/budgets/recommendations` |
| Spending patterns | K-Means over monthly category-share vectors | `GET /api/v1/insights/spending-patterns` |
| Financial health score | Six explainable weighted components | `GET /api/v1/insights/health-score` |
| Savings goal prediction | Trailing contributions, cash-flow fallback | `GET /api/v1/insights/savings-goals` |
| Insights summary | Composes the three insight features for one dashboard call | `GET /api/v1/insights/summary` |
| Synthetic bootstrap | Seeded Nepali household dataset, in memory only | `POST /api/v1/synthetic/transactions` |
| Auth probe | Confirms which user a token resolves to | `GET /api/v1/auth/whoami` |

All model endpoints accept `source=synthetic|live`. Synthetic is the default while
there is no personal history; live reads the signed-in user's Supabase rows.

## Architecture

```
React --Bearer JWT--> FastAPI --explicit user-scoped SQL--> Supabase pooler
                                   |
                                   +--> per-user models in a TTL cache
```

- **Identity:** the Supabase access token is verified against the project JWKS
  (or a legacy HS256 secret). `sub` is the only source of `user_id`; a user id in
  a request body is never trusted.
- **Data:** reads use the Postgres session pooler via `psycopg`. Every query is
  scoped with `where user_id = %s` because service credentials bypass RLS.
- **Cache:** keyed by `source:user:feature:data_version[:params]`. The data
  version is derived from row counts and `updated_at`, so a new transaction
  invalidates the relevant model.
- **Cold start:** below the configured threshold the API returns a usable
  fallback (keyword categories, robust baselines, median budgets) with
  `meta.insufficient_data = true` and an explanatory warning.

## Categorisation

The categoriser is trained per user, per transaction kind, from that user's own
labelled transactions. It is *seeded* with the default category catalogue so
that every category an account owns is learnable straight away.

- **Catalogue.** `app/categories.py` mirrors `src/services/defaultCategories.js`
  (20 expense + 12 income categories) and owns the keyword rules for each of
  them. `tests/test_categories.py` fails if the two catalogues drift apart.
- **Seeding.** A category with fewer than four of the user's own rows is topped
  up with keyword examples derived from the catalogue, so `Travel`, `Education`
  or `Bank Charges` can be suggested even when the account has only a handful
  of notes. Custom categories are seeded from the words of their own name.
- **Two models.** Expenses and income are trained separately and never suggest
  each other's categories. Income used to be keyword-only; it now uses the
  trained model whenever the account has enough labelled income rows.
- **Keyword fallback.** When there is not enough history for a model, the
  keyword rules answer instead. They match on word boundaries (so `bus` never
  matches `business` and `charge` never matches `recharge`), weigh multi-word
  phrases higher, and fall back to the matching `Other` category when a note is
  not recognised.
- **Blending.** The trained probabilities and the keyword distribution are
  combined, so a category the model has never seen can still surface as an
  alternative without overriding what the personal history says.

## Setup with conda

Python 3.12 is required. The repository already has a compatible `ml312` env:

```bash
conda activate ml312
cd ml-service
pip install -r requirements-dev.txt
cp .env.example .env       # fill in real values
```

If the env does not exist:

```bash
conda create -n ml312 python=3.12 -y
conda activate ml312
cd ml-service
pip install -r requirements-dev.txt
```

### Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` or `SUPABASE_DB_URL` | Session pooler URI used for user-scoped reads |
| `SUPABASE_URL` (or `VITE_SUPABASE_URL`) | Project URL used to derive the JWKS endpoint |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional server-only secret; not used by the current features |
| `SUPABASE_JWT_SECRET` | Optional legacy HS256 fallback; prefer JWKS |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `ML_DEFAULT_DATA_SOURCE` | `synthetic` or `live` |
| `ML_ALLOW_DEBUG_USER`, `ML_DEBUG_USER_ID` | Local-only auth bypass; never enable in production |
| `ML_MIN_*` | Cold-start thresholds for each model |
| `ML_MAX_CLUSTERS`, `ML_HEALTH_LOOKBACK_MONTHS`, `ML_SAVINGS_LOOKBACK_MONTHS` | Insight tuning (optional) |

The service-role key and database DSN are **never** exposed to Vite and must not
appear in `VITE_*` variables.

Both the repository-root `.env` and `ml-service/.env` are read, with the
service-local file taking precedence. Paths are resolved from the package
location, so they also work when the server is started from the repository root
(`npm run ml:dev` → `uvicorn --app-dir ml-service`).

## Run

```bash
conda activate ml312
cd ml-service
uvicorn app.main:app --reload --port 7000
```

From the repository root:

```bash
npm run ml:dev     # uvicorn ... --port 7000 --app-dir ml-service
npm run ml:test    # pytest
npm run ml:lint    # ruff
```

OpenAPI docs: <http://127.0.0.1:7000/docs>.

### Local authentication

Requests need `Authorization: Bearer <supabase-access-token>`. For quick local
experiments set these in `ml-service/.env`:

```bash
ML_ALLOW_DEBUG_USER=true
ML_DEBUG_USER_ID=00000000-0000-0000-0000-000000000001
```

The bypass is ignored when `ENVIRONMENT=production`, and it only applies when no
`Authorization` header is sent. Restart the server after editing `.env`.

```bash
# Debug bypass: no token needed.
curl http://127.0.0.1:7000/api/v1/auth/whoami

# Real token: verify it in isolation before testing a model.
curl http://127.0.0.1:7000/api/v1/auth/whoami \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"

curl -X POST http://127.0.0.1:7000/api/v1/categorize \
  -H 'Content-Type: application/json' \
  -d '{"note":"momo and tea"}'
```

#### Authentication troubleshooting

`/api/v1/auth/whoami` returns the resolved `user_id`, `auth_mode` (`debug` or
`jwt`) and `auth_configured`. The 401 message now states the actual reason:

| Message | Cause / fix |
| --- | --- |
| `Missing bearer token` | No `Authorization` header and the debug bypass is off. Check `ML_ALLOW_DEBUG_USER`/`ML_DEBUG_USER_ID` in `ml-service/.env` and restart. |
| `Authorization header must use the Bearer scheme` | Header was sent without the `Bearer ` prefix. |
| `Token has expired` | Copy a fresh access token after the frontend refreshes the session. |
| `Token uses HS256, but this project's JWKS exposes asymmetric keys` | The pasted value is an API key (anon/publishable) or an old token, not the current access token. Or set `SUPABASE_JWT_SECRET` for a legacy HS256 project. |
| `Token signing key (kid) is not published` | Token belongs to a different Supabase project or predates a signing-key rotation. |
| `Token issuer does not match` | `SUPABASE_URL` points at a different project. |

Supabase projects created or migrated to asymmetric signing keys issue **ES256**
access tokens; JWKS verification is used automatically and no JWT secret is
needed. `SUPABASE_JWT_SECRET` is only for legacy HS256 projects.

## Insights

All insight routes accept `source=synthetic|live` like the other models.

```bash
# Spending modes over the last 12 complete months.
curl 'http://127.0.0.1:7000/api/v1/insights/spending-patterns?months=12'

# Heads-up display: score, grade, and per-component explanations.
curl 'http://127.0.0.1:7000/api/v1/insights/health-score?months=6'

# Projection for every active goal, or one goal.
curl 'http://127.0.0.1:7000/api/v1/insights/savings-goals'
curl 'http://127.0.0.1:7000/api/v1/insights/savings-goals?goal_id=<uuid>'

# One call for the dashboard.
curl 'http://127.0.0.1:7000/api/v1/insights/summary'
```

**Spending patterns.** Months are clustered, not users. Each month becomes a
vector of category shares, then K-Means (seed 42) labels the patterns
(`Rent heavy`, `Food & Transport heavy`, …). Below six complete months the
service returns the overall spending mix instead and sets
`meta.insufficient_data`.

**Health score.** Six components are scored 0–100 and combined:

| Component | Weight | Target |
| --- | --- | --- |
| Savings rate | 25% | ≥20% of income kept |
| Budget adherence | 20% | every category budget met |
| Expense stability | 15% | low month-to-month variation |
| Debt service | 15% | loan repayments under 30% of income |
| Savings buffer | 15% | 3 months of expenses saved |
| Savings momentum | 10% | ≥10% of income saved recently |

Components with no data (no budgets, no loans, no savings goals) are omitted and
the remaining weights are renormalised, so the score is never penalised for
features the user has not started using. Grades: A ≥85, B ≥70, C ≥55, D ≥40,
F below 40.

**Savings goals.** The projection uses the average of the last three months of
contributions. With no recent contributions it falls back to available monthly
cash flow over a six-month window and marks confidence `low`. Each goal reports
`status` (`on_track`, `at_risk`, `overdue`, `stalled`, `completed`),
`projected_date`, and `required_monthly` when a target date exists.

Receipt scanning (OCR) and automatic recurring-expense detection are intentionally
**not** part of this service. Recurring rules remain user-created in the React
app.

## Response contract

Successful model responses share an envelope:

```json
{
  "data": { "...": "feature-specific" },
  "meta": {
    "source": "synthetic",
    "model_version": "categorizer-v2",
    "trained_at": "2026-12-01T06:00:00Z",
    "sample_size": 611,
    "insufficient_data": false,
    "warnings": []
  }
}
```

Errors are structured, and auth errors explain the exact failure:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Missing bearer token",
    "details": {"expected": "Authorization: Bearer <supabase-access-token>"}
  }
}
```

## Browser consumption

The React app uses `VITE_ML_API_URL` (default `http://127.0.0.1:7000`) and sends
`Authorization: Bearer <supabase-access-token>` from the current user session.
Its transport is `src/lib/mlApi.js`; shared dashboard insights come from
`GET /api/v1/insights/summary`. The browser requests `source=live` by default,
or `source=synthetic` when opened with `?demo=1`. For deployment, set the public
service URL in the frontend and add the **frontend origin** to `CORS_ORIGINS`.
Never expose the service-role key or database DSN to the browser.

## Testing and linting

```bash
cd ml-service
pytest              # 152 tests, fully offline via seeded fixtures
ruff check app tests
ruff format --check app tests
```

The suite covers authentication, cross-user isolation of synthetic data, model
cold starts, the default category catalogue and its drift check, categorisation
of every default expense and income category, forecast/anomaly/budget
invariants, spending-pattern clustering, health-score reweighting, savings
projections, response contracts and CORS. Live database tests are intentionally
not part of the default run because they require a reachable Supabase project;
the pooler path is covered with a stub database instead.

## Docker

```bash
docker build -t merohisab-ml ./ml-service
docker run --rm -p 8000:8000 --env-file ml-service/.env merohisab-ml
```

The container binds to `$PORT` (falling back to `8000`), so the same image
works on Render, Cloud Run and other hosts that inject a port.

See [`../DEPLOYMENT.md`](../DEPLOYMENT.md) for the Render Free deployment. The
free instance sleeps after 15 minutes without traffic; the next request waits
for a cold start of roughly a minute, and the React app shows a warm-up message
while it waits.

## Feature scope

- Spending patterns, financial health score and savings goal predictions are
  complete. Receipt OCR and recurring detection were intentionally skipped;
  recurring rules stay user-created in the React app.
- The React app reads these endpoints through `src/services/insights.js` and an
  `InsightsContext`, attaching the Supabase access token to every request. The
  aggregate `GET /api/v1/insights/summary` is the recommended single call for
  the dashboard.
