// "Your route tonight" on the guard dashboard: the stops in order, which ones
// already have a tap today, and a directions link per stop.
import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, Navigation, Radio } from 'lucide-react'
import { fetchSitesVisited, startOfToday } from '../lib/patrolRoutes.js'
import { routeStats } from '../lib/map/routeMath.js'

export default function GuardRouteCard({ guardId, route, tracking }) {
  const [visited, setVisited] = useState(new Set())

  useEffect(() => {
    if (!guardId || !route) return
    fetchSitesVisited([guardId], startOfToday())
      .then((m) => setVisited(m.get(guardId) || new Set()))
      .catch(() => {})
  }, [guardId, route?.id])

  if (!route) return null
  const { roadKm, driveMinutes } = routeStats(route.stops)
  const done = route.stops.filter((s) => visited.has(s.site_id)).length

  return (
    <section className="sp-card mb-6 p-4" aria-labelledby="guard-route-title">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="guard-route-title" className="truncate text-base font-semibold text-ink">{route.name}</h2>
          <p className="num text-xs text-ink-2">
            {done}/{route.stops.length} stops tapped today · ≈ {roadKm.toFixed(1)} km · ≈ {driveMinutes} min driving
          </p>
        </div>
        {tracking && (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-accent-orange/15 px-2.5 py-1 text-[11px] font-semibold text-accent-orange">
            <Radio className="h-3.5 w-3.5" /> Live GPS on
          </span>
        )}
      </div>
      {tracking && (
        <p className="mt-2 text-xs text-ink-2">
          While you’re clocked in with Kronus open, your office sees your position every 2 minutes.
          It stops when you clock out.
        </p>
      )}
      <ol className="mt-3 space-y-2">
        {route.stops.map((s, i) => {
          const isDone = visited.has(s.site_id)
          return (
            <li key={s.site_id} className="flex items-center gap-3 rounded-xl bg-ink/5 px-3 py-2.5">
              {isDone ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-orange" aria-label="Tapped today" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-ink-2" aria-label="Not yet" />
              )}
              <span className="min-w-0 flex-1 truncate text-sm text-ink">
                <span className="num mr-1.5 text-ink-2">{i + 1}.</span>
                {s.name}
              </span>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold text-ink ring-1 ring-[color:var(--hairline-strong)]"
              >
                <Navigation className="h-3.5 w-3.5" /> Directions
              </a>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
