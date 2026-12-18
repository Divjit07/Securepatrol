-- 055: Mobile patrol — night car patrols with continuous GPS.
--
-- A building patrol is proven by NFC taps. A car patrol across a neighbourhood
-- has no tags to tap: the proof is the drive itself. So:
--
--   patrol_routes  — a named route for a site ("Forest Hill night loop")
--   patrol_stops   — the houses / gates / lots on it, each with a radius and a
--                    minimum dwell ("sit outside 14 Elm Ave for 2 minutes")
--   patrol_runs    — one guard driving one route once (start → end)
--   patrol_pings   — the raw GPS breadcrumbs of a run
--
-- Raw pings are immutable: guards insert, nobody updates or deletes them.
-- Stop visits (arrived / left / dwell / met-or-short) are DERIVED from pings
-- in src/lib/patrol/visits.js, the same way payroll is derived from punches —
-- never stored over the raw evidence.
--
-- Who sees what:
--   guard  : routes at their home site or any site they hold a published shift
--            at; their OWN runs and pings only (same privacy line as 052)
--   client : routes, runs and pings at their own site (route replay is the
--            point of the feature for them)
--   admin  : everything at sites they own; super_admin everything
--
-- ⚠️ Paste into the Supabase SQL editor — never `db push`.

-- ---- tables ----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.patrol_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  notes text,
  -- Optional: how many laps of the route a night is expected to include.
  expected_laps int NOT NULL DEFAULT 1 CHECK (expected_laps BETWEEN 1 AND 50),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patrol_routes_site_idx ON public.patrol_routes (site_id);

CREATE TABLE IF NOT EXISTS public.patrol_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.patrol_routes(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  address text,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  -- A car parks on the street, not at the door: 40 m default, not 20.
  radius_m int NOT NULL DEFAULT 40 CHECK (radius_m BETWEEN 10 AND 500),
  min_dwell_seconds int NOT NULL DEFAULT 120 CHECK (min_dwell_seconds BETWEEN 0 AND 7200),
  sort_order int NOT NULL DEFAULT 0,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patrol_stops_route_idx ON public.patrol_stops (route_id, sort_order);

CREATE TABLE IF NOT EXISTS public.patrol_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.patrol_routes(id) ON DELETE RESTRICT,
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  guard_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_label text CHECK (vehicle_label IS NULL OR length(vehicle_label) <= 60),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  end_note text CHECK (end_note IS NULL OR length(end_note) <= 500),
  -- 'native' = Capacitor background GPS; 'web' = browser watchPosition (foreground only)
  tracking_source text NOT NULL DEFAULT 'web' CHECK (tracking_source IN ('native', 'web'))
);

CREATE INDEX IF NOT EXISTS patrol_runs_site_started_idx ON public.patrol_runs (site_id, started_at DESC);
CREATE INDEX IF NOT EXISTS patrol_runs_guard_started_idx ON public.patrol_runs (guard_id, started_at DESC);
-- One live run per guard at a time.
CREATE UNIQUE INDEX IF NOT EXISTS patrol_runs_one_active_per_guard
  ON public.patrol_runs (guard_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.patrol_pings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES public.patrol_runs(id) ON DELETE CASCADE,
  guard_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy real,
  speed real,
  heading real,
  -- The OS flags mock/simulated locations; keep it as evidence, don't drop it.
  simulated boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now(),
  -- Offline buffers retry; the same reading must not land twice.
  UNIQUE (run_id, recorded_at)
);

CREATE INDEX IF NOT EXISTS patrol_pings_run_time_idx ON public.patrol_pings (run_id, recorded_at);

ALTER TABLE public.patrol_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patrol_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patrol_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patrol_pings ENABLE ROW LEVEL SECURITY;

-- ---- helpers ---------------------------------------------------------------

-- Sites a guard may drive routes for: home site + any site with a published
-- shift for them (cross-site rostering, 046).
CREATE OR REPLACE FUNCTION public.guard_can_patrol_site(p_site_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT get_user_role() = 'guard' AND (
    p_site_id = get_user_site_id()
    OR EXISTS (
      SELECT 1 FROM shifts s
      WHERE s.guard_id = auth.uid()
        AND s.status = 'published'
        AND s.site_id = p_site_id
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.guard_can_patrol_site(uuid) TO authenticated;

-- ---- patrol_routes ---------------------------------------------------------

DROP POLICY IF EXISTS "Read patrol routes" ON public.patrol_routes;
CREATE POLICY "Read patrol routes" ON public.patrol_routes
  FOR SELECT USING (
    user_owns_site(site_id)
    OR (get_user_role() = 'client' AND site_id = get_user_site_id())
    OR guard_can_patrol_site(site_id)
  );

DROP POLICY IF EXISTS "Admin manages patrol routes" ON public.patrol_routes;
CREATE POLICY "Admin manages patrol routes" ON public.patrol_routes
  FOR ALL USING (user_owns_site(site_id)) WITH CHECK (user_owns_site(site_id));

-- ---- patrol_stops ----------------------------------------------------------

DROP POLICY IF EXISTS "Read patrol stops" ON public.patrol_stops;
CREATE POLICY "Read patrol stops" ON public.patrol_stops
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM patrol_routes r
      WHERE r.id = patrol_stops.route_id
        AND (
          user_owns_site(r.site_id)
          OR (get_user_role() = 'client' AND r.site_id = get_user_site_id())
          OR guard_can_patrol_site(r.site_id)
        )
    )
  );

DROP POLICY IF EXISTS "Admin manages patrol stops" ON public.patrol_stops;
CREATE POLICY "Admin manages patrol stops" ON public.patrol_stops
  FOR ALL USING (
    EXISTS (SELECT 1 FROM patrol_routes r WHERE r.id = patrol_stops.route_id AND user_owns_site(r.site_id))
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM patrol_routes r WHERE r.id = patrol_stops.route_id AND user_owns_site(r.site_id))
  );

-- ---- patrol_runs -----------------------------------------------------------
-- Guards never write runs directly — start/end go through the RPCs below.

DROP POLICY IF EXISTS "Read patrol runs" ON public.patrol_runs;
CREATE POLICY "Read patrol runs" ON public.patrol_runs
  FOR SELECT USING (
    guard_id = auth.uid()
    OR user_owns_site(site_id)
    OR (get_user_role() = 'client' AND site_id = get_user_site_id())
  );

-- Admin can close a run a guard forgot to end (status/end fields only matter).
DROP POLICY IF EXISTS "Admin updates patrol runs" ON public.patrol_runs;
CREATE POLICY "Admin updates patrol runs" ON public.patrol_runs
  FOR UPDATE USING (user_owns_site(site_id)) WITH CHECK (user_owns_site(site_id));

-- ---- patrol_pings ----------------------------------------------------------

DROP POLICY IF EXISTS "Read patrol pings" ON public.patrol_pings;
CREATE POLICY "Read patrol pings" ON public.patrol_pings
  FOR SELECT USING (
    guard_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM patrol_runs r
      WHERE r.id = patrol_pings.run_id
        AND (
          user_owns_site(r.site_id)
          OR (get_user_role() = 'client' AND r.site_id = get_user_site_id())
        )
    )
  );

-- A guard inserts pings only into their own run, only for readings taken
-- while that run was open. Buffered (offline) pings may arrive after the run
-- ended as long as they were RECORDED before it ended.
DROP POLICY IF EXISTS "Guard inserts own patrol pings" ON public.patrol_pings;
CREATE POLICY "Guard inserts own patrol pings" ON public.patrol_pings
  FOR INSERT WITH CHECK (
    guard_id = auth.uid()
    AND recorded_at <= now() + interval '2 minutes'
    AND EXISTS (
      SELECT 1 FROM patrol_runs r
      WHERE r.id = patrol_pings.run_id
        AND r.guard_id = auth.uid()
        AND patrol_pings.recorded_at >= r.started_at - interval '1 minute'
        AND (r.ended_at IS NULL OR patrol_pings.recorded_at <= r.ended_at + interval '1 minute')
    )
  );
-- No UPDATE / DELETE policies on pings: raw evidence is immutable.

-- ---- RPCs ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.start_patrol_run(
  p_route_id uuid,
  p_vehicle_label text DEFAULT NULL,
  p_tracking_source text DEFAULT 'web'
)
RETURNS public.patrol_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_route patrol_routes;
  v_run patrol_runs;
BEGIN
  IF get_user_role() <> 'guard' THEN
    RAISE EXCEPTION 'Only guards can start a patrol';
  END IF;

  SELECT * INTO v_route FROM patrol_routes WHERE id = p_route_id AND active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Route not found or inactive';
  END IF;

  IF NOT guard_can_patrol_site(v_route.site_id) THEN
    RAISE EXCEPTION 'You are not assigned to this site';
  END IF;

  -- Resume rather than error if the guard already has this route running
  -- (app restarted mid-patrol).
  SELECT * INTO v_run FROM patrol_runs
   WHERE guard_id = auth.uid() AND status = 'active';
  IF FOUND THEN
    IF v_run.route_id = p_route_id THEN
      RETURN v_run;
    END IF;
    RAISE EXCEPTION 'End your current patrol before starting another';
  END IF;

  INSERT INTO patrol_runs (route_id, site_id, guard_id, vehicle_label, tracking_source)
  VALUES (
    p_route_id,
    v_route.site_id,
    auth.uid(),
    NULLIF(trim(coalesce(p_vehicle_label, '')), ''),
    CASE WHEN p_tracking_source = 'native' THEN 'native' ELSE 'web' END
  )
  RETURNING * INTO v_run;

  RETURN v_run;
END;
$$;

CREATE OR REPLACE FUNCTION public.end_patrol_run(p_run_id uuid, p_note text DEFAULT NULL)
RETURNS public.patrol_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run patrol_runs;
BEGIN
  UPDATE patrol_runs
     SET status = 'completed',
         ended_at = now(),
         end_note = NULLIF(trim(coalesce(p_note, '')), '')
   WHERE id = p_run_id
     AND guard_id = auth.uid()
     AND status = 'active'
  RETURNING * INTO v_run;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active patrol to end';
  END IF;
  RETURN v_run;
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_patrol_run(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_patrol_run(uuid, text) TO authenticated;

-- Live run list on the admin replay page.
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE patrol_runs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
