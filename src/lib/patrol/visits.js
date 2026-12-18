// Mobile patrol maths — pure functions, no Supabase, no DOM.
//
// Everything a client or admin reads about a car patrol ("sat outside 14 Elm
// for 2m 40s at 01:12") is DERIVED here from raw pings + the route's stops.
// Nothing derived is stored, so changing a stop's radius or dwell re-scores
// every past run honestly instead of leaving stale verdicts in the database.
import { haversineDistance } from '../gps.js'

/** Readings worse than this are too vague to place a car at a house. */
export const MAX_PING_ACCURACY = 80
/** Faster than ~216 km/h between two pings = a GPS jump, not driving. */
const MAX_PLAUSIBLE_SPEED_MS = 60
/** A visit survives a gap this long with no reading (tunnels, GPS hiccups). */
const VISIT_GAP_SECONDS = 180
/** Under this speed the car counts as stopped (for idle time). */
const IDLE_SPEED_MS = 1.5

const t = (p) => (typeof p.recorded_at === 'number' ? p.recorded_at : new Date(p.recorded_at).getTime())

/** Time-ordered, de-duplicated, accuracy-filtered pings with jump spikes removed. */
export function cleanPings(pings = []) {
  const sorted = [...pings]
    .filter((p) => p.latitude != null && p.longitude != null)
    .filter((p) => p.accuracy == null || p.accuracy <= MAX_PING_ACCURACY)
    .sort((a, b) => t(a) - t(b))

  const out = []
  for (const p of sorted) {
    const prev = out[out.length - 1]
    if (prev) {
      const dt = (t(p) - t(prev)) / 1000
      if (dt <= 0) continue
      const d = haversineDistance(prev.latitude, prev.longitude, p.latitude, p.longitude)
      if (d / dt > MAX_PLAUSIBLE_SPEED_MS) continue
    }
    out.push(p)
  }
  return out
}

/** Is a ping inside a stop? A poor fix gets a little slack, capped. */
function insideStop(ping, stop) {
  const d = haversineDistance(ping.latitude, ping.longitude, stop.latitude, stop.longitude)
  const slack = ping.accuracy != null ? Math.min(ping.accuracy * 0.5, 25) : 0
  return { inside: d <= (stop.radius_m ?? 40) + slack, distance: d }
}

/**
 * Every visit to every stop.
 * A visit = consecutive pings inside the stop's radius, tolerating gaps up to
 * VISIT_GAP_SECONDS. Dwell = last inside reading − first inside reading.
 *
 * `now` (ms) lets the guard's live screen count a visit still in progress up
 * to the present moment instead of the last ping.
 */
export function computeVisits(pings, stops, { now = null } = {}) {
  const clean = cleanPings(pings)
  const visits = []

  for (const stop of stops) {
    let current = null
    for (const p of clean) {
      const { inside, distance } = insideStop(p, stop)
      const ts = t(p)
      if (inside) {
        if (current && (ts - current.lastAt) / 1000 > VISIT_GAP_SECONDS) {
          visits.push(current)
          current = null
        }
        if (!current) {
          current = { stopId: stop.id, arrivedAt: ts, lastAt: ts, closest: distance, pings: 0, open: true }
        }
        current.lastAt = ts
        current.closest = Math.min(current.closest, distance)
        current.pings += 1
      } else if (current) {
        current.open = false
        visits.push(current)
        current = null
      }
    }
    if (current) visits.push(current)
  }

  const lastPingAt = clean.length ? t(clean[clean.length - 1]) : null
  return visits
    .map((v) => {
      // Only the visit holding the newest reading can still be in progress.
      const live = v.open && now != null && v.lastAt === lastPingAt
      const departedAt = live ? null : v.lastAt
      const end = live ? Math.max(now, v.lastAt) : v.lastAt
      return {
        stopId: v.stopId,
        arrivedAt: v.arrivedAt,
        departedAt,
        dwellSeconds: Math.max(0, Math.round((end - v.arrivedAt) / 1000)),
        closestMetres: Math.round(v.closest),
        live,
      }
    })
    .sort((a, b) => a.arrivedAt - b.arrivedAt)
}

/**
 * Per-stop verdict for a run.
 *   met     — at least one visit reached the stop's minimum dwell
 *   inside  — the guard is parked there right now, timer still running
 *   short   — visited, but never long enough
 *   missed  — never inside the radius
 */
export function scoreStops(pings, stops, opts = {}) {
  const visits = computeVisits(pings, stops, opts)
  return stops.map((stop) => {
    const mine = visits.filter((v) => v.stopId === stop.id)
    const need = stop.min_dwell_seconds ?? 0
    const best = mine.reduce((m, v) => (v.dwellSeconds > (m?.dwellSeconds ?? -1) ? v : m), null)
    const totalDwell = mine.reduce((s, v) => s + v.dwellSeconds, 0)
    const met = mine.some((v) => v.dwellSeconds >= need)
    const live = mine.find((v) => v.live) || null
    let status = 'missed'
    if (met) status = 'met'
    else if (live) status = 'inside'
    else if (mine.length) status = 'short'
    return {
      stop,
      status,
      visits: mine,
      visitCount: mine.length,
      bestDwell: best?.dwellSeconds ?? 0,
      totalDwell,
      requiredDwell: need,
      firstArrival: mine[0]?.arrivedAt ?? null,
      live,
    }
  })
}

/** Distance, duration, idle time and top speed for a run. */
export function runStats(pings, { startedAt = null, endedAt = null } = {}) {
  const clean = cleanPings(pings)
  let distance = 0
  let idleSeconds = 0
  let maxSpeed = 0
  for (let i = 1; i < clean.length; i += 1) {
    const a = clean[i - 1]
    const b = clean[i]
    const d = haversineDistance(a.latitude, a.longitude, b.latitude, b.longitude)
    const dt = (t(b) - t(a)) / 1000
    distance += d
    const speed = b.speed != null && b.speed >= 0 ? b.speed : dt > 0 ? d / dt : 0
    maxSpeed = Math.max(maxSpeed, speed)
    if (dt > 0 && dt < 600 && d / dt < IDLE_SPEED_MS) idleSeconds += dt
  }
  const start = startedAt ? new Date(startedAt).getTime() : clean[0] ? t(clean[0]) : null
  const end = endedAt ? new Date(endedAt).getTime() : clean.length ? t(clean[clean.length - 1]) : null
  // Longest silence — a phone that stopped reporting is a question to ask.
  let longestGap = 0
  for (let i = 1; i < clean.length; i += 1) longestGap = Math.max(longestGap, (t(clean[i]) - t(clean[i - 1])) / 1000)
  return {
    distanceMetres: Math.round(distance),
    durationSeconds: start && end ? Math.max(0, Math.round((end - start) / 1000)) : 0,
    idleSeconds: Math.round(idleSeconds),
    maxSpeedKmh: Math.round(maxSpeed * 3.6),
    pingCount: clean.length,
    rejectedPings: pings.length - clean.length,
    longestGapSeconds: Math.round(longestGap),
    simulatedPings: pings.filter((p) => p.simulated).length,
  }
}

/** Nearest stop that still needs time, for the guard's "next stop" hint. */
export function nextStop(scored, position) {
  const open = scored.filter((s) => s.status !== 'met')
  if (!open.length) return null
  if (!position) return { ...open[0], distance: null }
  return open
    .map((s) => ({
      ...s,
      distance: haversineDistance(position.latitude, position.longitude, s.stop.latitude, s.stop.longitude),
    }))
    .sort((a, b) => a.distance - b.distance)[0]
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m) return `${m}m ${String(sec).padStart(2, '0')}s`
  return `${sec}s`
}

export function formatDistance(metres) {
  if (metres == null) return '—'
  if (metres < 1000) return `${Math.round(metres)} m`
  return `${(metres / 1000).toFixed(metres < 10000 ? 2 : 1)} km`
}

export const STOP_STATUS = {
  met: { label: 'Done', color: '#7fd09f' },
  inside: { label: 'Parked', color: '#96ee60' },
  short: { label: 'Too short', color: '#f5b84b' },
  missed: { label: 'Missed', color: '#ef4444' },
}
