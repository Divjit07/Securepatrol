// Mobile patrol data access. Throws on error, like the rest of src/lib.
import { supabase } from '../supabase.js'

const STOP_COLS =
  'id, route_id, name, address, latitude, longitude, radius_m, min_dwell_seconds, sort_order, notes, active'

// ---- routes & stops ---------------------------------------------------------

/** Routes the caller can read (RLS scopes guards/clients/admins), with stops. */
export async function fetchRoutes({ siteIds = null, activeOnly = false } = {}) {
  let q = supabase
    .from('patrol_routes')
    .select(`id, site_id, name, notes, expected_laps, active, created_at, sites(name), patrol_stops(${STOP_COLS})`)
    .order('name')
  if (siteIds) {
    if (!siteIds.length) return []
    q = q.in('site_id', siteIds)
  }
  if (activeOnly) q = q.eq('active', true)
  const { data, error } = await q
  if (error) throw error
  return (data || []).map(normalizeRoute)
}

export async function fetchRoute(routeId) {
  const { data, error } = await supabase
    .from('patrol_routes')
    .select(`id, site_id, name, notes, expected_laps, active, created_at, sites(name), patrol_stops(${STOP_COLS})`)
    .eq('id', routeId)
    .single()
  if (error) throw error
  return normalizeRoute(data)
}

function normalizeRoute(r) {
  const stops = [...(r.patrol_stops || [])]
    .filter((s) => s.active !== false)
    .sort((a, b) => a.sort_order - b.sort_order)
  return { ...r, siteName: r.sites?.name || '', stops }
}

export async function createRoute({ siteId, name, notes = null, createdBy = null }) {
  const { data, error } = await supabase
    .from('patrol_routes')
    .insert({ site_id: siteId, name: name.trim(), notes, created_by: createdBy })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateRoute(routeId, patch) {
  const { error } = await supabase.from('patrol_routes').update(patch).eq('id', routeId)
  if (error) throw error
}

export async function deleteRoute(routeId) {
  // Routes with past runs are kept (FK RESTRICT) — retire them instead.
  const { error } = await supabase.from('patrol_routes').delete().eq('id', routeId)
  if (error) {
    if (error.code === '23503') {
      await updateRoute(routeId, { active: false })
      return { retired: true }
    }
    throw error
  }
  return { retired: false }
}

export async function saveStop(stop) {
  const row = {
    route_id: stop.route_id,
    name: stop.name.trim(),
    address: stop.address || null,
    latitude: Number(stop.latitude),
    longitude: Number(stop.longitude),
    radius_m: Number(stop.radius_m) || 40,
    min_dwell_seconds: Number(stop.min_dwell_seconds) || 0,
    sort_order: Number(stop.sort_order) || 0,
    notes: stop.notes || null,
  }
  const q = stop.id
    ? supabase.from('patrol_stops').update(row).eq('id', stop.id).select().single()
    : supabase.from('patrol_stops').insert(row).select().single()
  const { data, error } = await q
  if (error) throw error
  return data
}

export async function deleteStop(stopId) {
  // Soft delete: past runs were scored against this stop.
  const { error } = await supabase.from('patrol_stops').update({ active: false }).eq('id', stopId)
  if (error) throw error
}

export async function reorderStops(stops) {
  await Promise.all(
    stops.map((s, i) =>
      supabase
        .from('patrol_stops')
        .update({ sort_order: i })
        .eq('id', s.id)
        .then(({ error }) => {
          if (error) throw error
        }),
    ),
  )
}

// ---- runs -------------------------------------------------------------------

const RUN_COLS =
  'id, route_id, site_id, guard_id, vehicle_label, started_at, ended_at, status, end_note, tracking_source, profiles:guard_id(name), patrol_routes(name), sites(name)'

export async function startRun({ routeId, vehicleLabel = null, trackingSource = 'web' }) {
  const { data, error } = await supabase.rpc('start_patrol_run', {
    p_route_id: routeId,
    p_vehicle_label: vehicleLabel,
    p_tracking_source: trackingSource,
  })
  if (error) throw error
  return data
}

export async function endRun(runId, note = null) {
  const { data, error } = await supabase.rpc('end_patrol_run', { p_run_id: runId, p_note: note })
  if (error) throw error
  return data
}

export async function fetchMyActiveRun(guardId) {
  const { data, error } = await supabase
    .from('patrol_runs')
    .select(RUN_COLS)
    .eq('guard_id', guardId)
    .eq('status', 'active')
    .maybeSingle()
  if (error) throw error
  return data
}

/** Runs that overlap [from, to), newest first. */
export async function fetchRuns({ siteIds = null, from, to, guardId = null }) {
  let q = supabase
    .from('patrol_runs')
    .select(RUN_COLS)
    .gte('started_at', from)
    .lt('started_at', to)
    .order('started_at', { ascending: false })
  if (siteIds) {
    if (!siteIds.length) return []
    q = q.in('site_id', siteIds)
  }
  if (guardId) q = q.eq('guard_id', guardId)
  const { data, error } = await q
  if (error) throw error
  return data || []
}

/** All pings of a run, paged past PostgREST's 1000-row cap. */
export async function fetchRunPings(runId) {
  const page = 1000
  const rows = []
  for (let offset = 0; ; offset += page) {
    const { data, error } = await supabase
      .from('patrol_pings')
      .select('recorded_at, latitude, longitude, accuracy, speed, heading, simulated')
      .eq('run_id', runId)
      .order('recorded_at')
      .range(offset, offset + page - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < page) break
  }
  return rows
}

/** Upload buffered pings. Duplicates (retries) are ignored by the unique key. */
export async function uploadPings(runId, guardId, pings) {
  if (!pings.length) return
  const rows = pings.map((p) => ({
    run_id: runId,
    guard_id: guardId,
    recorded_at: new Date(p.recorded_at).toISOString(),
    latitude: p.latitude,
    longitude: p.longitude,
    accuracy: p.accuracy ?? null,
    speed: p.speed ?? null,
    heading: p.heading ?? null,
    simulated: !!p.simulated,
  }))
  const { error } = await supabase
    .from('patrol_pings')
    .upsert(rows, { onConflict: 'run_id,recorded_at', ignoreDuplicates: true })
  if (error) throw error
}
