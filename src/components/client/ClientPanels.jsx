// Presentational panels of the client Patrol Overview. Shared by the live
// ClientDashboard and the /dev/client harness so the two never drift.
// Calm lists on surface panels; the lime live dot marks only who is on shift.
import { LogIn, RotateCw } from 'lucide-react'
import { formatShiftTime } from '../../lib/clientStats.js'

export const PANEL = 'rounded-2xl border border-[color:var(--hairline)] bg-surface p-5'

export const initials = (name) =>
  (name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

function Avatar({ name }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fill-hover)] text-xs font-medium text-ink-2">
      {initials(name)}
    </span>
  )
}

function OnShift() {
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-accent-green">
      <span className="live-dot" aria-hidden="true" /> On shift
    </span>
  )
}

/** When each guard clocked in on the selected date. */
export function GuardClockIns({ guardShifts }) {
  return (
    <section className={`${PANEL} mb-6`}>
      <h2 className="font-display text-base font-semibold text-ink">Guard clock-ins</h2>
      {guardShifts?.length ? (
        <ul className="mt-2 divide-y divide-[color:var(--hairline)]">
          {guardShifts.map((gs) => (
            <li key={gs.guardId} className="flex items-center gap-3 py-3">
              <Avatar name={gs.guardName} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{gs.guardName}</p>
                {/* Admin shift-clock edits win over the raw punch; clients see the official time only. */}
                <p className="text-[13px] tabular-nums text-ink-2">
                  Clocked in {formatShiftTime(new Date(gs.isAdjusted ? gs.clockInAt : gs.signedInAt || gs.clockInAt))}
                  {gs.onShift ? '' : gs.clockOutAt ? ` · until ${formatShiftTime(new Date(gs.clockOutAt))}` : ''}
                </p>
              </div>
              {gs.onShift && <OnShift />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-2">No guard has clocked in for this date yet.</p>
      )}
    </section>
  )
}

/** Everyone on duty right now, as plain name chips. */
export function OnDutyStrip({ guards }) {
  if (!guards?.length) return null
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[color:var(--hairline)] bg-surface px-5 py-3">
      <span className="mr-1 flex items-center gap-2 text-[13px] font-medium text-ink-2">
        <span className="live-dot" aria-hidden="true" /> On duty
      </span>
      {guards.map((g) => (
        <span key={g.id} className="flex items-center gap-2 rounded-full border border-[color:var(--hairline)] py-1 pl-1 pr-3 text-sm text-ink">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--fill-hover)] text-[11px] font-medium text-ink-2">
            {initials(g.name)}
          </span>
          {g.name}
        </span>
      ))}
    </div>
  )
}

/**
 * Clock-ins and completed patrol rounds, newest first.
 * Each event: { id, type: 'clock_in' | 'tour', guard, round?, onShift?, time: Date }.
 */
export function OnSiteActivity({ activity, date }) {
  return (
    <section className={PANEL}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-ink">On-site activity</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">Clock-ins and completed patrol rounds · {date}</p>
        </div>
        <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-accent-green">
          <span className="live-dot" aria-hidden="true" /> Live
        </span>
      </div>

      {activity.length === 0 ? (
        <p className="py-14 text-center text-sm text-ink-2">
          No on-site activity yet today. Clock-ins and completed rounds appear here.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-[color:var(--hairline)]">
          {activity.map((ev) => {
            const isTour = ev.type === 'tour'
            const Icon = isTour ? RotateCw : LogIn
            return (
              <li key={ev.id} className="flex items-center gap-3 py-3">
                <Icon className="h-4 w-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {isTour ? `Patrol round ${ev.round} completed` : `${ev.guard || 'Guard'} arrived on site`}
                  </p>
                  <p className="truncate text-[13px] text-ink-2">
                    {isTour ? `by ${ev.guard || 'Guard'}` : ev.onShift ? 'Clocked in · on shift now' : 'Clocked in'}
                  </p>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-ink-2">
                  {ev.time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
