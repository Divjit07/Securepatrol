// Health check for Kronus production.
//
//   GET  /functions/v1/health-check
//        Public. Returns {"status":"ok|degraded|critical"} only, with HTTP 503
//        when critical. Point a free uptime monitor (UptimeRobot, Better Stack)
//        at this URL — it is the alarm that still works when Supabase itself,
//        pg_cron or email is down.
//
//   GET  /functions/v1/health-check   with header  x-health-token: <token>
//        Full report: job heartbeats, cron/pg_net failures, app error counts,
//        email configuration.
//
//   POST /functions/v1/health-check?alert=1   with the token (pg_cron, every 15 min)
//        Same report, and emails the owner when the status changes or a problem
//        is still open 6 hours later. Records its own heartbeat.
//
// Secrets: HEALTH_CHECK_TOKEN (same value as Vault secret 'health_check_token'),
// RESEND_API_KEY, OPS_ALERTS_TO (falls back to ROSTER_ALERTS_TO), OPS_ALERTS_FROM
// (falls back to SCHEDULE_FROM / INCIDENT_REPORT_FROM).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-health-token',
}

const ALERTS_TO =
  Deno.env.get('OPS_ALERTS_TO') || Deno.env.get('ROSTER_ALERTS_TO') || Deno.env.get('INCIDENT_REPORT_TO') || 'admin@kronus.space'
const FROM_EMAIL =
  Deno.env.get('OPS_ALERTS_FROM') || Deno.env.get('SCHEDULE_FROM') || Deno.env.get('INCIDENT_REPORT_FROM') || 'Kronus <onboarding@resend.dev>'

// Tunables. GUESS: 20 client errors/hour is "something is wrong" for the
// current user base; raise it as traffic grows.
const APP_ERRORS_PER_HOUR_LIMIT = 20
const REMIND_AFTER_MS = 6 * 3600_000

type Level = 'ok' | 'degraded' | 'critical'
type Problem = { level: Exclude<Level, 'ok'>; check: string; detail: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const worst = (problems: Problem[]): Level =>
  problems.some((p) => p.level === 'critical') ? 'critical' : problems.length ? 'degraded' : 'ok'

/** Resend domain status. Needs a full-access key; a sending-only key gets 401 → "unknown". */
async function checkResendDomain(resendKey: string, fromEmail: string) {
  const domain = fromEmail.match(/@([^>\s]+)/)?.[1]?.toLowerCase() ?? ''
  if (!domain || domain === 'resend.dev') return { domain, status: 'sandbox' }
  try {
    const res = await fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${resendKey}` },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return { domain, status: 'unknown', note: `Resend API ${res.status} (sending-only key?)` }
    const body = await res.json()
    const match = (body?.data ?? []).find((d: { name: string }) => d.name?.toLowerCase() === domain)
    return { domain, status: match?.status ?? 'not_added' }
  } catch (e) {
    return { domain, status: 'unknown', note: (e as Error).message }
  }
}

async function buildReport() {
  const problems: Problem[] = []
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const started = Date.now()
  const { data: snap, error } = await db.rpc('get_ops_health')
  const dbLatencyMs = Date.now() - started

  if (error || !snap) {
    problems.push({ level: 'critical', check: 'database', detail: error?.message ?? 'no response from get_ops_health()' })
    return { db, problems, report: { database: { ok: false, latency_ms: dbLatencyMs } } }
  }
  if (dbLatencyMs > 3000) {
    problems.push({ level: 'degraded', check: 'database', detail: `slow: ${dbLatencyMs} ms` })
  }

  for (const hb of snap.heartbeats ?? []) {
    if (hb.job === 'health-check') continue // we are running right now
    if (hb.stale) {
      const since = hb.last_ok_at ? `last success ${hb.last_ok_at}` : 'never succeeded'
      problems.push({ level: 'critical', check: `job:${hb.job}`, detail: `stale — ${since} (expected every ${hb.expected_interval_minutes} min)` })
    } else if (hb.last_status === 'error') {
      problems.push({
        level: hb.consecutive_failures >= 2 ? 'critical' : 'degraded',
        check: `job:${hb.job}`,
        detail: `last run failed (${hb.consecutive_failures}x): ${hb.last_detail ?? 'no detail'}`,
      })
    }
  }

  if (snap.cron_failures_1h > 0) {
    problems.push({ level: 'degraded', check: 'pg_cron', detail: `${snap.cron_failures_1h} failed cron runs in the last hour` })
  }
  if ((snap.cron_inactive_jobs ?? []).length) {
    problems.push({ level: 'degraded', check: 'pg_cron', detail: `inactive jobs: ${snap.cron_inactive_jobs.join(', ')}` })
  }
  if (snap.http_failures_1h > 0) {
    problems.push({ level: 'degraded', check: 'pg_net', detail: `${snap.http_failures_1h} cron → edge function calls failed in the last hour` })
  }
  if (snap.app_errors_1h > APP_ERRORS_PER_HOUR_LIMIT) {
    problems.push({ level: 'degraded', check: 'app_errors', detail: `${snap.app_errors_1h} client errors in the last hour` })
  }

  const resendKey = Deno.env.get('RESEND_API_KEY')
  let email: Record<string, unknown> = { configured: Boolean(resendKey), from: FROM_EMAIL }
  if (!resendKey) {
    problems.push({ level: 'critical', check: 'email', detail: 'RESEND_API_KEY not set — no alerts, schedules or reports can be emailed' })
  } else {
    const domain = await checkResendDomain(resendKey, FROM_EMAIL)
    email = { ...email, ...domain }
    if (domain.status === 'sandbox') {
      problems.push({ level: 'degraded', check: 'email', detail: 'sending from resend.dev sandbox — only the account owner receives mail' })
    } else if (domain.status !== 'verified' && domain.status !== 'unknown') {
      problems.push({ level: 'degraded', check: 'email', detail: `sending domain ${domain.domain} is "${domain.status}" in Resend` })
    }
  }

  return {
    db,
    problems,
    report: {
      database: { ok: true, latency_ms: dbLatencyMs },
      heartbeats: snap.heartbeats,
      cron_failures_1h: snap.cron_failures_1h,
      cron_inactive_jobs: snap.cron_inactive_jobs,
      http_failures_1h: snap.http_failures_1h,
      app_errors_1h: snap.app_errors_1h,
      app_errors_24h_top: snap.app_errors_24h_top,
      email,
    },
  }
}

// deno-lint-ignore no-explicit-any -- untyped schema; rows are read defensively
async function maybeAlert(db: any, status: Level, problems: Problem[]) {
  const { data: state } = await db.from('ops_alert_state').select('*').eq('id', true).maybeSingle()
  const prevStatus: Level = (state?.last_status as Level) ?? 'ok'
  const summary = problems.map((p) => `${p.check}: ${p.detail}`).sort().join('\n')
  const lastSent = state?.last_sent_at ? new Date(state.last_sent_at).getTime() : 0

  const changed = status !== prevStatus || summary !== (state?.last_problems ?? '')
  const reminder = status !== 'ok' && Date.now() - lastSent > REMIND_AFTER_MS
  const recovered = status === 'ok' && prevStatus !== 'ok'
  // Only page on real changes; a fresh "degraded" with no change since last mail stays quiet.
  const shouldSend = (status !== 'ok' && (changed || reminder)) || recovered

  let sent = false
  let sendError: string | null = null
  const resendKey = Deno.env.get('RESEND_API_KEY')
  if (shouldSend && resendKey) {
    const subject = recovered
      ? 'Kronus health: all systems back to normal'
      : `Kronus health: ${status.toUpperCase()} — ${problems.length} problem${problems.length === 1 ? '' : 's'}`
    const rows = problems
      .map((p) => `<li style="margin-bottom:6px"><strong style="color:${p.level === 'critical' ? '#dc2626' : '#d97706'}">[${p.level.toUpperCase()}]</strong> <code>${p.check}</code> ${escapeHtml(p.detail)}</li>`)
      .join('')
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: ALERTS_TO,
        subject,
        html: `<div style="font-family:system-ui,sans-serif;max-width:560px">
          <h2 style="color:#0a1628">${recovered ? 'Recovered' : 'Production health check'}</h2>
          ${rows ? `<ul style="padding-left:18px">${rows}</ul>` : '<p>No open problems.</p>'}
          <p style="color:#64748b;font-size:12px">Kronus health check · every 15 minutes · full report: GET /functions/v1/health-check with your x-health-token</p>
        </div>`,
      }),
    })
    sent = res.ok
    if (!res.ok) sendError = `Resend ${res.status}`
  } else if (shouldSend) {
    sendError = 'RESEND_API_KEY not configured'
  }

  await db.from('ops_alert_state').upsert({
    id: true,
    last_status: status,
    last_problems: summary,
    last_sent_at: sent ? new Date().toISOString() : state?.last_sent_at ?? null,
  })
  return { should_send: shouldSend, sent, error: sendError }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const token = Deno.env.get('HEALTH_CHECK_TOKEN') ?? ''
  const authed = safeEqual(req.headers.get('x-health-token') ?? '', token)
  const wantsAlert = new URL(req.url).searchParams.get('alert') === '1'

  try {
    const { db, problems, report } = await buildReport()
    const status = worst(problems)
    const httpStatus = status === 'critical' ? 503 : 200

    if (!authed) return json({ status, checked_at: new Date().toISOString() }, httpStatus)

    let alert: unknown = null
    if (wantsAlert) {
      alert = await maybeAlert(db, status, problems)
      await db.rpc('record_heartbeat', { p_job_name: 'health-check', p_status: 'ok', p_detail: status })
    }

    return json({ status, checked_at: new Date().toISOString(), problems, ...report, alert }, httpStatus)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return json(authed ? { status: 'critical', error: message } : { status: 'critical' }, 503)
  }
})
