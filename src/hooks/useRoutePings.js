import { useEffect, useRef, useState } from 'react'
import { fetchMyRoutes, sendPing } from '../lib/patrolRoutes.js'
import { getOptionalPosition } from '../lib/gps.js'

const PING_EVERY_MS = 2 * 60 * 1000

/**
 * The guard's patrol route and, only while clocked in on a route with the app
 * open and visible, a GPS ping every 2 minutes. Guards with no route are never
 * pinged. Failures are silent: a missed ping costs a dot on the map, nothing
 * else (pings never prove a patrol or touch payroll).
 */
export function useRoutePings(guardId, clockedIn) {
  const [route, setRoute] = useState(null)
  const lastPingAt = useRef(0)

  useEffect(() => {
    if (!guardId) return
    // shortcut: a guard on several routes gets the first one by name; add a picker if that ever happens.
    fetchMyRoutes(guardId)
      .then((list) => setRoute(list[0] || null))
      .catch(() => setRoute(null))
  }, [guardId, clockedIn])

  const tracking = Boolean(clockedIn && route?.id)

  useEffect(() => {
    if (!tracking) return undefined
    let stopped = false
    const ping = async () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastPingAt.current < PING_EVERY_MS - 5000) return
      lastPingAt.current = Date.now()
      const pos = await getOptionalPosition(10000)
      if (!pos || stopped) return
      sendPing({ routeId: route.id, lat: pos.latitude, lng: pos.longitude, accuracy: pos.accuracy }).catch(() => {})
    }
    ping()
    const timer = setInterval(ping, PING_EVERY_MS)
    document.addEventListener('visibilitychange', ping)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [tracking, route?.id])

  return { route, tracking }
}
