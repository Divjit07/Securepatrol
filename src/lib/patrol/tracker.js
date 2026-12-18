// Continuous GPS for a mobile patrol run.
//
// Native (Capacitor iOS/Android): @capacitor-community/background-geolocation
// keeps delivering fixes with the phone locked in a cupholder — iOS needs the
// "location" background mode + Always permission (Info.plist), Android shows a
// persistent notification.
//
// Web: navigator.geolocation.watchPosition. Browsers stop it when the screen
// locks, so the page asks for a Wake Lock and tells the guard to keep the
// screen on. That limitation is the reason the native path exists.
//
// Every kept fix is written to localStorage FIRST, then uploaded in batches,
// so a dead zone on a back street costs nothing — the buffer drains when the
// signal returns, and the server's unique (run_id, recorded_at) key absorbs
// retries.
import { registerPlugin } from '@capacitor/core'
import { haversineDistance } from '../gps.js'
import { isNativeShell } from '../native.js'
import { uploadPings } from './api.js'

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation')

/** Keep a fix if the car moved this far since the last kept one… */
const MIN_MOVE_METRES = 20
/** …or this much time passed (so a parked car still proves it's parked). */
const MIN_INTERVAL_MS = 20_000
const FLUSH_INTERVAL_MS = 15_000
const FLUSH_BATCH = 25

const trackKey = (runId) => `kronus_patrol_track_${runId}`
const queueKey = (runId) => `kronus_patrol_queue_${runId}`

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
  } catch {
    return []
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full / private mode — upload still runs from memory */
  }
}

export function trackingSource() {
  return isNativeShell() ? 'native' : 'web'
}

/**
 * Start tracking a run. Returns a controller:
 *   { stop(), flush(), getTrack(), getQueued() }
 * onUpdate({ track, queued, lastFix, error, uploading }) fires on every change.
 */
export function startTracker({ runId, guardId, onUpdate = () => {} }) {
  let track = load(trackKey(runId))
  let queue = load(queueKey(runId))
  let lastKept = track[track.length - 1] || null
  let lastFix = null
  let error = null
  let uploading = false
  let stopped = false
  let watcherId = null
  let webWatchId = null
  let wakeLock = null

  const emit = () => onUpdate({ track, queued: queue.length, lastFix, error, uploading })

  const accept = (fix) => {
    if (stopped) return
    lastFix = fix
    error = null
    const movedEnough =
      !lastKept ||
      haversineDistance(lastKept.latitude, lastKept.longitude, fix.latitude, fix.longitude) >= MIN_MOVE_METRES
    const waitedEnough = !lastKept || fix.recorded_at - lastKept.recorded_at >= MIN_INTERVAL_MS
    if (movedEnough || waitedEnough) {
      lastKept = fix
      track = [...track, fix]
      queue = [...queue, fix]
      save(trackKey(runId), track)
      save(queueKey(runId), queue)
      if (queue.length >= FLUSH_BATCH) flush()
    }
    emit()
  }

  const fail = (message) => {
    error = message
    emit()
  }

  async function flush() {
    if (uploading || !queue.length) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    uploading = true
    emit()
    const batch = queue.slice(0, 200)
    try {
      await uploadPings(runId, guardId, batch)
      const sent = new Set(batch.map((p) => p.recorded_at))
      queue = queue.filter((p) => !sent.has(p.recorded_at))
      save(queueKey(runId), queue)
    } catch {
      /* keep the batch; next tick retries */
    } finally {
      uploading = false
      emit()
    }
  }

  const flushTimer = setInterval(flush, FLUSH_INTERVAL_MS)
  const onOnline = () => flush()
  if (typeof window !== 'undefined') window.addEventListener('online', onOnline)

  if (isNativeShell()) {
    BackgroundGeolocation.addWatcher(
      {
        backgroundMessage: 'Kronus is recording your patrol route.',
        backgroundTitle: 'Patrol in progress',
        requestPermissions: true,
        stale: false,
        distanceFilter: 0,
      },
      (loc, err) => {
        if (err) {
          if (err.code === 'NOT_AUTHORIZED') {
            fail('Location permission is off. Open Settings → Kronus → Location → Always.')
          } else {
            fail(err.message || 'GPS error')
          }
          return
        }
        if (!loc) return
        accept({
          recorded_at: loc.time || Date.now(),
          latitude: loc.latitude,
          longitude: loc.longitude,
          accuracy: loc.accuracy ?? null,
          speed: loc.speed ?? null,
          heading: loc.bearing ?? null,
          simulated: !!loc.simulated,
        })
      },
    )
      .then((id) => {
        if (stopped) BackgroundGeolocation.removeWatcher({ id })
        else watcherId = id
      })
      .catch((e) => fail(e?.message || 'Could not start background GPS'))
  } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
    webWatchId = navigator.geolocation.watchPosition(
      (pos) =>
        accept({
          recorded_at: pos.timestamp || Date.now(),
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
          speed: pos.coords.speed ?? null,
          heading: pos.coords.heading ?? null,
          simulated: false,
        }),
      (err) =>
        fail(err.code === 1 ? 'Location access is blocked for this site.' : err.message || 'GPS error'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    )
    // Browsers drop GPS when the screen sleeps — hold it awake while patrolling.
    navigator.wakeLock
      ?.request('screen')
      .then((lock) => {
        if (stopped) lock.release()
        else wakeLock = lock
      })
      .catch(() => {})
  } else {
    fail('This device has no GPS.')
  }

  emit()

  return {
    flush,
    getTrack: () => track,
    getQueued: () => queue.length,
    async stop({ clear = false } = {}) {
      stopped = true
      clearInterval(flushTimer)
      if (typeof window !== 'undefined') window.removeEventListener('online', onOnline)
      if (watcherId) await BackgroundGeolocation.removeWatcher({ id: watcherId }).catch(() => {})
      if (webWatchId != null) navigator.geolocation.clearWatch(webWatchId)
      wakeLock?.release?.().catch?.(() => {})
      // Last chance to drain before the run is closed.
      await flush()
      if (clear && !queue.length) {
        try {
          localStorage.removeItem(trackKey(runId))
          localStorage.removeItem(queueKey(runId))
        } catch {
          /* ignore */
        }
      }
      return queue.length
    },
  }
}

/** Pings recorded on this device but not yet uploaded (any run). */
export function pendingPatrolUploads() {
  const out = []
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (k?.startsWith('kronus_patrol_queue_')) {
        const n = load(k).length
        if (n) out.push({ runId: k.slice('kronus_patrol_queue_'.length), count: n })
      }
    }
  } catch {
    /* ignore */
  }
  return out
}

/** Drain leftover queues from earlier runs (e.g. ended while offline). */
export async function drainPendingPatrolUploads(guardId, { exceptRunId = null } = {}) {
  for (const { runId } of pendingPatrolUploads()) {
    if (runId === exceptRunId) continue
    const queue = load(queueKey(runId))
    try {
      await uploadPings(runId, guardId, queue)
      save(queueKey(runId), [])
      localStorage.removeItem(trackKey(runId))
      localStorage.removeItem(queueKey(runId))
    } catch {
      /* try again next time */
    }
  }
}
