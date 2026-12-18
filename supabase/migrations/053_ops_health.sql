-- 053: Production health — job heartbeats, client error log, health snapshot,
-- and a health-check cron that emails when something breaks.
--
-- Run by hand in the Supabase SQL editor (never `supabase db push`).
-- BEFORE running: create the Vault secret the health cron uses (step 0 below),
-- and deploy the health-check edge function (docs/ops/HEALTH_MONITORING.md).
--
-- Why heartbeats: pg_cron's own job_run_details only proves the HTTP request
-- was *queued* (net.http_post is async). An edge function that throws, or a
-- digest that silently stops sending, still shows "succeeded" there. So each
-- job now writes its own heartbeat when it really finishes, and the health
-- check compares that against how often the job is supposed to run.

-- ---------------------------------------------------------------------------
-- 0) One-time, run separately BEFORE this file (pick a long random string,
--    and set the SAME value as the HEALTH_CHECK_TOKEN edge-function secret):
--
--      SELECT vault.create_secret('<long-random-token>', 'health_check_token');
--
--    Kept in Vault so the token never lands in git, unlike the anon key in 026.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1) Heartbeats — one row per scheduled job, upserted on every run.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_heartbeats (
  job_name                  text PRIMARY KEY,
  expected_interval_minutes integer NOT NULL CHECK (expected_interval_minutes > 0),
  last_run_at               timestamptz,
  last_ok_at                timestamptz,
  last_status               text CHECK (last_status IN ('ok', 'error')),
  last_detail               text,
  consecutive_failures      integer NOT NULL DEFAULT 0,
  updated_at                timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.job_heartbeats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super admins read heartbeats" ON public.job_heartbeats;
CREATE POLICY "super admins read heartbeats" ON public.job_heartbeats
  FOR SELECT TO authenticated
  USING (get_user_role() = 'super_admin');

-- Expected cadence of every job we watch. A job is "stale" once it has been
-- silent for 2x its interval (+5 min of slack for the 10/15/30-min jobs).
INSERT INTO public.job_heartbeats (job_name, expected_interval_minutes) VALUES
  ('roster-alerts',             10),
  ('checkpoint-miss-detection', 30),
  ('ai-daily-digest',           1440),
  ('health-check',              15)
ON CONFLICT (job_name) DO UPDATE
  SET expected_interval_minutes = EXCLUDED.expected_interval_minutes;

CREATE OR REPLACE FUNCTION public.record_heartbeat(
  p_job_name text,
  p_status   text DEFAULT 'ok',
  p_detail   text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO job_heartbeats (job_name, expected_interval_minutes, last_run_at,
                              last_ok_at, last_status, last_detail,
                              consecutive_failures, updated_at)
  VALUES (p_job_name, 60, now(),
          CASE WHEN p_status = 'ok' THEN now() END,
          p_status, left(p_detail, 1000),
          CASE WHEN p_status = 'ok' THEN 0 ELSE 1 END, now())
  ON CONFLICT (job_name) DO UPDATE SET
    last_run_at          = now(),
    last_ok_at           = CASE WHEN p_status = 'ok' THEN now() ELSE job_heartbeats.last_ok_at END,
    last_status          = p_status,
    last_detail          = left(p_detail, 1000),
    consecutive_failures = CASE WHEN p_status = 'ok' THEN 0
                                ELSE job_heartbeats.consecutive_failures + 1 END,
    updated_at           = now();
END;
$$;

REVOKE ALL ON FUNCTION public.record_heartbeat(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_heartbeat(text, text, text) TO service_role;

-- ---------------------------------------------------------------------------
-- 2) Checkpoint-miss cron: wrap the SQL job so it records a heartbeat, and a
--    failure is logged instead of vanishing into cron.job_run_details.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.run_checkpoint_miss_detection()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  n := detect_checkpoint_misses();
  PERFORM record_heartbeat('checkpoint-miss-detection', 'ok', n || ' new misses');
EXCEPTION WHEN OTHERS THEN
  PERFORM record_heartbeat('checkpoint-miss-detection', 'error', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.run_checkpoint_miss_detection() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('checkpoint-miss-detection-every-30min') WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'checkpoint-miss-detection-every-30min'
);
SELECT cron.schedule(
  'checkpoint-miss-detection-every-30min',
  '*/30 * * * *',
  $$ SELECT public.run_checkpoint_miss_detection(); $$
);

-- ---------------------------------------------------------------------------
-- 3) Client error log — the zero-cost stand-in for Sentry. The web/iOS app
--    posts uncaught errors here (src/lib/errorReporter.js). Insert-only for
--    clients; only super admins can read. Length caps keep abuse cheap.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_errors (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  user_id     uuid DEFAULT auth.uid(),
  kind        text NOT NULL CHECK (kind IN ('error', 'unhandledrejection', 'react')),
  message     text NOT NULL CHECK (char_length(message) <= 1000),
  stack       text CHECK (char_length(stack) <= 4000),
  url         text CHECK (char_length(url) <= 500),
  release     text CHECK (char_length(release) <= 64),
  user_agent  text CHECK (char_length(user_agent) <= 300),
  fingerprint text NOT NULL CHECK (char_length(fingerprint) <= 64)
);

CREATE INDEX IF NOT EXISTS app_errors_created_at_idx ON public.app_errors (created_at DESC);
CREATE INDEX IF NOT EXISTS app_errors_fingerprint_idx ON public.app_errors (fingerprint, created_at DESC);

ALTER TABLE public.app_errors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can report an error" ON public.app_errors;
CREATE POLICY "anyone can report an error" ON public.app_errors
  FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NOT DISTINCT FROM auth.uid());

DROP POLICY IF EXISTS "super admins read errors" ON public.app_errors;
CREATE POLICY "super admins read errors" ON public.app_errors
  FOR SELECT TO authenticated
  USING (get_user_role() = 'super_admin');

-- Keep 30 days of errors (free-tier DB is 500 MB).
SELECT cron.unschedule('app-errors-retention') WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'app-errors-retention'
);
SELECT cron.schedule(
  'app-errors-retention',
  '17 3 * * *',
  $$ DELETE FROM public.app_errors WHERE created_at < now() - interval '30 days'; $$
);

-- ---------------------------------------------------------------------------
-- 4) Health snapshot — one call the health-check function reads. The cron and
--    net schemas are not exposed to the API, so this SECURITY DEFINER function
--    is the window into them.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_ops_health()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'checked_at', now(),
    'heartbeats', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'job', h.job_name,
        'expected_interval_minutes', h.expected_interval_minutes,
        'last_run_at', h.last_run_at,
        'last_ok_at', h.last_ok_at,
        'last_status', h.last_status,
        'last_detail', h.last_detail,
        'consecutive_failures', h.consecutive_failures,
        'stale', h.last_ok_at IS NULL
                 OR h.last_ok_at < now() - make_interval(mins => h.expected_interval_minutes * 2 + 5)
      ) ORDER BY h.job_name)
      FROM job_heartbeats h
    ), '[]'::jsonb),
    -- pg_cron runs that failed in the last hour (SQL errors in the job itself).
    'cron_failures_1h', (
      SELECT count(*) FROM cron.job_run_details
      WHERE status = 'failed' AND start_time > now() - interval '1 hour'
    ),
    'cron_inactive_jobs', COALESCE((
      SELECT jsonb_agg(jobname) FROM cron.job WHERE NOT active
    ), '[]'::jsonb),
    -- pg_net responses (cron → edge function calls) that errored in the last hour.
    'http_failures_1h', (
      SELECT count(*) FROM net._http_response
      WHERE created > now() - interval '1 hour'
        AND (status_code >= 400 OR error_msg IS NOT NULL OR timed_out)
    ),
    'app_errors_1h', (
      SELECT count(*) FROM app_errors WHERE created_at > now() - interval '1 hour'
    ),
    'app_errors_24h_top', COALESCE((
      SELECT jsonb_agg(t) FROM (
        SELECT fingerprint, max(message) AS message, count(*) AS n
        FROM app_errors WHERE created_at > now() - interval '24 hours'
        GROUP BY fingerprint ORDER BY count(*) DESC LIMIT 5
      ) t
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.get_ops_health() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_ops_health() TO service_role;

-- ---------------------------------------------------------------------------
-- 5) Alert de-dupe state — so a broken job emails once, then every 6 h, and
--    once more when it recovers, instead of every 15 minutes.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ops_alert_state (
  id           boolean PRIMARY KEY DEFAULT true CHECK (id),
  last_status  text NOT NULL DEFAULT 'ok',
  last_problems text,
  last_sent_at timestamptz
);
INSERT INTO public.ops_alert_state (id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.ops_alert_state ENABLE ROW LEVEL SECURITY;  -- service role only

-- ---------------------------------------------------------------------------
-- 6) Health-check cron every 15 min, authenticated with the Vault token.
-- ---------------------------------------------------------------------------
SELECT cron.unschedule('health-check-every-15min') WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'health-check-every-15min'
);
SELECT cron.schedule(
  'health-check-every-15min',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://vktxadadhnrcuxtubzxr.supabase.co/functions/v1/health-check?alert=1',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-health-token', (SELECT decrypted_secret FROM vault.decrypted_secrets
                         WHERE name = 'health_check_token' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);
