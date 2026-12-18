// Admin Overview — exception-first (2026-12 redesign).
// The page answers one question before anything else: "what do I need to do
// right now?". Order of the board:
//   1. Action queue — open alerts, worst first, each with its fix one click away.
//      When nothing is open it collapses into a single green "All clear" line.
//   2. Right now — the live headcount (on duty / late / no-show / coverage) as
//      one quiet card instead of four loud tiles.
//   3. Sites — the ones that need a look are expanded at the top; sites that
//      are on track fold into a compact grid underneath.
//   4. Setup to fix — unassigned guards, sites with no guards or no GPS. Real,
//      but never urgent, so it sits last and never mixes with live alerts.
// Pure presentational — the live dashboard and the /dev harnesses share props.
import { Link } from 'react-router-dom'
import {
  Building2, Trash2, Clock, ChevronRight, Check, MapPin, ShieldCheck,
  ArrowUpRight, TriangleAlert, CircleCheck, Wrench, UserX, Radio,
} from 'lucide-react'
import { AnimatedNumber } from './widgets.jsx'
import { useReveal } from '../../lib/motion.js'

/** Below this share of checkpoints scanned today, a site is "needs a look". */
const LOW_COVERAGE = 50

const SEVERITY = { no_show: 0, missed_checkpoint: 1, late: 1, stale_patrol: 1 }
const SEVERITY_STYLE = [
  { bar: 'bg-accent-red', chip: 'bg-accent-red/15 text-accent-red' },
  { bar: 'bg-[#E8A33D]', chip: 'bg-[#E8A33D]/15 text-[#B7791F]' },
  { bar: 'bg-accent-cyan-line', chip: 'bg-accent-cyan/20 text-ink' },
]

function initials(name) {
  return (name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
}

function complianceColor(pct) {
  if (pct === 0) return 'var(--color-accent-red)'
  if (pct >= 80) return 'var(--color-accent-green)'
  return '#E8A33D'
}

// ---- 1. Action queue ----------------------------------------------------------

function ActionRow({ alert, onAcknowledge, busy }) {
  const sev = SEVERITY[alert.type] ?? 2
  const style = SEVERITY_STYLE[sev]
  return (
    <li className="group relative flex items-start gap-3 overflow-hidden rounded-2xl bg-white/[0.04] py-3 pl-5 pr-3 transition hover:bg-white/[0.07]">
      <span className={`absolute inset-y-0 left-0 w-1 ${style.bar}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.chip}`}>{alert.typeLabel}</span>
          <span className="text-xs font-semibold text-ink-2">{alert.siteName}</span>
          <span className="text-xs text-ink-2">· {alert.when}</span>
        </div>
        <p className="mt-1 text-sm leading-snug text-ink">{alert.message}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {alert.siteId && (
          <Link
            to={`/admin/site/${alert.siteId}`}
            className="hidden rounded-full border border-[color:var(--hairline-strong)] px-3 py-1.5 text-xs font-semibold text-ink-2 transition hover:text-ink sm:inline-flex"
          >
            Open site
          </Link>
        )}
        {onAcknowledge && (
          <button
            type="button"
            onClick={() => onAcknowledge(alert.id)}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-full border border-[color:var(--hairline-strong)] px-3 py-1.5 text-xs font-semibold text-ink-2 transition hover:bg-accent-green/10 hover:text-accent-green disabled:opacity-50"
            aria-label="Mark handled"
          >
            <Check className="h-3.5 w-3.5" /> Handled
          </button>
        )}
      </div>
    </li>
  )
}

function ActionQueue({ alerts, onAcknowledge, ackBusy, summary }) {
  const sorted = [...alerts].sort((a, b) => (SEVERITY[a.type] ?? 2) - (SEVERITY[b.type] ?? 2))
  const urgent = sorted.filter((a) => (SEVERITY[a.type] ?? 2) === 0).length

  if (!sorted.length) {
    return (
      <div data-reveal className="bento flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-green/15">
          <CircleCheck className="h-6 w-6 text-accent-green" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-ink">All clear — nothing needs you right now</h2>
          <p className="mt-0.5 text-sm text-ink-2">{summary}</p>
        </div>
      </div>
    )
  }

  return (
    <div data-reveal className="bento">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-red/15">
            <TriangleAlert className="h-4.5 w-4.5 text-accent-red" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold leading-tight text-ink">
              {sorted.length} {sorted.length === 1 ? 'thing needs' : 'things need'} you
            </h2>
            <p className="text-xs text-ink-2">
              {urgent ? `${urgent} urgent · ` : ''}worst first · mark each one handled when it's sorted
            </p>
          </div>
        </div>
        <Link to="/admin/alerts" className="text-xs font-semibold text-ink-2 transition hover:text-ink">
          Alert history →
        </Link>
      </div>
      <ul className="space-y-2">
        {sorted.map((a) => (
          <ActionRow key={a.id} alert={a} onAcknowledge={onAcknowledge} busy={ackBusy === a.id} />
        ))}
      </ul>
    </div>
  )
}

// ---- 2. Right now ----------------------------------------------------------------

function StatLine({ label, value, tone, hint }) {
  const color = tone === 'red' ? 'text-accent-red' : tone === 'amber' ? 'text-[#B7791F]' : tone === 'green' ? 'text-ink' : 'text-ink-2'
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{label}</p>
        {hint && <p className="text-xs text-ink-2">{hint}</p>}
      </div>
      <p className={`font-display text-2xl font-bold tabular-nums ${color}`}>
        <AnimatedNumber value={String(value)} />
      </p>
    </div>
  )
}

function RightNow({ onDuty, late, noShow, coverage, totalScans, guards }) {
  return (
    <div data-reveal className="bento h-full">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-ink">Right now</h2>
        {onDuty.value > 0 ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-accent-green">
            <span className="live-dot" /> live
          </span>
        ) : (
          <Radio className="h-4 w-4 text-ink-2" />
        )}
      </div>
      <div className="divide-y divide-[color:var(--hairline)]">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <div>
            <p className="text-sm font-semibold text-ink">On duty</p>
            <div className="mt-1 flex">
              {guards.length ? (
                guards.slice(0, 5).map((g, i) => (
                  <span key={g.name + i} title={g.name} className={`flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[9px] font-bold text-canvas ring-2 ring-[color:var(--color-surface)] ${i ? '-ml-1.5' : ''}`}>
                    {initials(g.name)}
                  </span>
                ))
              ) : (
                <span className="text-xs text-ink-2">no one on patrol</span>
              )}
            </div>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-ink">
            <AnimatedNumber value={String(onDuty.value)} />
          </p>
        </div>
        <StatLine label="Running late" value={late.value} tone={late.value ? 'amber' : 'muted'} hint={late.value ? 'past the 10-min grace' : 'everyone on time'} />
        <StatLine label="No-show" value={noShow.value} tone={noShow.value ? 'red' : 'muted'} hint={noShow.value ? '30+ min, not clocked in' : 'none'} />
        <div className="py-2.5">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold text-ink">Coverage today</p>
            <p className="font-display text-2xl font-bold tabular-nums" style={{ color: complianceColor(coverage) }}>
              <AnimatedNumber value={String(coverage)} />%
            </p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(2, coverage)}%`, background: complianceColor(coverage) }} />
          </div>
          <p className="mt-1.5 text-xs text-ink-2">{totalScans} checkpoint scans so far</p>
        </div>
      </div>
    </div>
  )
}

// ---- 3. Sites ----------------------------------------------------------------------

function SiteRow({ site, onEditHours, onDeleteSite, removing }) {
  const pct = Math.max(0, Math.min(100, site.compliance || 0))
  const color = complianceColor(pct)
  const reason = !site.guardNames || site.guardNames === 'No guards'
    ? 'No guards assigned'
    : pct === 0
      ? 'No checkpoint scanned yet today'
      : `Only ${site.scannedToday} of ${site.checkpoints} checkpoints scanned`
  return (
    <div className="group flex items-center gap-3 rounded-2xl bg-white/[0.04] p-3 transition hover:bg-white/[0.07]">
      <Link to={`/admin/site/${site.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06]">
          <Building2 className="h-4.5 w-4.5 text-ink-2" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{site.name}</p>
          <p className="truncate text-xs font-medium" style={{ color }}>{reason}</p>
          {site.guardNames && site.guardNames !== 'No guards' && (
            <p className="truncate text-xs text-ink-2">{site.guardNames}</p>
          )}
        </div>
        <div className="w-24 shrink-0 text-right">
          <p className="font-display text-xl font-bold tabular-nums" style={{ color }}>{pct}%</p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div className="h-full rounded-full" style={{ width: `${Math.max(3, pct)}%`, background: color }} />
          </div>
        </div>
      </Link>
      {(onEditHours || onDeleteSite) && (
        <div className="flex shrink-0 items-center opacity-60 transition group-hover:opacity-100">
          {onEditHours && (
            <button type="button" onClick={() => onEditHours(site)} className="rounded-lg p-1.5 text-ink-2 transition hover:bg-white/10 hover:text-ink" title="Edit hours">
              <Clock className="h-4 w-4" />
            </button>
          )}
          {onDeleteSite && (
            <button type="button" onClick={() => onDeleteSite(site)} disabled={removing} className="rounded-lg p-1.5 text-ink-2 transition hover:bg-accent-red/10 hover:text-accent-red disabled:opacity-40" title="Remove site">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <Link to={`/admin/site/${site.id}`} className="rounded-lg p-1.5 text-ink-2 transition hover:bg-white/10 hover:text-ink" title="Open site">
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  )
}

function SiteChip({ site }) {
  const pct = Math.max(0, Math.min(100, site.compliance || 0))
  return (
    <Link
      to={`/admin/site/${site.id}`}
      className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5 transition hover:bg-white/[0.07]"
    >
      <ShieldCheck className="h-4 w-4 shrink-0 text-accent-green" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{site.name}</span>
        <span className="block truncate text-xs text-ink-2">{site.scannedToday} scans · {site.guardNames}</span>
      </span>
      <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: complianceColor(pct) }}>{pct}%</span>
    </Link>
  )
}

function needsLook(site) {
  const noGuards = !site.guardNames || site.guardNames === 'No guards'
  return noGuards || (site.checkpoints > 0 && (site.compliance || 0) < LOW_COVERAGE)
}

// ---- 4. Setup to fix -------------------------------------------------------------

function SetupList({ items }) {
  if (!items.length) return null
  return (
    <div data-reveal className="bento">
      <div className="mb-3 flex items-center gap-2">
        <Wrench className="h-4 w-4 text-ink-2" />
        <h2 className="font-display text-base font-bold text-ink">Setup to fix</h2>
        <span className="text-xs text-ink-2">not urgent, but these weaken your proof</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((it) => {
          const Icon = it.icon
          return (
            <li key={it.key}>
              <Link to={it.href} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5 text-sm transition hover:bg-white/[0.07]">
                <Icon className="h-4 w-4 shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1 truncate text-ink">{it.label}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-2" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---- Board -------------------------------------------------------------------------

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
  onDutyGuards = null,
  unassignedCount,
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
  const unassigned = unassignedCount ?? (Number.parseInt(activeGuards?.hint, 10) || 0)

  // Avatars: the real on-duty list when the page passes it, else site rosters.
  const dutyGuards = (onDutyGuards ||
    sites.flatMap((s) => (s.guardNames ? s.guardNames.split(',').map((n) => ({ name: n.trim() })) : []))
      .filter((g) => g.name && g.name !== 'No guards')
  ).slice(0, Math.max(onDuty.value, 0))

  const attention = sites.filter(needsLook).sort((a, b) => (a.compliance || 0) - (b.compliance || 0))
  const onTrack = sites.filter((s) => !needsLook(s)).sort((a, b) => (b.compliance || 0) - (a.compliance || 0))

  const setup = []
  if (unassigned) {
    setup.push({ key: 'unassigned', icon: UserX, href: '/admin/guards', label: `${unassigned} guard${unassigned === 1 ? '' : 's'} not assigned to a site` })
  }
  for (const s of sites) {
    if (!s.guardNames || s.guardNames === 'No guards') {
      setup.push({ key: `ng-${s.id}`, icon: UserX, href: '/admin/guards', label: `${s.name} has no guards` })
    }
    if (!s.geofenced) {
      setup.push({ key: `gps-${s.id}`, icon: MapPin, href: `/admin/site/${s.id}`, label: `${s.name} has no GPS boundary` })
    }
    if (!s.checkpoints) {
      setup.push({ key: `cp-${s.id}`, icon: MapPin, href: '/admin/checkpoints', label: `${s.name} has no checkpoints` })
    }
  }

  const summary = `${onDuty.value} on duty across ${siteCount} site${siteCount === 1 ? '' : 's'} · ${coverage}% of checkpoints scanned · ${totalScans} scans today`

  const revealRef = useReveal({ deps: [loading, sites.length] })

  return (
    <div ref={revealRef} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <ActionQueue alerts={alerts} onAcknowledge={onAcknowledge} ackBusy={ackBusy} summary={summary} />
        </div>
        <div className="min-w-0">
          <RightNow onDuty={onDuty} late={late} noShow={noShow} coverage={coverage} totalScans={totalScans} guards={dutyGuards} />
        </div>
      </div>

      <div data-reveal className="bento">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-base font-bold text-ink">Sites</h2>
            <span className="text-xs text-ink-2">
              {attention.length ? `${attention.length} need a look · ` : ''}{onTrack.length} on track
            </span>
          </div>
          <Link to="/admin/sites" className="flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-semibold text-ink-2 transition hover:bg-white/10 hover:text-ink">
            All sites <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-4 border-accent-orange border-t-transparent" />
          </div>
        ) : sites.length === 0 ? (
          <div className="hatch-empty flex items-center justify-center rounded-2xl border border-white/5 py-16">
            <p className="text-sm text-ink-2">{emptyLabel}</p>
          </div>
        ) : (
          <>
            {attention.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-2">Needs a look</p>
                {attention.map((site) => (
                  <SiteRow key={site.id} site={site} onEditHours={onEditHours} onDeleteSite={onDeleteSite} removing={removingId === site.id} />
                ))}
              </div>
            )}
            {onTrack.length > 0 && (
              <div className={attention.length ? 'mt-5' : ''}>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-2">On track</p>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {onTrack.map((site) => (
                    <SiteChip key={site.id} site={site} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <SetupList items={setup} />
    </div>
  )
}
