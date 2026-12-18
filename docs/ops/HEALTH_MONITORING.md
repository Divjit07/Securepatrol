# Production health monitoring

What it gives you, all on free tiers:

| Piece | What it catches | Where |
|---|---|---|
| Job heartbeats | A cron job that stopped running, or runs but fails | `job_heartbeats` table (053) |
| `health-check` edge function | One status: `ok` / `degraded` / `critical` | `supabase/functions/health-check` |
| Health cron + email | Emails you when status changes, reminds every 6 h, says when it recovers | pg_cron `health-check-every-15min` |
| External uptime monitor | Supabase / edge functions / pg_cron itself being down (the in-house alarm can't email if the thing it runs on is dead) | UptimeRobot or Better Stack free plan |
| Client error log | Crashes in the web app and iOS wrap | `app_errors` table, `src/lib/errorReporter.js` |
| GitHub Actions CI | A commit that breaks `npm run build`, or client branding leaking into the bundle | `.github/workflows/ci.yml` |

## One-time setup (owner)

Order matters: the function must exist before the cron starts calling it.

1. **Make a token.** Any long random string, e.g. `openssl rand -hex 32`.
2. **Edge function secrets** (Supabase dashboard → Edge Functions → Secrets, or CLI):
   ```
   supabase secrets set HEALTH_CHECK_TOKEN=<token> --project-ref vktxadadhnrcuxtubzxr
   # optional — default to ROSTER_ALERTS_TO / SCHEDULE_FROM:
   supabase secrets set OPS_ALERTS_TO=<your address> OPS_ALERTS_FROM="Kronus <alerts@kronus.space>" --project-ref vktxadadhnrcuxtubzxr
   ```
3. **Deploy:** `npm run deploy:health-function`, then redeploy the two jobs that now
   write heartbeats: `npm run deploy:alerts-function` and `npm run deploy:digest-functions`.
4. **Vault secret** (SQL editor, same token as step 2):
   ```sql
   SELECT vault.create_secret('<token>', 'health_check_token');
   ```
5. **Run `supabase/migrations/053_ops_health.sql`** in the SQL editor. (Never `supabase db push`.)
6. **Check it:**
   ```
   curl -s https://vktxadadhnrcuxtubzxr.supabase.co/functions/v1/health-check
   curl -s -H "x-health-token: <token>" https://vktxadadhnrcuxtubzxr.supabase.co/functions/v1/health-check
   ```
   Expect `critical` for up to ~30 min at first: jobs show "never succeeded" until each
   runs once after the redeploy. The daily digest stays "never succeeded" until 11:00 UTC.
7. **External uptime monitor** (free): UptimeRobot → New monitor → HTTP(s) →
   URL `https://vktxadadhnrcuxtubzxr.supabase.co/functions/v1/health-check`, interval 5 min,
   alert when status is not 2xx. The public endpoint returns **503 when critical**, so this
   also catches stale jobs. Add `https://kronus.space` as a second monitor.
8. **CI:** nothing to do — the workflow runs on every PR and push to `main`. Optionally add
   repo variable `VITE_SUPABASE_ANON_KEY` so CI builds exactly like prod.

## What counts as what

- **critical** (503, email): DB unreachable; a job silent for more than 2× its interval + 5 min;
  a job failing 2+ runs in a row; `RESEND_API_KEY` missing.
- **degraded** (200, email): one failed job run; failed pg_cron runs or failed cron→function
  HTTP calls in the last hour; more than 20 client errors in the last hour (a guess — tune
  `APP_ERRORS_PER_HOUR_LIMIT`); mail still sent from the `resend.dev` sandbox or from an
  unverified domain.

## Reading client errors

```sql
SELECT fingerprint, max(message) AS message, count(*), max(created_at) AS last_seen,
       array_agg(DISTINCT release) AS releases
FROM app_errors
WHERE created_at > now() - interval '7 days'
GROUP BY fingerprint ORDER BY count(*) DESC;
```

Kept 30 days (`app-errors-retention` cron). Only super admins can read the table.
Production builds only; dev never reports.

**Why not Sentry?** Its free tier (5k errors/month, 1 user) would work and adds source-mapped
stack traces. The in-house table was chosen because it costs nothing, keeps guard and client
data inside your Supabase project, and needs no new vendor. If you outgrow it, swap the body of
`reportError()` for `Sentry.captureException()` — the call sites stay the same.

## Adding a new cron job

1. Add a row: `INSERT INTO job_heartbeats (job_name, expected_interval_minutes) VALUES ('my-job', 60);`
2. At the end of the job call `record_heartbeat('my-job', 'ok' | 'error', detail)`:
   SQL jobs directly (see `run_checkpoint_miss_detection()`), edge functions with
   `db.rpc('record_heartbeat', {...})` using the service-role client.
