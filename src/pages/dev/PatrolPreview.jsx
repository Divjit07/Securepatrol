// Dev-only harness for mobile patrols (/dev/patrol) — the REAL pages fed a
// synthetic night drive through their `demo` prop, so they can be screenshotted
// without a session, a phone or a car.
//
//   /dev/patrol                 guard live screen, mid-patrol, parked at stop 4
//   /dev/patrol?view=replay     admin replay of a finished run
//   /dev/patrol?view=client     the same replay in the client portal
//   /dev/patrol?view=routes     admin route editor
//   /dev/patrol?view=start      guard route picker
import { useSearchParams } from 'react-router-dom'
import GuardPatrol from '../GuardPatrol.jsx'
import PatrolReplay from '../PatrolReplay.jsx'
import AdminPatrolRoutes from '../AdminPatrolRoutes.jsx'

const SITE = { id: 'site-1', name: 'Forest Hill Residents' }

const STOPS = [
  { name: '14 Elm Ave', latitude: 43.69402, longitude: -79.41182, min: 2 },
  { name: '31 Old Forest Hill Rd', latitude: 43.69655, longitude: -79.41455, min: 2 },
  { name: 'Ravine gate', latitude: 43.69915, longitude: -79.41262, min: 3 },
  { name: '8 Strathearn Blvd', latitude: 43.70052, longitude: -79.41728, min: 2 },
  { name: '102 Dunvegan Rd', latitude: 43.69758, longitude: -79.40731, min: 2 },
  { name: 'Clubhouse lot', latitude: 43.69488, longitude: -79.40595, min: 5 },
].map((s, i) => ({
  id: `stop-${i + 1}`,
  route_id: 'route-1',
  name: s.name,
  address: `${s.name}, Toronto, ON`,
  latitude: s.latitude,
  longitude: s.longitude,
  radius_m: 40,
  min_dwell_seconds: s.min * 60,
  sort_order: i,
  active: true,
}))

const ROUTE = { id: 'route-1', site_id: SITE.id, name: 'Forest Hill night loop', siteName: SITE.name, active: true, expected_laps: 1, stops: STOPS }
const ROUTE_2 = { id: 'route-2', site_id: SITE.id, name: 'Ravine + clubhouse check', siteName: SITE.name, active: true, expected_laps: 1, stops: STOPS.slice(2, 6) }

// Deterministic jitter so screenshots don't change between reloads.
let seed = 7
const rand = () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const jitter = (m) => (rand() - 0.5) * 2 * (m / 111_000)

/**
 * Drive the stops in order. `dwell[i]` = seconds parked at stop i (0 = drive
 * past without stopping, null = skip the stop entirely).
 */
function synthDrive(start, dwell) {
  const pings = []
  let t = start
  let pos = { latitude: 43.6915, longitude: -79.4089 }
  const push = (lat, lng, speed) =>
    pings.push({ recorded_at: new Date(t).toISOString(), latitude: lat + jitter(4), longitude: lng + jitter(4), accuracy: 6 + rand() * 8, speed, heading: null, simulated: false })
  STOPS.forEach((stop, i) => {
    if (dwell[i] === undefined) return
    const target = dwell[i] === null ? { latitude: stop.latitude + 0.0011, longitude: stop.longitude + 0.0016 } : stop
    const steps = 14
    for (let k = 1; k <= steps; k += 1) {
      const f = k / steps
      t += 9000
      push(pos.latitude + (target.latitude - pos.latitude) * f, pos.longitude + (target.longitude - pos.longitude) * f, 9 + rand() * 4)
    }
    pos = { latitude: target.latitude, longitude: target.longitude }
    const parked = dwell[i] || 0
    for (let s = 0; s < parked; s += 20) {
      t += 20000
      push(stop.latitude, stop.longitude, 0)
    }
  })
  return pings
}

const night = new Date()
night.setHours(23, 4, 0, 0)
if (new Date().getHours() < 12) night.setDate(night.getDate() - 1)
const nightStr = `${night.getFullYear()}-${String(night.getMonth() + 1).padStart(2, '0')}-${String(night.getDate()).padStart(2, '0')}`

// Finished run: stop 3 too short, stop 5 skipped.
const RUN1_PINGS = synthDrive(night.getTime(), [150, 140, 95, 200, null, 320])
const RUN1 = {
  id: 'run-1',
  route_id: 'route-1',
  site_id: SITE.id,
  guard_id: 'g1',
  vehicle_label: 'Unit 3 · CKRN 482',
  started_at: night.toISOString(),
  ended_at: RUN1_PINGS[RUN1_PINGS.length - 1].recorded_at,
  status: 'completed',
  end_note: 'Dunvegan blocked by a moving truck, will hit it first next lap.',
  tracking_source: 'native',
  profiles: { name: 'Divjit Singh' },
  patrol_routes: { name: ROUTE.name },
  sites: { name: SITE.name },
}
const night2 = new Date(night.getTime() + 2.5 * 3600_000)
const RUN2_PINGS = synthDrive(night2.getTime(), [130, 125, 190, 130, 140, 310])
const RUN2 = {
  ...RUN1,
  id: 'run-2',
  started_at: night2.toISOString(),
  ended_at: RUN2_PINGS[RUN2_PINGS.length - 1].recorded_at,
  end_note: null,
  profiles: { name: 'Aman Gill' },
  vehicle_label: 'Unit 1',
}

export default function PatrolPreview() {
  const [params] = useSearchParams()
  const view = params.get('view')

  if (view === 'replay' || view === 'client') {
    return (
      <PatrolReplay
        variant={view === 'client' ? 'client' : 'admin'}
        demo={{
          night: nightStr,
          runs: [RUN2, RUN1].reverse(),
          routesById: { 'route-1': ROUTE },
          pingsByRun: { 'run-1': RUN1_PINGS, 'run-2': RUN2_PINGS },
        }}
      />
    )
  }

  if (view === 'routes') {
    return <AdminPatrolRoutes demo={{ sites: [SITE], routes: [ROUTE, ROUTE_2] }} />
  }

  if (view === 'start') {
    return <GuardPatrol demo={{ routes: [ROUTE, ROUTE_2] }} />
  }

  // Live: three stops done, parked at stop 4 for 70s of its 2 minutes.
  const start = Date.now() - 20 * 60_000
  const live = synthDrive(start, [150, 140, 200, 70]).map((p) => ({ ...p, recorded_at: new Date(p.recorded_at).getTime() }))
  const last = live[live.length - 1].recorded_at
  return (
    <GuardPatrol
      demo={{
        routes: [ROUTE],
        route: ROUTE,
        track: live,
        now: last + 5000,
        run: { id: 'live', route_id: 'route-1', started_at: new Date(start).toISOString(), status: 'active' },
      }}
    />
  )
}
