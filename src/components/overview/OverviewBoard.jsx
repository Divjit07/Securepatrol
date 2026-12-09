// Operations-first Overview. Answers "is everyone where they should be, and
// who needs attention?" at a glance.
//
// Colour only where it means something: Coverage is the one lit card (the
// day's patrol proof); On duty / Late / No-show stay calm until their number is
// a problem, then the figure itself turns amber or red. Lime is the live
// signal — it marks things that are happening right now and nothing else.
// Pure presentational — the live dashboard and /dev preview share these props.
import { Link } from 'react-router-dom'
import { Trash2, Clock, ChevronRight, Check, ArrowRight } from 'lucide-react'
import { AnimatedNumber } from './widgets.jsx'
import { useReveal } from '../../lib/motion.js'

const CARD = 'flex min-h-[148px] flex-col rounded-2xl border border-[color:var(--hairline)] bg-surface p-5'
const LABEL = 'text-[13px] font-medium text-ink-2'
const FIGURE = 'mt-2 font-display text-[40px] font-medium leading-none tabular-nums'
const CAPTION = 'mt-auto pt-4 text-[13px] text-ink-2'

// Alert copy is written server-side and shouts ("has NOT clocked in"); read it calmly.
const calm = (text = '') => text.replace(/\bNOT\b/g, 'not').replace(/\s+—\s+/g, ', ')

// ---- KPI cards ---------------------------------------------------------------

/** Coverage — the one lit card: lime face, figure, and the ring it describes. */
function CoverageCard({ value }) {
  const pct = Math.max(0, Math.min(100, value))
  const R = 30
  const C = 2 * Math.PI * R
  return (
    <div data-reveal className="relative flex min-h-[148px] flex-col overflow-hidden rounded-2xl bg-gradient-to-b from-[#a8f27e] to-[#96ee60] p-5 text-[#0f2a0a]">
      <p className="text-[13px] font-medium text-[#0f2a0a]/75">Coverage</p>
      <p className="mt-2 font-display text-[40px] font-medium leading-none tabular-nums">
        <AnimatedNumber value={String(pct)} />%
      </p>
      <p className="mt-auto pt-4 text-[13px] text-[#0f2a0a]/75">of checkpoints scanned today</p>
      <svg viewBox="0 0 72 72" className="absolute right-5 top-5 hidden h-[72px] w-[72px] -rotate-90 sm:block" aria-hidden="true">
        <circle cx="36" cy="36" r={R} fill="none" stroke="rgba(15,42,10,0.14)" strokeWidth="7" />
        <circle
          cx="36" cy="36" r={R} fill="none" stroke="#0f2a0a" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
    </div>
  )
}

function OnDutyCard({ count, live }) {
  const isLive = count > 0 && live
  return (
    <div data-reveal className={CARD}>
      <p className={LABEL}>On duty now</p>
      <p className={`${FIGURE} text-ink`}>
        <AnimatedNumber value={String(count)} />
      </p>
      <p className={`${CAPTION} flex items-center gap-2`}>
        {isLive ? (
          <>
            <span className="live-dot" aria-hidden="true" />
            {count === 1 ? 'guard clocked in' : 'guards clocked in'}
          </>
        ) : (
          'No one clocked in'
        )}
      </p>
    </div>
  )
}

/** Late / No-show: calm at zero, the figure carries the colour once it isn't. */
function ExceptionCard({ label, count, tone, activeCaption, idleCaption }) {
  const active = count > 0
  return (
    <div data-reveal className={CARD}>
      <p className={LABEL}>{label}</p>
      <p className={`${FIGURE} ${active ? tone : 'text-ink-3'}`}>
        <AnimatedNumber value={String(count)} />
      </p>
      <p className={CAPTION}>{active ? activeCaption : idleCaption}</p>
    </div>
  )
}

// ---- Sites -------------------------------------------------------------------

function coverageTone(pct) {
  if (pct >= 80) return 'var(--color-accent-green)'
  if (pct > 0) return 'var(--color-warn)'
  return 'var(--color-accent-red)'
}

function SiteRow({ site, onEditHours, onDeleteSite, removing }) {
  const pct = Math.max(0, Math.min(100, site.compliance || 0))
  const tone = coverageTone(pct)
  return (
    <li className="group relative flex items-center gap-4 py-3.5">
      <Link to={`/admin/site/${site.id}`} className="flex min-w-0 flex-1 items-center gap-4 rounded-lg outline-offset-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{site.name}</p>
          <p className="mt-0.5 truncate text-[13px] text-ink-2">
            {site.guardNames || 'No guards'} · {site.checkpoints} checkpoints
            <span className="hidden sm:inline"> · {site.geofenced ? `${site.radius} m geofence` : 'No geofence'}</span>
          </p>
          <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[color:var(--hairline)]">
            <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%`, background: tone }} />
          </div>
        </div>
        <div className="grid shrink-0 grid-cols-[3rem_3rem] text-right tabular-nums">
          <div>
            <p className="text-sm font-medium" style={{ color: tone }}>{pct}%</p>
            <p className="text-xs text-ink-2">covered</p>
          </div>
          <div>
            <p className="text-sm font-medium text-ink">{site.scannedToday}</p>
            <p className="text-xs text-ink-2">scans</p>
          </div>
        </div>
      </Link>

      {(onEditHours || onDeleteSite) && (
        <div className="hidden shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:flex">
          {onEditHours && (
            <button type="button" onClick={() => onEditHours(site)} className="rounded-lg p-1.5 text-ink-2 transition-colors hover:bg-[var(--fill-hover)] hover:text-ink" aria-label={`Edit hours for ${site.name}`} title="Edit hours">
              <Clock className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
          {onDeleteSite && (
            <button type="button" onClick={() => onDeleteSite(site)} disabled={removing} className="rounded-lg p-1.5 text-ink-2 transition-colors hover:bg-accent-red/10 hover:text-accent-red disabled:opacity-40" aria-label={`Remove ${site.name}`} title="Remove site">
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
          <Link to={`/admin/site/${site.id}`} className="rounded-lg p-1.5 text-ink-2 transition-colors hover:bg-[var(--fill-hover)] hover:text-ink" aria-label={`Open ${site.name}`} title="Open site">
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      )}
    </li>
  )
}

// ---- Alerts ------------------------------------------------------------------

const ALERT_TONE = {
  no_show: { dot: 'bg-accent-red', text: 'text-accent-red' },
  late: { dot: 'bg-warn', text: 'text-warn' },
}

function AlertRow({ alert, onAcknowledge, busy }) {
  const tone = ALERT_TONE[alert.type] || { dot: 'bg-ink-2', text: 'text-ink-2' }
  return (
    <li className="flex items-start gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <p className={`flex items-center gap-2 text-xs font-medium ${tone.text}`}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
          {alert.typeLabel}
        </p>
        <p className="mt-1 text-sm leading-snug text-ink">{calm(alert.message)}</p>
        <p className="mt-1 text-xs text-ink-2">{alert.siteName} · {alert.when}</p>
      </div>
      {onAcknowledge && (
        <button
          type="button"
          onClick={() => onAcknowledge(alert.id)}
          disabled={busy}
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--hairline)] text-ink-2 transition-colors hover:bg-[var(--fill-hover)] hover:text-ink disabled:opacity-50"
          aria-label="Acknowledge alert"
          title="Acknowledge"
        >
          <Check className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}
    </li>
  )
}

// ---- Board -------------------------------------------------------------------

function PanelHead({ title, meta, to, linkLabel }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-2">
      <div className="flex min-w-0 items-baseline gap-2">
        <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
        {meta}
      </div>
      <Link to={to} className="flex shrink-0 items-center gap-1 rounded text-[13px] font-medium text-ink-2 transition-colors hover:text-ink">
        {linkLabel} <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
      </Link>
    </div>
  )
}

export default function OverviewBoard({
  statusSegments = [],
  kpis = [],
  alerts = [],
  onAcknowledge,
  ackBusy,
  sites = [],
  onEditHours,
  onDeleteSite,
  removingId,
  loading,
  emptyLabel = 'No sites yet. Create your first site to get started.',
}) {
  const seg = (i) => statusSegments[i] || { value: 0, tone: 'muted' }
  const onDuty = seg(0)
  const late = seg(1)
  const noShow = seg(2)

  const coverage = sites.length
    ? Math.round(sites.reduce((s, x) => s + (x.compliance || 0), 0) / sites.length)
    : 0
  const totalScans = sites.reduce((s, x) => s + (x.scannedToday || 0), 0)

  const siteCount = kpis[0]?.value ?? sites.length
  const activeGuards = kpis[1]

  const revealRef = useReveal({ y: 8, deps: [loading, sites.length] })

  return (
    <div ref={revealRef}>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <CoverageCard value={coverage} />
        <OnDutyCard count={onDuty.value} live={onDuty.tone !== 'muted'} />
        <ExceptionCard label="Running late" count={late.value} tone="text-warn" activeCaption="past the grace period" idleCaption="Everyone on time" />
        <ExceptionCard label="No-show" count={noShow.value} tone="text-accent-red" activeCaption="not clocked in yet" idleCaption="Everyone checked in" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section data-reveal className="min-w-0 rounded-2xl border border-[color:var(--hairline)] bg-surface p-5 lg:col-span-2">
          <PanelHead
            title="Sites"
            to="/admin/sites"
            linkLabel="All sites"
            meta={
              <span className="truncate text-[13px] tabular-nums text-ink-2">
                {siteCount}
                {activeGuards ? <> · {activeGuards.value} guards{activeGuards.hint ? <span className="text-warn"> · {activeGuards.hint}</span> : null}</> : null}
              </span>
            }
          />
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent-orange border-t-transparent" />
            </div>
          ) : sites.length === 0 ? (
            <p className="py-16 text-center text-sm text-ink-2">{emptyLabel}</p>
          ) : (
            <ul className="divide-y divide-[color:var(--hairline)]">
              {sites.map((site) => (
                <SiteRow key={site.id} site={site} onEditHours={onEditHours} onDeleteSite={onDeleteSite} removing={removingId === site.id} />
              ))}
            </ul>
          )}
          <p className="mt-1 border-t border-[color:var(--hairline)] pt-4 text-[13px] text-ink-2">
            <span className="font-medium tabular-nums text-ink">{totalScans}</span> checkpoint scans today
          </p>
        </section>

        <section data-reveal className="min-w-0 rounded-2xl border border-[color:var(--hairline)] bg-surface p-5">
          <PanelHead title="Needs attention" to="/admin/alerts" linkLabel={alerts.length ? `${alerts.length} open` : 'Alerts'} />
          {alerts.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-ink">All clear</p>
              <p className="mx-auto mt-1 max-w-[16rem] text-[13px] text-ink-2">Late, no-show and stale-patrol events show up here.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[color:var(--hairline)]">
              {alerts.map((a) => (
                <AlertRow key={a.id} alert={a} onAcknowledge={onAcknowledge} busy={ackBusy === a.id} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
