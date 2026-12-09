// Dev-only harness (/dev/routes): the Live Map's patrol-route panel and route
// layer, plus the guard's route card, against mock sites — no session needed.
//   /dev/routes            route list with today's progress
//   /dev/routes?edit=1     route builder open
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Layout from '../../components/Layout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import RoutePanel, { stopFromSite } from '../../components/map/RoutePanel.jsx'
import GuardRouteCard from '../../components/GuardRouteCard.jsx'
import { renderRoute } from '../../lib/map/routeLayer.js'
import { addBaseTiles } from '../../lib/map/tiles.js'
import { buildTracks, renderTracks } from '../../lib/map/trails.js'

const SITES = [
  { id: 's1', name: '800 Bay Street', latitude: 43.6605, longitude: -79.3857 },
  { id: 's2', name: 'Harbourfront Lofts', latitude: 43.6389, longitude: -79.3817 },
  { id: 's3', name: 'King West Plaza', latitude: 43.6445, longitude: -79.4006 },
  { id: 's4', name: 'Liberty Storage', latitude: 43.6372, longitude: -79.4211 },
  { id: 's5', name: 'Danforth Medical', latitude: 43.6796, longitude: -79.3456 },
]
const GUARDS = [{ id: 'g1', name: 'Marcus R.' }, { id: 'g2', name: 'Priya K.' }]
const ROUTES = [
  { id: 'r1', name: 'Night mobile — Downtown', guard_id: 'g1', stops: [SITES[0], SITES[2], SITES[3], SITES[1]].map(stopFromSite) },
  { id: 'r2', name: 'East loop', guard_id: 'g2', stops: [SITES[4], SITES[0]].map(stopFromSite) },
]
const VISITED = new Map([['g1', new Set(['s1', 's3'])]])
const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString()
const PINGS = [
  [43.6605, -79.3857, 46], [43.6560, -79.3900, 40], [43.6500, -79.3950, 34], [43.6445, -79.4006, 28],
  [43.6420, -79.4080, 16], [43.6395, -79.4150, 8], [43.6380, -79.4190, 2],
].map(([lat, lng, m], i) => ({ id: i, guard_id: 'g1', guard_lat: lat, guard_lng: lng, scanned_at: minsAgo(m), profiles: { name: 'Marcus R.' } }))

export default function RoutesPreview() {
  const [params] = useSearchParams()
  const [selected, setSelected] = useState('r1')
  const [draft, setDraft] = useState(params.get('edit') ? { id: null, name: 'Weekend parkades', guard_id: 'g2', stops: [SITES[3], SITES[0], SITES[1]].map(stopFromSite) } : null)
  const box = useRef(null)
  const routeLayer = useRef(null)

  useEffect(() => {
    const map = L.map(box.current).setView([43.652, -79.39], 13)
    addBaseTiles(map)
    for (const s of SITES) {
      L.circle([s.latitude, s.longitude], { radius: 120, color: '#96EE60', weight: 1.5, fillOpacity: 0.08 }).addTo(map)
    }
    renderTracks(L.layerGroup().addTo(map), buildTracks(PINGS))
    routeLayer.current = L.layerGroup().addTo(map)
    return () => map.remove()
  }, [])

  const shown = draft || ROUTES.find((r) => r.id === selected)
  useEffect(() => {
    renderRoute(routeLayer.current, shown?.stops || [], VISITED.get(shown?.guard_id) || new Set())
  }, [shown])

  return (
    <Layout variant="admin">
      <PageHeader title="Live Map" description="Dev harness: patrol routes, live GPS trail, guard route card." />
      <div className="grid gap-5 xl:grid-cols-12">
        <div ref={box} className="h-[70dvh] w-full overflow-hidden rounded-2xl border border-white/10 xl:col-span-8" />
        <div className="space-y-4 xl:col-span-4">
          <RoutePanel sites={SITES} guards={GUARDS} routes={ROUTES} visited={VISITED} draft={draft} setDraft={setDraft} selectedId={selected} onSelect={setSelected} onChanged={() => {}} />
          <GuardRouteCard guardId="g1" route={ROUTES[0]} tracking />
        </div>
      </div>
    </Layout>
  )
}
