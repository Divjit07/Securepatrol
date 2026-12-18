// /guard/patrol — Mobile patrol mode (night car patrols).
//
// Pick a route → Start → drive. The phone records the route in the background
// (native app) or with the screen on (browser). Each stop on the route has a
// radius and a minimum dwell; parking inside the circle starts its timer and
// the stop turns green once the dwell is met. End patrol closes the run; the
// office and the client can replay it.
//
// `demo` (dev harness only) seeds { routes, run, route, track } and skips
// Supabase and GPS entirely.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Car, Play, Square, MapPin, Navigation, CloudUpload, AlertTriangle, CheckCircle2, Timer } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PatrolMap from '../components/patrol/PatrolMap.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { fetchRoutes, fetchRoute, fetchMyActiveRun, startRun, endRun } from '../lib/patrol/api.js'
import { startTracker, trackingSource, drainPendingPatrolUploads } from '../lib/patrol/tracker.js'
import { scoreStops, nextStop, runStats, formatDuration, formatDistance, STOP_STATUS } from '../lib/patrol/visits.js'
import { isNativeShell } from '../lib/native.js'

function useNow(active) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return undefined
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

export default function GuardPatrol({ demo = null }) {
  const { user } = useAuth()
  const guardId = demo ? 'demo-guard' : user?.id
  const [routes, setRoutes] = useState(demo?.routes || [])
  const [run, setRun] = useState(demo?.run || null)
  const [route, setRoute] = useState(demo?.route || null)
  const [track, setTrack] = useState(demo?.track || [])
  const [queued, setQueued] = useState(0)
  const [gpsError, setGpsError] = useState(null)
  const [lastFix, setLastFix] = useState(demo?.track?.[demo.track.length - 1] || null)
  const [loading, setLoading] = useState(!demo)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pickedRoute, setPickedRoute] = useState('')
  const [vehicle, setVehicle] = useState('')
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [endNote, setEndNote] = useState('')
  const [finished, setFinished] = useState(demo?.finished || null)
  const trackerRef = useRef(null)
  const now = useNow(!!run)
  const nowForScore = demo?.now ?? now

  // Initial load: an active run resumes; otherwise list routes.
  useEffect(() => {
    if (demo || !guardId) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const [active, list] = await Promise.all([fetchMyActiveRun(guardId), fetchRoutes({ activeOnly: true })])
        if (cancelled) return
        setRoutes(list)
        drainPendingPatrolUploads(guardId, { exceptRunId: active?.id })
        if (active) {
          setRun(active)
          setRoute(list.find((r) => r.id === active.route_id) || (await fetchRoute(active.route_id)))
        }
      } catch (e) {
        if (!cancelled) setError(e.message || 'Could not load patrol routes.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [guardId, demo])

  // Tracker lifecycle follows the active run.
  useEffect(() => {
    if (demo || !run || run.status !== 'active' || !guardId) return undefined
    const tracker = startTracker({
      runId: run.id,
      guardId,
      onUpdate: ({ track: t, queued: q, lastFix: f, error: e }) => {
        setTrack(t)
        setQueued(q)
        if (f) setLastFix(f)
        setGpsError(e)
      },
    })
    trackerRef.current = tracker
    return () => {
      tracker.stop()
      trackerRef.current = null
    }
  }, [run, guardId, demo])

  const scored = useMemo(
    () => (route ? scoreStops(track, route.stops, { now: nowForScore }) : []),
    [route, track, nowForScore],
  )
  // Mid-patrol, an unvisited stop is just "not yet" (grey), not "missed".
  const statusById = useMemo(
    () => Object.fromEntries(scored.filter((s) => s.status !== 'missed').map((s) => [s.stop.id, s.status])),
    [scored],
  )
  const done = scored.filter((s) => s.status === 'met').length
  const next = useMemo(() => nextStop(scored, lastFix), [scored, lastFix])
  const head = lastFix ? { latitude: lastFix.latitude, longitude: lastFix.longitude, heading: lastFix.heading } : null

  const handleStart = useCallback(async () => {
    if (!pickedRoute) return
    setBusy(true)
    setError('')
    try {
      const r = await startRun({ routeId: pickedRoute, vehicleLabel: vehicle, trackingSource: trackingSource() })
      setRoute(routes.find((x) => x.id === pickedRoute))
      setTrack([])
      setFinished(null)
      setRun(r)
    } catch (e) {
      setError(e.message || 'Could not start the patrol.')
    } finally {
      setBusy(false)
    }
  }, [pickedRoute, vehicle, routes])

  const handleEnd = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const left = (await trackerRef.current?.stop({ clear: true })) ?? 0
      trackerRef.current = null
      const ended = await endRun(run.id, endNote)
      setFinished({
        run: ended,
        scored: scoreStops(track, route.stops),
        stats: runStats(track, { startedAt: ended.started_at, endedAt: ended.ended_at }),
        unsynced: left,
      })
      setRun(null)
      setConfirmEnd(false)
      setEndNote('')
    } catch (e) {
      setError(e.message || 'Could not end the patrol.')
    } finally {
      setBusy(false)
    }
  }, [run, endNote, track, route])

  const elapsed = run ? (nowForScore - new Date(run.started_at).getTime()) / 1000 : 0
  const missedCount = scored.filter((s) => s.status !== 'met').length

  return (
    <Layout variant="guard">
      <PageHeader
        title="Mobile patrol"
        description={run ? `${route?.name || 'Route'} · ${route?.siteName || ''}` : 'Drive a route. Park at each stop until it turns green.'}
      />

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-accent-red/40 bg-accent-red/10 p-3 text-sm text-ink">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-red" /> {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent-orange border-t-transparent" />
        </div>
      ) : run ? (
        <div className="space-y-4">
          {/* Status strip */}
          <div className="grid grid-cols-3 gap-2">
            <Stat label="On patrol" value={formatDuration(elapsed)} mono />
            <Stat label="Stops done" value={`${done}/${scored.length}`} mono />
            <Stat
              label={queued ? 'To upload' : 'Synced'}
              value={queued ? String(queued) : '✓'}
              mono
              tone={queued > 50 ? 'warn' : 'ok'}
            />
          </div>

          {gpsError ? (
            <div className="flex items-start gap-2 rounded-xl border border-accent-red/40 bg-accent-red/10 p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-red" />
              <span>{gpsError}</span>
            </div>
          ) : !isNativeShell() && !demo ? (
            <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-ink-2">
              Browser mode: keep this screen on and the app open. Locking the phone pauses GPS. The Kronus
              app records in the background.
            </p>
          ) : null}

          <PatrolMap
            stops={route?.stops || []}
            statusById={statusById}
            track={track}
            head={head}
            follow
            fitKey={route?.id}
            className="h-72 sm:h-96"
          />

          {next && (
            <div className="dk-card flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-orange/15">
                {next.status === 'inside' ? (
                  <Timer className="h-5 w-5 text-accent-orange" />
                ) : (
                  <Navigation className="h-5 w-5 text-accent-orange" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="dk-label">{next.status === 'inside' ? 'Parked at' : 'Next stop'}</p>
                <p className="truncate font-semibold text-ink">{next.stop.name}</p>
                <p className="text-xs text-ink-2">
                  {next.status === 'inside'
                    ? `${formatDuration(Math.max(0, next.requiredDwell - (next.live?.dwellSeconds || 0)))} to go`
                    : `${formatDistance(next.distance)} away · stay ${formatDuration(next.requiredDwell)}`}
                </p>
              </div>
            </div>
          )}

          <StopList scored={scored} />

          {confirmEnd ? (
            <div className="dk-card space-y-3 p-4">
              <p className="font-semibold text-ink">End this patrol?</p>
              {missedCount > 0 && (
                <p className="text-sm text-ink-2">
                  {missedCount} stop{missedCount === 1 ? '' : 's'} not done yet. Add a note for the office.
                </p>
              )}
              <textarea
                value={endNote}
                onChange={(e) => setEndNote(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder={missedCount ? 'e.g. Road closed on Elm Ave' : 'Optional note'}
                className="sp-input"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmEnd(false)} className="dk-btn-2 flex-1" disabled={busy}>
                  Keep driving
                </button>
                <button
                  type="button"
                  onClick={handleEnd}
                  disabled={busy || (missedCount > 0 && endNote.trim().length < 3)}
                  className="dk-cta flex-1 disabled:opacity-50"
                >
                  {busy ? 'Ending…' : 'End patrol'}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmEnd(true)} className="dk-btn-2 w-full">
              <Square className="h-4 w-4" /> End patrol
            </button>
          )}
        </div>
      ) : finished ? (
        <FinishedCard finished={finished} onDone={() => setFinished(null)} />
      ) : (
        <div className="space-y-4">
          {routes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-ink-2">
              No patrol routes for your sites yet. Your office sets them up.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <p className="dk-label">Choose a route</p>
                {routes.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setPickedRoute(r.id)}
                    className={`dk-card flex w-full items-center gap-3 p-4 text-left transition ${
                      pickedRoute === r.id ? 'ring-2 ring-accent-orange' : ''
                    }`}
                  >
                    <Car className="h-5 w-5 shrink-0 text-accent-orange" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{r.name}</span>
                      <span className="block text-xs text-ink-2">
                        {r.siteName} · {r.stops.length} stop{r.stops.length === 1 ? '' : 's'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <div>
                <label className="sp-label" htmlFor="vehicle">
                  Vehicle (optional)
                </label>
                <input
                  id="vehicle"
                  value={vehicle}
                  onChange={(e) => setVehicle(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Unit 3 · ABCD 123"
                  className="sp-input"
                />
              </div>
              <button
                type="button"
                onClick={handleStart}
                disabled={!pickedRoute || busy}
                className="dk-cta w-full disabled:opacity-50"
              >
                <Play className="h-4 w-4" /> {busy ? 'Starting…' : 'Start patrol'}
              </button>
              {!isNativeShell() && (
                <p className="text-center text-xs text-ink-2">
                  In a browser, GPS only records while the screen is on.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </Layout>
  )
}

function Stat({ label, value, mono, tone }) {
  return (
    <div className="dk-card p-3">
      <p className="dk-label truncate">{label}</p>
      <p
        className={`mt-1 text-lg font-bold ${mono ? 'font-mono' : ''} ${
          tone === 'warn' ? 'text-[#f5b84b]' : 'text-ink'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

export function StopList({ scored, onSelect }) {
  return (
    <ol className="space-y-2">
      {scored.map((s, i) => {
        const meta = STOP_STATUS[s.status]
        const shown = s.live ? s.live.dwellSeconds : s.bestDwell
        const pct = s.requiredDwell ? Math.min(100, (shown / s.requiredDwell) * 100) : s.visitCount ? 100 : 0
        return (
          <li key={s.stop.id}>
            <button
              type="button"
              onClick={() => onSelect?.(s)}
              className="dk-card flex w-full items-center gap-3 p-3 text-left"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold text-[#111]"
                style={{ background: s.status === 'missed' && !s.visitCount ? '#9aa3b2' : meta.color }}
              >
                {s.status === 'met' ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-ink">{s.stop.name}</span>
                  <span className="shrink-0 font-mono text-xs text-ink-2">
                    {formatDuration(shown)} / {formatDuration(s.requiredDwell)}
                  </span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
                  <span
                    className="block h-full rounded-full transition-[width] duration-700"
                    style={{ width: `${pct}%`, background: meta.color }}
                  />
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function FinishedCard({ finished, onDone }) {
  const { scored, stats, unsynced } = finished
  const met = scored.filter((s) => s.status === 'met').length
  return (
    <div className="space-y-4">
      <div className="dk-card p-5 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-accent-green" />
        <p className="mt-2 text-xl font-bold text-ink">Patrol ended</p>
        <p className="mt-1 text-sm text-ink-2">
          {met} of {scored.length} stops done · {formatDistance(stats.distanceMetres)} ·{' '}
          {formatDuration(stats.durationSeconds)}
        </p>
        {unsynced > 0 && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#f5b84b]">
            <CloudUpload className="h-3.5 w-3.5" /> {unsynced} GPS points still uploading. Keep the app open
            when you have signal.
          </p>
        )}
      </div>
      <StopList scored={scored} />
      <button type="button" onClick={onDone} className="dk-cta w-full">
        <MapPin className="h-4 w-4" /> Done
      </button>
    </div>
  )
}
