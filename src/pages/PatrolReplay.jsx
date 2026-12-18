// /admin/patrols and /client/patrols — replay a night car patrol.
//
// Pick a night → pick a run → watch the car drive it. Each stop shows when the
// guard arrived, how long they stayed, and whether that met the route's
// minimum. Every number is derived from the raw pings at view time.
//
// `demo` (dev harness only): { runs, routesById, pingsByRun } — skips Supabase.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Play, Pause, Car, Route as RouteIcon, AlertTriangle, Radio, Settings2 } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PatrolMap from '../components/patrol/PatrolMap.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { fetchSitesForAdmin } from '../lib/scans.js'
import { fetchRuns, fetchRunPings, fetchRoute } from '../lib/patrol/api.js'
import { supabase } from '../lib/supabase.js'
import { scoreStops, runStats, formatDuration, formatDistance, STOP_STATUS } from '../lib/patrol/visits.js'

const SPEEDS = [10, 60, 300]

function dateInput(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Night of D" = runs that started between D 12:00 and D+1 12:00 local. */
function nightWindow(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const from = new Date(y, m - 1, d, 12, 0, 0)
  const to = new Date(y, m - 1, d + 1, 12, 0, 0)
  return { from: from.toISOString(), to: to.toISOString() }
}

function defaultNight() {
  const now = new Date()
  // Before noon you are still looking at last night.
  if (now.getHours() < 12) now.setDate(now.getDate() - 1)
  return dateInput(now)
}

const fmtTime = (ms) =>
  ms == null ? '—' : new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })

const ts = (p) => (typeof p.recorded_at === 'number' ? p.recorded_at : new Date(p.recorded_at).getTime())

export default function PatrolReplay({ variant = 'admin', demo = null }) {
  const { user, profile } = useAuth()
  const isAdmin = variant === 'admin'
  const [night, setNight] = useState(demo?.night || defaultNight())
  const [runs, setRuns] = useState(demo?.runs || [])
  const [runId, setRunId] = useState(demo?.runs?.[0]?.id || '')
  const [route, setRoute] = useState(null)
  const [pings, setPings] = useState([])
  const [loadingRuns, setLoadingRuns] = useState(!demo)
  const [loadingRun, setLoadingRun] = useState(false)
  const [error, setError] = useState('')
  const [cursor, setCursor] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(60)
  const rafRef = useRef(null)

  const run = runs.find((r) => r.id === runId) || null

  // Runs for the night
  useEffect(() => {
    if (demo || !user) return undefined
    let cancelled = false
    setLoadingRuns(true)
    ;(async () => {
      try {
        const { from, to } = nightWindow(night)
        let siteIds = null
        if (isAdmin) siteIds = (await fetchSitesForAdmin(user.id, profile?.role)).map((s) => s.id)
        else if (profile?.site_id) siteIds = [profile.site_id]
        const list = await fetchRuns({ siteIds, from, to })
        if (cancelled) return
        setRuns(list)
        setRunId((id) => (list.some((r) => r.id === id) ? id : list[0]?.id || ''))
      } catch (e) {
        if (!cancelled) setError(e.message || 'Could not load patrol runs.')
      } finally {
        if (!cancelled) setLoadingRuns(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [night, user, profile, isAdmin, demo])

  // One run's route + pings (refreshed while the run is live)
  useEffect(() => {
    if (!run) {
      setRoute(null)
      setPings([])
      return undefined
    }
    if (demo) {
      setRoute(demo.routesById[run.route_id])
      setPings(demo.pingsByRun[run.id] || [])
      setCursor(null)
      return undefined
    }
    let cancelled = false
    const load = async (first) => {
      if (first) setLoadingRun(true)
      try {
        const [r, p] = await Promise.all([first ? fetchRoute(run.route_id) : null, fetchRunPings(run.id)])
        if (cancelled) return
        if (r) setRoute(r)
        setPings(p)
      } catch (e) {
        if (!cancelled) setError(e.message || 'Could not load the run.')
      } finally {
        if (!cancelled && first) setLoadingRun(false)
      }
    }
    setCursor(null)
    setPlaying(false)
    load(true)
    const id = run.status === 'active' ? setInterval(() => load(false), 20_000) : null
    return () => {
      cancelled = true
      if (id) clearInterval(id)
    }
  }, [run, demo])

  const startMs = run ? new Date(run.started_at).getTime() : 0
  const lastPingMs = pings.length ? ts(pings[pings.length - 1]) : startMs
  const endMs = run?.ended_at ? Math.max(new Date(run.ended_at).getTime(), lastPingMs) : lastPingMs
  const at = cursor ?? endMs

  const visible = useMemo(() => pings.filter((p) => ts(p) <= at), [pings, at])
  const scoredAt = useMemo(() => (route ? scoreStops(visible, route.stops) : []), [route, visible])
  const scoredFinal = useMemo(() => (route ? scoreStops(pings, route.stops) : []), [route, pings])
  const stats = useMemo(
    () => runStats(pings, { startedAt: run?.started_at, endedAt: run?.ended_at }),
    [pings, run],
  )
  const statusById = useMemo(() => Object.fromEntries(scoredAt.map((s) => [s.stop.id, s.status])), [scoredAt])
  const headPing = visible[visible.length - 1] || null
  const head = headPing ? { latitude: headPing.latitude, longitude: headPing.longitude, heading: headPing.heading } : null

  // Playback
  useEffect(() => {
    if (!playing) return undefined
    let last = performance.now()
    const step = (nowT) => {
      const dt = nowT - last
      last = nowT
      setCursor((c) => {
        const next = (c ?? startMs) + dt * speed
        if (next >= endMs) {
          setPlaying(false)
          return null
        }
        return next
      })
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafRef.current)
  }, [playing, speed, startMs, endMs])

  const togglePlay = () => {
    if (!playing && (cursor == null || cursor >= endMs)) setCursor(startMs)
    setPlaying((p) => !p)
  }

  const closeRun = async () => {
    if (!run) return
    try {
      const { error: e } = await supabase
        .from('patrol_runs')
        .update({ status: 'abandoned', ended_at: new Date().toISOString(), end_note: 'Closed by office' })
        .eq('id', run.id)
      if (e) throw e
      setRuns((rs) => rs.map((r) => (r.id === run.id ? { ...r, status: 'abandoned', ended_at: new Date().toISOString() } : r)))
    } catch (e) {
      setError(e.message || 'Could not close the run.')
    }
  }

  const met = scoredFinal.filter((s) => s.status === 'met').length

  return (
    <Layout variant={variant}>
      <PageHeader
        eyebrow={isAdmin ? 'Admin · Site' : 'Client Portal · Patrols'}
        title="Mobile patrols"
        description="Replay each night's car patrol: the route driven, and how long the guard stayed at every stop."
        action={
          <div className="flex items-center gap-2">
            <input type="date" value={night} onChange={(e) => setNight(e.target.value)} className="sp-input w-auto" aria-label="Night of" />
            {isAdmin && (
              <Link to="/admin/patrol-routes" className="dk-btn-2">
                <Settings2 className="h-4 w-4" /> Routes
              </Link>
            )}
          </div>
        }
      />

      {error && <p className="mb-4 rounded-xl border border-accent-red/40 bg-accent-red/10 p-3 text-sm">{error}</p>}

      {loadingRuns ? (
        <p className="text-ink-2">Loading…</p>
      ) : runs.length === 0 ? (
        <div className="dk-card p-10 text-center text-ink-2">No mobile patrols the night of {night}.</div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[18rem_1fr]">
          <div className="space-y-2">
            {runs.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRunId(r.id)}
                className={`dk-card flex w-full items-start gap-3 p-3 text-left ${r.id === runId ? 'ring-2 ring-accent-orange' : ''}`}
              >
                <Car className="mt-0.5 h-4 w-4 shrink-0 text-accent-orange" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-ink">{r.profiles?.name || 'Guard'}</span>
                    {r.status === 'active' ? (
                      <span className="dk-pill-ok flex items-center gap-1">
                        <Radio className="h-3 w-3" /> LIVE
                      </span>
                    ) : r.status === 'abandoned' ? (
                      <span className="dk-pill-bad">CLOSED</span>
                    ) : null}
                  </span>
                  <span className="block truncate text-xs text-ink-2">
                    {r.patrol_routes?.name} · {r.sites?.name}
                  </span>
                  <span className="block font-mono text-xs text-ink-2">
                    {fmtTime(new Date(r.started_at).getTime())} – {r.ended_at ? fmtTime(new Date(r.ended_at).getTime()) : 'now'}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {run && (
            <div className="min-w-0 space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                <Tile label="Stops done" value={`${met}/${scoredFinal.length}`} />
                <Tile label="Distance" value={formatDistance(stats.distanceMetres)} />
                <Tile label="Duration" value={formatDuration(stats.durationSeconds)} />
                <Tile label="Parked" value={formatDuration(stats.idleSeconds)} />
                <Tile label="Top speed" value={`${stats.maxSpeedKmh} km/h`} />
                <Tile label="Longest GPS gap" value={formatDuration(stats.longestGapSeconds)} warn={stats.longestGapSeconds > 300} />
              </div>

              {(run.tracking_source === 'web' || stats.simulatedPings > 0 || run.end_note) && (
                <div className="space-y-2">
                  {run.tracking_source === 'web' && (
                    <Note>Recorded in a browser: GPS pauses if the screen locked, so gaps can be the phone, not the guard.</Note>
                  )}
                  {stats.simulatedPings > 0 && (
                    <Note warn>{stats.simulatedPings} GPS points were flagged by the phone as simulated.</Note>
                  )}
                  {run.end_note && <Note>Guard note: “{run.end_note}”</Note>}
                </div>
              )}

              {loadingRun ? (
                <div className="dk-card h-96 animate-pulse" />
              ) : (
                <PatrolMap
                  stops={route?.stops || []}
                  statusById={statusById}
                  track={visible}
                  head={head}
                  fitKey={`${run.id}:${route ? 1 : 0}`}
                  className="h-80 lg:h-[28rem]"
                />
              )}

              {/* Scrubber */}
              <div className="dk-card flex flex-wrap items-center gap-3 p-3">
                <button type="button" onClick={togglePlay} className="dk-cta px-3 py-2" aria-label={playing ? 'Pause' : 'Play'} disabled={!pings.length}>
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={startMs}
                  max={Math.max(endMs, startMs + 1)}
                  value={at}
                  onChange={(e) => {
                    setPlaying(false)
                    setCursor(Number(e.target.value))
                  }}
                  className="min-w-[10rem] flex-1 accent-[#96ee60]"
                  aria-label="Replay position"
                />
                <span className="font-mono text-xs text-ink-2">{fmtTime(at)}</span>
                <div className="dk-seg">
                  {SPEEDS.map((s) => (
                    <button key={s} type="button" onClick={() => setSpeed(s)} className="dk-seg-item px-3 py-1.5" aria-selected={speed === s}>
                      {s}×
                    </button>
                  ))}
                </div>
              </div>

              {/* Stop table */}
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-surface">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead className="bg-white/5 text-left text-ink-2">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">#</th>
                      <th className="px-3 py-2.5 font-medium">Stop</th>
                      <th className="px-3 py-2.5 font-medium">Arrived</th>
                      <th className="px-3 py-2.5 font-medium">Stayed</th>
                      <th className="px-3 py-2.5 font-medium">Needed</th>
                      <th className="px-3 py-2.5 font-medium">Visits</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {scoredFinal.map((s, i) => (
                      <tr
                        key={s.stop.id}
                        className="cursor-pointer hover:bg-white/5"
                        onClick={() => {
                          if (s.firstArrival) {
                            setPlaying(false)
                            setCursor(s.firstArrival)
                          }
                        }}
                      >
                        <td className="px-3 py-2.5 font-mono text-ink-2">{i + 1}</td>
                        <td className="px-3 py-2.5 font-medium text-ink">{s.stop.name}</td>
                        <td className="px-3 py-2.5 font-mono text-ink-2">{fmtTime(s.firstArrival)}</td>
                        <td className="px-3 py-2.5 font-mono">{formatDuration(s.bestDwell)}</td>
                        <td className="px-3 py-2.5 font-mono text-ink-2">{formatDuration(s.requiredDwell)}</td>
                        <td className="px-3 py-2.5 font-mono text-ink-2">{s.visitCount}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-[#111]" style={{ background: STOP_STATUS[s.status].color }}>
                            {s.status === 'inside' ? 'Parked' : STOP_STATUS[s.status].label}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-ink-2">
                <RouteIcon className="h-3.5 w-3.5" /> Click a stop to jump the replay to the guard's arrival.
                {run.vehicle_label ? ` Vehicle: ${run.vehicle_label}.` : ''}
              </p>

              {isAdmin && run.status === 'active' && !demo && (
                <button type="button" onClick={closeRun} className="dk-btn-2">
                  Close this run (guard forgot to end it)
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Layout>
  )
}

function Tile({ label, value, warn }) {
  return (
    <div className="dk-card p-3">
      <p className="dk-label truncate">{label}</p>
      <p className={`mt-1 font-mono text-base font-bold ${warn ? 'text-[#f5b84b]' : 'text-ink'}`}>{value}</p>
    </div>
  )
}

function Note({ children, warn }) {
  return (
    <p className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${warn ? 'border-[#f5b84b]/40 bg-[#f5b84b]/10' : 'border-white/10 bg-white/5'} text-ink-2`}>
      <AlertTriangle className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${warn ? 'text-[#f5b84b]' : ''}`} />
      <span>{children}</span>
    </p>
  )
}
