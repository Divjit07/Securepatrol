-- 052: Guards read only their own scans.
--
-- The base policy "Read scans for accessible sites" (schema.sql) let anyone whose
-- profile site matched a checkpoint's site read every scan there, including the
-- GPS columns. That was meant for clients, but guards have a site_id too, so a
-- guard could load every other guard's patrol taps and positions at their home
-- site through the API. No guard screen needs that: guard queries all filter on
-- guard_id = auth.uid() (useGuardClockStatus, offlineQueue). The privacy policy
-- (src/marketing/docs.jsx) says other guards can't see your location.
--
-- After this:
--   guard        → own scans only
--   client       → every scan at their own site (unchanged; patrol proof)
--   admin        → scans at sites they own (unchanged)
--   super_admin  → everything (unchanged)
--
-- ⚠️ Paste into the Supabase SQL editor — never `db push`.

DROP POLICY IF EXISTS "Read scans for accessible sites" ON scans;

CREATE POLICY "Read scans for accessible sites"
  ON scans FOR SELECT USING (
    guard_id = auth.uid()
    OR get_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM checkpoints c
      JOIN floors f ON f.id = c.floor_id
      WHERE c.id = scans.checkpoint_id
      AND (
        user_owns_site(f.site_id)
        OR (get_user_role() = 'client' AND f.site_id = get_user_site_id())
      )
    )
  );
