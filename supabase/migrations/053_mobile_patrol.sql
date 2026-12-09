-- 053: Mobile patrol — planned routes across sites + live GPS pings.
--
-- patrol_routes: an admin's ordered list of sites a mobile guard drives between.
--   Stops are stored denormalized ({site_id, name, lat, lng}) so the assigned
--   guard can read the whole route without needing read access to every site.
-- guard_pings: a position every ~2 min, ONLY from a guard assigned to a route,
--   only while clocked in with the app open (enforced in the app; the insert
--   policy below enforces "assigned to that route"). Scans and clock punches are
--   untouched — a ping never proves a patrol (the NFC tap does) and never
--   touches payroll.
--
-- Who sees pings: the guard (own), the admin who owns the route, super_admin.
-- Clients never see them.
--
-- ⚠️ Paste into the Supabase SQL editor — never `db push`.

CREATE TABLE IF NOT EXISTS public.patrol_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  guard_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  stops jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(stops) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patrol_routes_guard_idx ON public.patrol_routes (guard_id);

CREATE TABLE IF NOT EXISTS public.guard_pings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  guard_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  route_id uuid NOT NULL REFERENCES public.patrol_routes(id) ON DELETE CASCADE,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy_m real CHECK (accuracy_m IS NULL OR accuracy_m >= 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS guard_pings_guard_time_idx
  ON public.guard_pings (guard_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS guard_pings_route_time_idx
  ON public.guard_pings (route_id, recorded_at DESC);

ALTER TABLE public.patrol_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guard_pings ENABLE ROW LEVEL SECURITY;

-- Routes: admins manage their own; super_admin all; the assigned guard reads.
DROP POLICY IF EXISTS "Admins manage own routes" ON public.patrol_routes;
CREATE POLICY "Admins manage own routes"
  ON public.patrol_routes FOR ALL
  USING (
    get_user_role() = 'super_admin'
    OR (get_user_role() = 'admin' AND admin_id = auth.uid())
  )
  WITH CHECK (
    get_user_role() = 'super_admin'
    OR (
      get_user_role() = 'admin'
      AND admin_id = auth.uid()
      -- Every stop must be a site this admin owns: a route grants its guard
      -- tap access to each stop (below), so a foreign site would leak.
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(stops) e
        WHERE NOT user_owns_site((e->>'site_id')::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "Guard reads assigned routes" ON public.patrol_routes;
CREATE POLICY "Guard reads assigned routes"
  ON public.patrol_routes FOR SELECT
  USING (guard_id = auth.uid());

-- Pings: a guard may only write their own, and only for a route assigned to them.
DROP POLICY IF EXISTS "Route guard inserts own pings" ON public.guard_pings;
CREATE POLICY "Route guard inserts own pings"
  ON public.guard_pings FOR INSERT
  WITH CHECK (
    guard_id = auth.uid()
    AND recorded_at BETWEEN now() - interval '5 minutes' AND now() + interval '1 minute'
    AND EXISTS (
      SELECT 1 FROM public.patrol_routes r
      WHERE r.id = guard_pings.route_id AND r.guard_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Read pings" ON public.guard_pings;
CREATE POLICY "Read pings"
  ON public.guard_pings FOR SELECT
  USING (
    guard_id = auth.uid()
    OR get_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM public.patrol_routes r
      WHERE r.id = guard_pings.route_id AND r.admin_id = auth.uid()
    )
  );
-- No UPDATE/DELETE policies: pings are append-only, like raw punches.

-- ---- Route guards can tap checkpoints at every stop on their route ----------
-- Mirrors 046 (rostered-site access), keyed on the route instead of a shift at
-- that site. Least-privilege: only while the guard has a published shift
-- (anywhere) within ±18 h, so a route assignment alone grants nothing off duty.
CREATE OR REPLACE FUNCTION public.guard_on_route_at_site(p_site_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM patrol_routes r
    WHERE r.guard_id = auth.uid()
      AND r.stops @> jsonb_build_array(jsonb_build_object('site_id', p_site_id::text))
  )
  AND EXISTS (
    SELECT 1 FROM shifts s
    WHERE s.guard_id = auth.uid()
      AND s.status = 'published'
      AND s.ends_at   >= now() - interval '18 hours'
      AND s.starts_at <= now() + interval '18 hours'
  );
$$;

GRANT EXECUTE ON FUNCTION public.guard_on_route_at_site(uuid) TO authenticated;

DROP POLICY IF EXISTS "Guard reads route site" ON sites;
CREATE POLICY "Guard reads route site" ON sites
  FOR SELECT USING (get_user_role() = 'guard' AND guard_on_route_at_site(id));

DROP POLICY IF EXISTS "Guard reads route site floors" ON floors;
CREATE POLICY "Guard reads route site floors" ON floors
  FOR SELECT USING (get_user_role() = 'guard' AND guard_on_route_at_site(site_id));

DROP POLICY IF EXISTS "Guard reads route site checkpoints" ON checkpoints;
CREATE POLICY "Guard reads route site checkpoints" ON checkpoints
  FOR SELECT USING (
    get_user_role() = 'guard'
    AND EXISTS (
      SELECT 1 FROM floors f
      WHERE f.id = checkpoints.floor_id AND guard_on_route_at_site(f.site_id)
    )
  );

DROP POLICY IF EXISTS "Guard inserts scans at route site" ON scans;
CREATE POLICY "Guard inserts scans at route site" ON scans
  FOR INSERT WITH CHECK (
    guard_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM checkpoints c
      JOIN floors f ON f.id = c.floor_id
      WHERE c.id = scans.checkpoint_id AND guard_on_route_at_site(f.site_id)
    )
  );
