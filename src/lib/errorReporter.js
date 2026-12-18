/**
 * Zero-cost error monitoring: uncaught errors from the web app and the iOS
 * wrap are written to the `app_errors` table (migration 053). The health check
 * counts them and the daily top-5 shows up in its report.
 *
 * Deliberately small: no vendor SDK, no PII beyond the signed-in user id the
 * database stamps itself. Each distinct error is sent once per page load, and
 * at most MAX_PER_LOAD in total, so a render loop can't flood the table.
 */
import { supabase, isSupabaseConfigured } from './supabase.js'

const MAX_PER_LOAD = 10
const RELEASE = typeof __APP_RELEASE__ === 'string' ? __APP_RELEASE__ : 'dev'

// Browser noise that is not a bug in our code.
const IGNORE = [
  /ResizeObserver loop/i,
  /Non-Error promise rejection captured/i,
  /^Script error\.?$/i, // cross-origin script with no details
]

const seen = new Set()
let sent = 0

function clip(value, max) {
  if (value == null) return null
  const s = String(value)
  return s.length > max ? s.slice(0, max) : s
}

/** Short stable hash so the same bug groups together across users. */
function fingerprint(message, stack) {
  const firstFrame = (stack || '').split('\n').find((l) => /at |@/.test(l)) || ''
  // Strip hashed asset names and line/col so a redeploy doesn't split a group.
  const key = `${message}|${firstFrame.replace(/-[A-Za-z0-9_]{8}\.js/g, '.js').replace(/:\d+:\d+/g, '')}`
  let h = 5381
  for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) | 0
  return (h >>> 0).toString(16)
}

export function reportError(error, kind = 'error') {
  try {
    if (!isSupabaseConfigured || import.meta.env.DEV) return
    const message = clip(error?.message ?? error ?? 'Unknown error', 1000)
    if (!message || IGNORE.some((re) => re.test(message))) return
    const stack = clip(error?.stack, 4000)
    const fp = fingerprint(message, stack)
    if (seen.has(fp) || sent >= MAX_PER_LOAD) return
    seen.add(fp)
    sent += 1

    supabase
      .from('app_errors')
      .insert({
        kind,
        message,
        stack,
        url: clip(window.location.pathname + window.location.search, 500),
        release: clip(RELEASE, 64),
        user_agent: clip(navigator.userAgent, 300),
        fingerprint: fp,
      })
      .then(() => {}, () => {})
  } catch {
    // Reporting must never throw.
  }
}

export function installErrorReporter() {
  window.addEventListener('error', (event) => {
    reportError(event.error ?? event.message, 'error')
  })
  window.addEventListener('unhandledrejection', (event) => {
    reportError(event.reason, 'unhandledrejection')
  })
}
