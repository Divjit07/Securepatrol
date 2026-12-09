import { formatShiftTime } from '../lib/clientStats.js'
import { initials } from './client/ClientPanels.jsx'

/** One side of the shift: a label, the time, and where it came from. */
function TimeCell({ label, time, sub }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl bg-[var(--fill-subtle)] px-4 py-3">
      <p className="text-xs font-medium text-ink-2">{label}</p>
      <p className="mt-1 font-display text-xl font-medium tabular-nums text-ink">{time}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-ink-2">{sub}</p>}
    </div>
  )
}

export default function ClientShiftClock({ guardShifts, scheduled, loading }) {
  // Hide only when the site is closed AND nobody actually clocked in — a real
  // punch on a closed day is exactly what the client needs to see.
  if (scheduled?.isClosed && !guardShifts?.length) return null

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent-orange border-t-transparent" />
      </div>
    )
  }

  return (
    <section className="rounded-2xl border border-[color:var(--hairline)] bg-surface p-5">
      <h2 className="font-display text-base font-semibold text-ink">Shift clock</h2>
      <p className="mt-0.5 text-[13px] text-ink-2">
        Clock-in by GPS geofence, NFC as backup ·{' '}
        {scheduled?.endLabel ? `Shift ends ${scheduled.endLabel}` : 'Outside scheduled hours'}
      </p>

      {guardShifts.length === 0 ? (
        <p className="py-12 text-center text-sm text-ink-2">No guard has clocked in for this date yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[color:var(--hairline)]">
          {guardShifts.map((row) => (
            <li key={row.guardId} className="py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fill-hover)] text-xs font-medium text-ink-2">
                    {initials(row.guardName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{row.guardName}</p>
                    <p className="truncate text-[13px] text-ink-2">
                      {row.statutoryHolidayLabel
                        ? row.statutoryHolidayLabel
                        : row.arrivedEarly
                          ? 'Arrived early'
                          : row.clockInCheckpoint || 'Clocked in on site'}
                    </p>
                  </div>
                </div>
                {row.onShift ? (
                  <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-accent-green">
                    <span className="live-dot" aria-hidden="true" /> On shift
                  </span>
                ) : row.hoursLabel ? (
                  <span className="shrink-0 text-xs tabular-nums text-ink-2">{row.hoursLabel}</span>
                ) : null}
              </div>

              <div className="mt-3 flex gap-2 sm:pl-11">
                <TimeCell
                  label={row.isStatutoryHoliday ? 'Clock in' : 'Clocked in'}
                  time={formatShiftTime(row.clockInAt)}
                  sub={!row.isStatutoryHoliday && row.clockInCheckpoint ? row.clockInCheckpoint : 'GPS geofence'}
                />
                <TimeCell
                  label={row.isStatutoryHoliday ? 'Clock out' : 'Shift ends'}
                  time={formatShiftTime(row.clockOutAt)}
                  sub={row.onShift ? 'scheduled' : 'signed out'}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
