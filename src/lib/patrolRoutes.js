// Mobile patrol routes + live pings (migration 053). Throws on error, like the
// other src/lib data functions; callers that must survive a missing migration
// catch and fall back to empty.
import { supabase } from './supabase.js'

const ROUTE_COLUMNS = 'id, name, guard_id, stops, updated_at'

export async function fetchRoutes() {
  const { data, error } = await supabase.from('patrol_routes').select(ROUTE_COLUMNS).order('name')
  if (error) throw error
  return data || []
}

export async function fetchMyRoutes(guardId) {
  const { data, error } = await supabase
    .from('patrol_routes')
    .select(ROUTE_COLUMNS)
    .eq('guard_id', guardId)
    .order('name')
  if (error) throw error
  return data || []
}

/** Insert or update. `stops` = [{ site_id, name, lat, lng }] in visit order. */
export async function saveRoute({ id, name, guard_id, stops }) {
  const row = {
    name: name.trim(),
    guard_id: guard_id || null,
    stops: stops.map(({ site_id, name: n, lat, lng }) => ({ site_id, name: n, lat, lng })),
    updated_at: new Date().toISOString(),
  }
  const query = id
    ? supabase.from('patrol_routes').update(row).eq('id', id)
    : supabase.from('patrol_routes').insert(row)
  const { error } = await query
  if (error) throw error
}

export async function deleteRoute(id) {
  const { error } = await supabase.from('patrol_routes').delete().eq('id', id)
  if (error) throw error
}

export async function sendPing({ routeId, lat, lng, accuracy }) {
  const { error } = await supabase.from('guard_pings').insert({
    route_id: routeId,
    lat,
    lng,
    accuracy_m: accuracy ?? null,
  })
  if (error) throw error
}

/** Pings since `sinceIso`, newest first, with the guard's name. */
export async function fetchPingsSince(sinceIso) {
  const { data, error } = await supabase
    .from('guard_pings')
    .select('id, guard_id, route_id, lat, lng, accuracy_m, recorded_at, profiles:guard_id(name)')
    .gte('recorded_at', sinceIso)
    .order('recorded_at', { ascending: false })
    .limit(3000)
  if (error) throw error
  return data || []
}

/** Site ids each guard scanned at since `sinceIso` → Map<guardId, Set<siteId>>. */
export async function fetchSitesVisited(guardIds, sinceIso) {
  const visited = new Map()
  if (!guardIds.length) return visited
  const { data, error } = await supabase
    .from('scans')
    .select('guard_id, checkpoints(floors(site_id))')
    .in('guard_id', guardIds)
    .eq('status', 'pass')
    .gte('scanned_at', sinceIso)
    .limit(5000)
  if (error) throw error
  for (const s of data || []) {
    const siteId = s.checkpoints?.floors?.site_id
    if (!siteId) continue
    if (!visited.has(s.guard_id)) visited.set(s.guard_id, new Set())
    visited.get(s.guard_id).add(siteId)
  }
  return visited
}

export function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}
