import { haversineDistance } from '../gps.js'

// shortcut: straight-line distance × road factor at an urban average speed, no
// traffic or road routing — upgrade to a routing API if dispatch needs real ETAs.
const ROAD_FACTOR = 1.3
const AVG_KMH = 35

const legMetres = (a, b) => haversineDistance(a.lat, a.lng, b.lat, b.lng)

function pathMetres(stops) {
  let m = 0
  for (let i = 1; i < stops.length; i += 1) m += legMetres(stops[i - 1], stops[i])
  return m
}

/** { metres, roadKm, driveMinutes } for stops visited in the given order. */
export function routeStats(stops) {
  const metres = pathMetres(stops)
  const roadKm = (metres * ROAD_FACTOR) / 1000
  return { metres, roadKm, driveMinutes: Math.round((roadKm / AVG_KMH) * 60) }
}

/**
 * Shortest visiting order that keeps the first stop as the start (open path,
 * no return leg): nearest-neighbour, then 2-opt until no swap helps.
 */
export function optimizeStops(stops) {
  if (stops.length < 3) return [...stops]
  const rest = stops.slice(1)
  const order = [stops[0]]
  while (rest.length) {
    const last = order[order.length - 1]
    let best = 0
    for (let i = 1; i < rest.length; i += 1) {
      if (legMetres(last, rest[i]) < legMetres(last, rest[best])) best = i
    }
    order.push(rest.splice(best, 1)[0])
  }
  let improved = true
  while (improved) {
    improved = false
    for (let i = 1; i < order.length - 1; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)]
        if (pathMetres(candidate) + 1e-6 < pathMetres(order)) {
          order.splice(0, order.length, ...candidate)
          improved = true
        }
      }
    }
  }
  return order
}
