// /admin/patrol-routes — build mobile (car) patrol routes: a list of stops,
// each a circle on the map with a minimum dwell. Guards drive these from
// /guard/patrol; clients and the office replay runs at /admin/patrols.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, Trash2, ArrowUp, ArrowDown, Car, MapPin, History, Save } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PatrolMap from '../components/patrol/PatrolMap.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { fetchSitesForAdmin } from '../lib/scans.js'
import { searchPlaces, parseCoordinatePaste } from '../lib/gps.js'
import {
  fetchRoutes,
  createRoute,
  updateRoute,
  deleteRoute,
  saveStop,
  deleteStop,
  reorderStops,
} from '../lib/patrol/api.js'
import { formatDuration } from '../lib/patrol/visits.js'

const emptyStop = { name: '', address: '', latitude: '', longitude: '', radius_m: '40', dwell_min: '2' }

export default function AdminPatrolRoutes({ demo = null }) {
  const { user, profile } = useAuth()
  const [sites, setSites] = useState(demo?.sites || [])
  const [routes, setRoutes] = useState(demo?.routes || [])
  const [selectedId, setSelectedId] = useState(demo?.routes?.[0]?.id || '')
  const [loading, setLoading] = useState(!demo)
  const [error, setError] = useState('')
  const [newRoute, setNewRoute] = useState({ siteId: '', name: '' })
  const [stopForm, setStopForm] = useState(emptyStop)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState([])
  const [busy, setBusy] = useState(false)

  const selected = routes.find((r) => r.id === selectedId) || null

  const reload = useCallback(async () => {
    if (demo) return
    const siteList = await fetchSitesForAdmin(user.id, profile?.role)
    setSites(siteList)
    const list = await fetchRoutes({ siteIds: siteList.map((s) => s.id) })
    setRoutes(list)
    setSelectedId((id) => id || list[0]?.id || '')
  }, [demo, user, profile])

  useEffect(() => {
    if (demo || !user) return
    reload()
      .catch((e) => setError(e.message || 'Could not load routes.'))
      .finally(() => setLoading(false))
  }, [reload, demo, user])

  const run = async (fn) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      await reload()
    } catch (e) {
      setError(e.message || 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const handleCreateRoute = (e) => {
    e.preventDefault()
    if (!newRoute.siteId || !newRoute.name.trim()) return
    run(async () => {
      const r = await createRoute({ siteId: newRoute.siteId, name: newRoute.name, createdBy: user.id })
      setSelectedId(r.id)
      setNewRoute({ siteId: newRoute.siteId, name: '' })
    })
  }

  const lookup = async () => {
    const coords = parseCoordinatePaste(query)
    if (coords) {
      setStopForm((f) => ({ ...f, latitude: coords.lat.toFixed(6), longitude: coords.lng.toFixed(6) }))
      return
    }
    try {
      setHits(await searchPlaces(query))
    } catch (e) {
      setError(e.message)
    }
  }

  const pickHit = (h) => {
    setStopForm((f) => ({
      ...f,
      name: f.name || h.name,
      address: h.label,
      latitude: h.latitude.toFixed(6),
      longitude: h.longitude.toFixed(6),
    }))
    setHits([])
    setQuery('')
  }

  const handleAddStop = (e) => {
    e.preventDefault()
    if (!selected || !stopForm.name.trim() || stopForm.latitude === '' || stopForm.longitude === '') return
    run(async () => {
      await saveStop({
        route_id: selected.id,
        name: stopForm.name,
        address: stopForm.address,
        latitude: stopForm.latitude,
        longitude: stopForm.longitude,
        radius_m: stopForm.radius_m,
        min_dwell_seconds: Math.round(parseFloat(stopForm.dwell_min || '0') * 60),
        sort_order: selected.stops.length,
      })
      setStopForm(emptyStop)
    })
  }

  const move = (idx, dir) => {
    const stops = [...selected.stops]
    const j = idx + dir
    if (j < 0 || j >= stops.length) return
    ;[stops[idx], stops[j]] = [stops[j], stops[idx]]
    run(() => reorderStops(stops))
  }

  const draftPin = useMemo(
    () =>
      stopForm.latitude !== '' && stopForm.longitude !== ''
        ? { latitude: Number(stopForm.latitude), longitude: Number(stopForm.longitude) }
        : null,
    [stopForm.latitude, stopForm.longitude],
  )

  return (
    <Layout variant="admin">
      <PageHeader
        title="Patrol routes"
        description="Car patrol routes with timed stops. Guards drive them from the app; you and the client replay every run."
        action={
          <Link to="/admin/patrols" className="dk-btn-2">
            <History className="h-4 w-4" /> Patrol runs
          </Link>
        }
      />

      {error && <p className="mb-4 rounded-xl border border-accent-red/40 bg-accent-red/10 p-3 text-sm">{error}</p>}

      {loading ? (
        <p className="text-ink-2">Loading…</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
          {/* Route list */}
          <div className="space-y-4">
            <form onSubmit={handleCreateRoute} className="dk-card space-y-3 p-4">
              <p className="dk-label">New route</p>
              <select
                value={newRoute.siteId}
                onChange={(e) => setNewRoute({ ...newRoute, siteId: e.target.value })}
                className="sp-input"
              >
                <option value="">Site / client…</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                value={newRoute.name}
                onChange={(e) => setNewRoute({ ...newRoute, name: e.target.value })}
                placeholder="e.g. Forest Hill night loop"
                maxLength={120}
                className="sp-input"
              />
              <button type="submit" disabled={busy || !newRoute.siteId || !newRoute.name.trim()} className="dk-cta w-full disabled:opacity-50">
                <Plus className="h-4 w-4" /> Create route
              </button>
            </form>

            <div className="space-y-2">
              {routes.length === 0 && <p className="text-sm text-ink-2">No routes yet.</p>}
              {routes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`dk-card flex w-full items-center gap-3 p-3 text-left ${
                    r.id === selectedId ? 'ring-2 ring-accent-orange' : ''
                  } ${r.active ? '' : 'opacity-60'}`}
                >
                  <Car className="h-4 w-4 shrink-0 text-accent-orange" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{r.name}</span>
                    <span className="block text-xs text-ink-2">
                      {r.siteName} · {r.stops.length} stops{r.active ? '' : ' · retired'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Editor */}
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="dk-label">{selected.siteName}</p>
                  <h2 className="font-display text-2xl font-bold text-ink">{selected.name}</h2>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="dk-btn-2"
                    disabled={busy}
                    onClick={() => run(() => updateRoute(selected.id, { active: !selected.active }))}
                  >
                    {selected.active ? 'Retire' : 'Reactivate'}
                  </button>
                  <button
                    type="button"
                    className="dk-btn-2"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const { retired } = await deleteRoute(selected.id)
                        if (!retired) setSelectedId('')
                      })
                    }
                    title="Routes with past runs are retired instead of deleted"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>

              <PatrolMap
                stops={draftPin ? [...selected.stops, { id: '__draft', name: 'New stop', ...draftPin, radius_m: Number(stopForm.radius_m) || 40 }] : selected.stops}
                statusById={draftPin ? { __draft: 'inside' } : {}}
                onMapClick={(lat, lng) =>
                  setStopForm((f) => ({ ...f, latitude: lat.toFixed(6), longitude: lng.toFixed(6) }))
                }
                fitKey={`${selected.id}:${selected.stops.length}`}
                className="h-80 lg:h-[26rem]"
              />
              <p className="-mt-2 text-xs text-ink-2">Click the map to drop a stop, or search an address below.</p>

              <form onSubmit={handleAddStop} className="dk-card space-y-3 p-4">
                <p className="dk-label">Add stop</p>
                <div className="relative flex gap-2">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        lookup()
                      }
                    }}
                    placeholder="Address or lat, lng"
                    className="sp-input"
                  />
                  <button type="button" onClick={lookup} className="dk-btn-2 shrink-0">
                    <Search className="h-4 w-4" />
                  </button>
                  {hits.length > 0 && (
                    <ul className="absolute left-0 right-0 top-full z-[500] mt-1 overflow-hidden rounded-xl border border-white/10 bg-surface">
                      {hits.map((h) => (
                        <li key={h.id}>
                          <button type="button" onClick={() => pickHit(h)} className="block w-full px-3 py-2 text-left text-sm hover:bg-white/5">
                            {h.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem]">
                  <div>
                    <label className="sp-label">Stop name</label>
                    <input
                      value={stopForm.name}
                      onChange={(e) => setStopForm({ ...stopForm, name: e.target.value })}
                      placeholder="14 Elm Ave"
                      maxLength={160}
                      className="sp-input"
                    />
                  </div>
                  <div>
                    <label className="sp-label">Radius (m)</label>
                    <input
                      value={stopForm.radius_m}
                      onChange={(e) => setStopForm({ ...stopForm, radius_m: e.target.value })}
                      inputMode="numeric"
                      className="sp-input"
                    />
                  </div>
                  <div>
                    <label className="sp-label">Stay (min)</label>
                    <input
                      value={stopForm.dwell_min}
                      onChange={(e) => setStopForm({ ...stopForm, dwell_min: e.target.value })}
                      inputMode="decimal"
                      className="sp-input"
                    />
                  </div>
                </div>
                <p className="font-mono text-xs text-ink-2">
                  {draftPin ? `${stopForm.latitude}, ${stopForm.longitude}` : 'No location yet'}
                </p>
                <button
                  type="submit"
                  disabled={busy || !stopForm.name.trim() || !draftPin}
                  className="dk-cta disabled:opacity-50"
                >
                  <Save className="h-4 w-4" /> Add stop
                </button>
              </form>

              <ol className="space-y-2">
                {selected.stops.map((s, i) => (
                  <StopRow
                    key={s.id}
                    stop={s}
                    index={i}
                    last={i === selected.stops.length - 1}
                    busy={busy}
                    onMove={(d) => move(i, d)}
                    onSave={(patch) => run(() => saveStop({ ...s, ...patch }))}
                    onDelete={() => run(() => deleteStop(s.id))}
                  />
                ))}
              </ol>
            </div>
          ) : (
            <div className="dk-card flex flex-col items-center justify-center gap-2 p-10 text-center text-ink-2">
              <MapPin className="h-6 w-6" />
              Create a route to start adding stops.
            </div>
          )}
        </div>
      )}
    </Layout>
  )
}

function StopRow({ stop, index, last, busy, onMove, onSave, onDelete }) {
  const [radius, setRadius] = useState(String(stop.radius_m))
  const [dwell, setDwell] = useState(String(stop.min_dwell_seconds / 60))
  const dirty = radius !== String(stop.radius_m) || dwell !== String(stop.min_dwell_seconds / 60)
  return (
    <li className="dk-card flex flex-wrap items-center gap-3 p-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 font-mono text-xs font-bold text-ink">
        {index + 1}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{stop.name}</span>
        <span className="block truncate text-xs text-ink-2">
          {stop.address || `${stop.latitude.toFixed(5)}, ${stop.longitude.toFixed(5)}`} · stay{' '}
          {formatDuration(stop.min_dwell_seconds)}
        </span>
      </span>
      <label className="flex items-center gap-1 text-xs text-ink-2">
        m
        <input value={radius} onChange={(e) => setRadius(e.target.value)} className="sp-input w-16 py-1 text-xs" inputMode="numeric" />
      </label>
      <label className="flex items-center gap-1 text-xs text-ink-2">
        min
        <input value={dwell} onChange={(e) => setDwell(e.target.value)} className="sp-input w-16 py-1 text-xs" inputMode="decimal" />
      </label>
      {dirty && (
        <button
          type="button"
          disabled={busy}
          className="dk-btn-2 py-1 text-xs"
          onClick={() => onSave({ radius_m: radius, min_dwell_seconds: Math.round(parseFloat(dwell || '0') * 60) })}
        >
          Save
        </button>
      )}
      <div className="flex gap-1">
        <button type="button" aria-label="Move up" disabled={busy || index === 0} onClick={() => onMove(-1)} className="dk-btn-2 px-2 py-1 disabled:opacity-30">
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button type="button" aria-label="Move down" disabled={busy || last} onClick={() => onMove(1)} className="dk-btn-2 px-2 py-1 disabled:opacity-30">
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
        <button type="button" aria-label="Remove stop" disabled={busy} onClick={onDelete} className="dk-btn-2 px-2 py-1">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  )
}
