// Client/site stat header: a plain date + hours row over four stat cards.
// Same rule as the admin Overview — colour only where it means something. The
// on-duty card is the one lit card (lime = live); rounds, scans and checkpoints
// are calm figures. Shared by ClientDashboard, ClientCheckpoints, SiteDashboard
// and the guard dashboard — upgrading here lifts all of them.
import { Calendar, Clock } from 'lucide-react'
import { AnimatedNumber } from './overview/widgets.jsx'
import { useReveal } from '../lib/motion.js'

const CARD = 'flex min-h-[148px] flex-col rounded-2xl border border-[color:var(--hairline)] bg-surface p-5'

/** On duty — the one lit card: who is on site right now. */
function OnDutyCard({ guard }) {
  return (
    <div data-reveal className="flex min-h-[148px] flex-col rounded-2xl bg-gradient-to-b from-[#a8f27e] to-[#96ee60] p-5 text-[#0f2a0a]">
      <p className="text-[13px] font-medium text-[#0f2a0a]/75">On duty</p>
      {guard ? (
        <>
          <p className="mt-2 line-clamp-2 break-words font-display text-[22px] font-medium leading-tight sm:text-[26px]">{guard.name}</p>
          <p className="mt-auto flex items-center gap-2 pt-4 text-[13px] text-[#0f2a0a]/75">
            <span className="live-dot" style={{ background: '#0f2a0a' }} aria-hidden="true" />
            Clocked in {guard.time}
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 font-display text-[22px] font-medium leading-tight sm:text-[26px]">No one yet</p>
          <p className="mt-auto pt-4 text-[13px] text-[#0f2a0a]/75">Waiting for clock-in</p>
        </>
      )}
    </div>
  )
}

function StatCard({ label, value, hint }) {
  return (
    <div data-reveal className={CARD}>
      <p className="text-[13px] font-medium text-ink-2">{label}</p>
      <p className="mt-2 font-display text-[40px] font-medium leading-none tabular-nums text-ink">
        <AnimatedNumber value={String(value)} />
      </p>
      {hint && <p className="mt-auto pt-4 text-[13px] text-ink-2">{hint}</p>}
    </div>
  )
}

export default function ClientShiftBar({ date, setDate, scheduled, stats, hoursLabel, showStats = true, onDutyGuard = null }) {
  const label =
    hoursLabel ??
    scheduled?.scheduleLabel ??
    (scheduled?.isClosed ? 'Closed' : null)

  const coverage =
    stats && stats.totalCheckpoints
      ? Math.round((stats.scannedCount / stats.totalCheckpoints) * 100)
      : 0

  // Real activity always wins over the schedule: a guard who worked a "closed"
  // day still gets counted rather than hidden behind the closed banner.
  const hasActivity = Boolean(
    stats && (stats.patrolScanCount > 0 || stats.scannedCount > 0 || onDutyGuard),
  )
  const renderStats = showStats && stats && (!scheduled?.isClosed || hoursLabel || hasActivity)
  const gridRef = useReveal({ y: 8, deps: [date, coverage, showStats] })
  const closedLabel = scheduled?.isClosed && !hoursLabel

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex h-10 items-center gap-2 rounded-lg border border-[color:var(--hairline)] bg-surface px-3 transition-colors focus-within:border-[color:var(--hairline-strong)] hover:border-[color:var(--hairline-strong)]">
          <Calendar className="h-4 w-4 text-ink-2" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="bg-transparent text-sm font-medium tabular-nums text-ink outline-none"
          />
        </label>
        {label && (
          <p className={`flex items-center gap-2 text-sm ${closedLabel ? 'text-warn' : 'text-ink-2'}`}>
            <Clock className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {label}
          </p>
        )}
      </div>

      {closedLabel && !hasActivity && (
        <p className="mb-6 rounded-lg border border-[color:var(--hairline)] bg-surface px-4 py-3 text-sm text-ink-2">
          The building is closed on Sundays. No patrol shift or hours are recorded for this date.
        </p>
      )}

      {renderStats && (
        <div ref={gridRef} className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <OnDutyCard guard={onDutyGuard} />
          <StatCard
            label="Patrol rounds"
            value={stats.rounds}
            hint={`${stats.patrolCheckpointCount} checkpoints per round`}
          />
          <StatCard
            label="Total scans"
            value={stats.patrolScanCount}
            hint={`${stats.rounds} ${stats.rounds === 1 ? 'round' : 'rounds'} today`}
          />
          <StatCard
            label="Checkpoints"
            value={`${stats.scannedCount}/${stats.totalCheckpoints}`}
            hint="scanned at least once today"
          />
        </div>
      )}
    </>
  )
}
