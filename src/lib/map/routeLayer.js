import L from 'leaflet'

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/**
 * Draw a planned route: a dashed line in visit order and a numbered pin per
 * stop. Visited stops (a pass scan there today by the route's guard) go lime.
 */
export function renderRoute(group, stops, visited = new Set()) {
  group.clearLayers()
  const points = stops.filter((s) => s.lat != null && s.lng != null)
  if (points.length > 1) {
    L.polyline(
      points.map((s) => [s.lat, s.lng]),
      { color: '#22D3EE', weight: 3, opacity: 0.85, dashArray: '8 8', interactive: false },
    ).addTo(group)
  }
  points.forEach((s, i) => {
    const done = visited.has(s.site_id)
    L.marker([s.lat, s.lng], {
      zIndexOffset: 500,
      icon: L.divIcon({
        className: '',
        html: `<div style="transform:translate(-50%,-50%);width:26px;height:26px;border-radius:999px;background:${done ? '#96EE60' : '#0b1416'};color:${done ? '#0a0e09' : '#22D3EE'};border:2px solid ${done ? '#96EE60' : '#22D3EE'};display:flex;align-items:center;justify-content:center;font:700 12px system-ui">${i + 1}</div>`,
        iconSize: [0, 0],
      }),
    })
      .bindTooltip(`${i + 1}. ${escapeHtml(s.name)}${done ? ' · visited today' : ''}`, { direction: 'top', offset: [0, -14] })
      .addTo(group)
  })
  return points
}
