// Self-check for src/lib/map/routeMath.js — run: node scripts/check-route-math.mjs
import assert from 'node:assert/strict'
import { optimizeStops, routeStats } from '../src/lib/map/routeMath.js'

// Four sites on a line west→east, given in a zig-zag order.
const A = { site_id: 'a', lat: 43.65, lng: -79.40 }
const B = { site_id: 'b', lat: 43.65, lng: -79.38 }
const C = { site_id: 'c', lat: 43.65, lng: -79.36 }
const D = { site_id: 'd', lat: 43.65, lng: -79.34 }

const best = optimizeStops([A, D, B, C])
assert.deepEqual(best.map((s) => s.site_id), ['a', 'b', 'c', 'd'], 'keeps start, visits in line order')
assert.ok(routeStats(best).metres < routeStats([A, D, B, C]).metres, 'optimized is shorter')
assert.deepEqual(optimizeStops([A, B]).map((s) => s.site_id), ['a', 'b'], 'two stops untouched')
assert.equal(routeStats([A]).metres, 0, 'single stop has no distance')

const { roadKm, driveMinutes } = routeStats([A, D])
assert.ok(roadKm > 6 && roadKm < 7.5, `A→D ≈ 4.8 km straight × 1.3 (got ${roadKm})`)
assert.ok(driveMinutes >= 10 && driveMinutes <= 13, `≈ 11 min at 35 km/h (got ${driveMinutes})`)

console.log('route math ok')
