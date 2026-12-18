// Leaflet map for mobile patrols: the route's stops (ringed by radius, coloured
// by verdict), the driven track, and a head marker (the car now, or the replay
// cursor). Shared by the guard's live screen, the route editor and replay.
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { STOP_STATUS } from '../../lib/patrol/visits.js'

const TILE_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'

const TRACK_COLOR = '#d9f0ff'
const PENDING_COLOR = '#9aa3b2'

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

/**
 * props:
 *   stops        [{ id, name, latitude, longitude, radius_m }]
 *   statusById   { [stopId]: 'met'|'inside'|'short'|'missed' } (optional)
 *   track        [{ latitude, longitude }] time-ordered
 *   head         { latitude, longitude, heading? } | null
 *   follow       pan to head on change
 *   onMapClick   (lat, lng) => void   (route editor)
 *   onStopClick  (stopId) => void
 *   fitKey       change to re-fit bounds
 *   className    sizing
 */
export default function PatrolMap({
  stops = [],
  statusById = {},
  track = [],
  head = null,
  follow = false,
  onMapClick,
  onStopClick,
  fitKey,
  className = 'h-80',
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const stopsLayer = useRef(null)
  const trackLayer = useRef(null)
  const headLayer = useRef(null)
  const clickRef = useRef(onMapClick)
  const stopClickRef = useRef(onStopClick)
  clickRef.current = onMapClick
  stopClickRef.current = onStopClick

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true })
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map)
    map.setView([43.65, -79.38], 12)
    map.on('click', (e) => clickRef.current?.(e.latlng.lat, e.latlng.lng))
    trackLayer.current = L.layerGroup().addTo(map)
    stopsLayer.current = L.layerGroup().addTo(map)
    headLayer.current = L.layerGroup().addTo(map)
    mapRef.current = map
    // Containers that mount inside a flex/grid settle a frame late.
    const t = setTimeout(() => map.invalidateSize(), 50)
    return () => {
      clearTimeout(t)
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Stops
  useEffect(() => {
    const layer = stopsLayer.current
    if (!layer) return
    layer.clearLayers()
    stops.forEach((s, i) => {
      const status = statusById[s.id]
      const color = status ? STOP_STATUS[status]?.color : PENDING_COLOR
      L.circle([s.latitude, s.longitude], {
        radius: s.radius_m || 40,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: status === 'inside' ? 0.3 : 0.12,
        dashArray: status ? null : '4 4',
      }).addTo(layer)
      const marker = L.marker([s.latitude, s.longitude], {
        icon: L.divIcon({
          className: '',
          html: `<div style="width:24px;height:24px;border-radius:999px;background:${color};color:#111;font:700 12px/24px ui-monospace,monospace;text-align:center;border:2px solid #1a1a1e">${i + 1}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
        title: s.name,
      })
        .bindTooltip(esc(s.name), { direction: 'top', offset: [0, -12] })
        .addTo(layer)
      marker.on('click', () => stopClickRef.current?.(s.id))
    })
  }, [stops, statusById])

  // Track — split into hops so long silences don't draw a straight lie.
  useEffect(() => {
    const layer = trackLayer.current
    if (!layer) return
    layer.clearLayers()
    if (track.length < 2) return
    const segments = []
    let seg = [track[0]]
    for (let i = 1; i < track.length; i += 1) {
      const a = track[i - 1]
      const b = track[i]
      const gap = (new Date(b.recorded_at) - new Date(a.recorded_at)) / 1000
      if (Number.isFinite(gap) && gap > 300) {
        segments.push(seg)
        seg = []
      }
      seg.push(b)
    }
    segments.push(seg)
    segments.forEach((s) => {
      if (s.length < 2) return
      L.polyline(
        s.map((p) => [p.latitude, p.longitude]),
        { color: TRACK_COLOR, weight: 3.5, opacity: 0.85, lineJoin: 'round' },
      ).addTo(layer)
    })
  }, [track])

  // Head
  useEffect(() => {
    const layer = headLayer.current
    const map = mapRef.current
    if (!layer || !map) return
    layer.clearLayers()
    if (!head) return
    const rot = head.heading != null && head.heading >= 0 ? head.heading : null
    L.marker([head.latitude, head.longitude], {
      zIndexOffset: 1000,
      icon: L.divIcon({
        className: '',
        html: `<div style="width:22px;height:22px;border-radius:999px;background:#96ee60;border:3px solid #1a1a1e;box-shadow:0 0 0 6px rgba(150,238,96,.25);position:relative">${
          rot != null
            ? `<div style="position:absolute;left:50%;top:-11px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:9px solid #96ee60;transform-origin:50% 22px;transform:translateX(-50%) rotate(${rot}deg)"></div>`
            : ''
        }</div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
    }).addTo(layer)
    if (follow) map.panTo([head.latitude, head.longitude], { animate: true })
  }, [head, follow])

  // Fit
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const pts = [
      ...stops.map((s) => [s.latitude, s.longitude]),
      ...track.map((p) => [p.latitude, p.longitude]),
    ]
    if (!pts.length && head) pts.push([head.latitude, head.longitude])
    if (pts.length === 1) map.setView(pts[0], 16)
    else if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 17 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  return <div ref={containerRef} className={`w-full overflow-hidden rounded-xl border border-white/10 ${className}`} />
}
