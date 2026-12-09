// Patrol routes card on the Live Map: list routes with today's progress, and
// build/edit one. The draft lives in AdminLiveMap so a click on a site's map
// label can add a stop.
import { useState } from 'react'
import { ArrowDown, ArrowUp, Pencil, Plus, Route, Sparkles, Trash2, X } from 'lucide-react'
import { optimizeStops, routeStats } from '../../lib/map/routeMath.js'
import { deleteRoute, saveRoute } from '../../lib/patrolRoutes.js'

export const emptyDraft = { id: null, name: '', guard_id: '', stops: [] }

export function stopFromSite(site) {
  return { site_id: site.id, name: site.name, lat: site.latitude, lng: site.longitude }
}

function statsLine(stops) {
  const { roadKm, driveMinutes } = routeStats(stops)
  return `${stops.length} stop${stops.length === 1 ? '' : 's'} · ≈ ${roadKm.toFixed(1)} km · ≈ ${driveMinutes} min driving`
}

export default function RoutePanel({ sites, guards, routes, visited, draft, setDraft, selectedId, onSelect, onChanged, unavailable }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const guardName = (id) => guards.find((g) => g.id === id)?.name

  const move = (i, delta) => {
    const stops = [...draft.stops]
    const [s] = stops.splice(i, 1)
    stops.splice(i + delta, 0, s)
    setDraft({ ...draft, stops })
  }

  const save = async () => {
    setError('')
    if (!draft.name.trim()) return setError('Give the route a name.')
    if (draft.stops.length < 2) return setError('Add at least two stops.')
    setSaving(true)
    try {
      await saveRoute(draft)
      setDraft(null)
      onChanged()
    } catch (err) {
      setError(err.message || 'Could not save the route.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (route) => {
    if (!window.confirm(`Delete “${route.name}”? Its live GPS history is deleted with it.`)) return
    try {
      await deleteRoute(route.id)
      onChanged()
    } catch (err) {
      setError(err.message || 'Could not delete the route.')
    }
  }

  const unused = sites.filter((s) => !draft?.stops.some((st) => st.site_id === s.id))

  return (
    <div className="dk-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Route className="h-4 w-4 text-accent-orange" /> Patrol routes
        </h2>
        {!draft && !unavailable && (
          <button type="button" onClick={() => { setError(''); setDraft({ ...emptyDraft }) }} className="dk-btn-2 min-h-[36px] px-3 text-xs">
            <Plus className="h-3.5 w-3.5" /> New route
          </button>
        )}
      </div>

      {unavailable && (
        <p className="mt-2 text-sm text-ink-2">
          Routes need a one-time database update (migration 053). Run it in the Supabase SQL editor.
        </p>
      )}

      {draft && (
        <div className="mt-3 space-y-3">
          <div>
            <label className="sp-label" htmlFor="route-name">Route name</label>
            <input id="route-name" className="sp-input" value={draft.name} placeholder="Night mobile — Downtown" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div>
            <label className="sp-label" htmlFor="route-guard">Mobile guard</label>
            <select id="route-guard" className="sp-input" value={draft.guard_id || ''} onChange={(e) => setDraft({ ...draft, guard_id: e.target.value })}>
              <option value="">No guard yet</option>
              {guards.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="sp-label" htmlFor="route-add">Add a stop</label>
            <select
              id="route-add"
              className="sp-input"
              value=""
              onChange={(e) => {
                const site = sites.find((s) => s.id === e.target.value)
                if (site) setDraft({ ...draft, stops: [...draft.stops, stopFromSite(site)] })
              }}
            >
              <option value="">{unused.length ? 'Pick a site…' : 'Every site is on this route'}</option>
              {unused.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-ink-2">Or click a site’s name on the map. Only sites with a GPS location are listed.</p>
          </div>

          {draft.stops.length > 0 && (
            <ol className="space-y-1.5">
              {draft.stops.map((s, i) => (
                <li key={s.site_id} className="flex items-center gap-2 rounded-xl bg-ink/5 px-2.5 py-2">
                  <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent-orange text-[11px] font-bold text-accent-orange">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{s.name}</span>
                  <button type="button" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded-lg p-1.5 text-ink-2 hover:bg-ink/10 disabled:opacity-30">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" aria-label={`Move ${s.name} down`} disabled={i === draft.stops.length - 1} onClick={() => move(i, 1)} className="rounded-lg p-1.5 text-ink-2 hover:bg-ink/10 disabled:opacity-30">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" aria-label={`Remove ${s.name}`} onClick={() => setDraft({ ...draft, stops: draft.stops.filter((_, j) => j !== i) })} className="rounded-lg p-1.5 text-ink-2 hover:bg-ink/10">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ol>
          )}

          {draft.stops.length > 1 && <p className="num text-xs text-ink-2">{statsLine(draft.stops)}</p>}
          {error && <p className="text-sm font-medium text-red-400">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={saving} className="dk-cta">
              {saving ? 'Saving…' : draft.id ? 'Save route' : 'Create route'}
            </button>
            <button
              type="button"
              disabled={draft.stops.length < 3}
              onClick={() => setDraft({ ...draft, stops: optimizeStops(draft.stops) })}
              className="dk-btn-2"
              title="Keeps stop 1 as the start and finds the shortest order for the rest"
            >
              <Sparkles className="h-4 w-4" /> Best order
            </button>
            <button type="button" onClick={() => setDraft(null)} className="dk-btn-2">Cancel</button>
          </div>
        </div>
      )}

      {!draft && !unavailable && (
        <div className="mt-3 space-y-2">
          {routes.length === 0 && (
            <p className="text-sm text-ink-2">
              No routes yet. Build one for a mobile guard: pick the sites in order. Kronus draws the
              route and ticks off each stop when the guard taps in there.
            </p>
          )}
          {routes.map((r) => {
            const done = r.stops.filter((s) => visited.get(r.guard_id)?.has(s.site_id)).length
            const active = selectedId === r.id
            return (
              <div key={r.id} className={`flex items-center gap-2 rounded-xl px-3 py-2.5 transition ${active ? 'bg-accent-orange/10 ring-1 ring-accent-orange/40' : 'bg-ink/5 hover:bg-ink/10'}`}>
                <button type="button" onClick={() => onSelect(active ? null : r.id)} aria-pressed={active} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold text-ink">{r.name}</span>
                  <span className="block truncate text-xs text-ink-2">
                    {guardName(r.guard_id) || 'No guard'} · <span className="num">{done}/{r.stops.length}</span> visited today
                  </span>
                  <span className="num block truncate text-[11px] text-ink-2">{statsLine(r.stops)}</span>
                </button>
                <button type="button" aria-label={`Edit ${r.name}`} onClick={() => { setError(''); onSelect(r.id); setDraft({ id: r.id, name: r.name, guard_id: r.guard_id || '', stops: r.stops }) }} className="rounded-lg p-2 text-ink-2 hover:bg-ink/10">
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Delete ${r.name}`} onClick={() => remove(r)} className="rounded-lg p-2 text-ink-2 hover:bg-ink/10">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )
          })}
          {error && <p className="text-sm font-medium text-red-400">{error}</p>}
          <p className="pt-1 text-xs text-ink-2">
            A guard on a route shares live GPS every 2 minutes while clocked in with the app open.
            Stops tick off from NFC taps at that site, not from GPS.
          </p>
        </div>
      )}
    </div>
  )
}
