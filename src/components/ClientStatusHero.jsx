// Client home, exception-first (2026-12): one sentence that tells the building
// manager whether tonight is fine, and if not, exactly what is wrong. Everything
// else on the page is detail underneath this answer.
//
// `buildClientStatus` is pure so the live page and /dev/client harness share it.
import { CircleCheck, TriangleAlert, Clock, MoonStar, MapPin } from 'lucide-react'
import { formatShiftTime } from '../lib/clientStats.js'

/** Grace before a missing clock-in is shown to the client as a problem. */
const CLOCK_IN_GRACE_MIN = 10

const minsBetween = (a, b) => Math.max(0, Math.round((b - a) / 60000))

function ago(mins) {
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h}h ${m}m ago` : `${h}h ago`
}

/**
 * @param {object} p
 * @param {boolean} p.isToday
 * @param {{start: Date, end: Date}|null} p.bounds   scheduled shift window, null when closed
 * @param {string} p.startLabel  e.g. "11:00 AM"
 * @param {Array}  p.guardShifts rows from useClientSiteData
 * @param {Date|null} p.lastPatrolScanAt
 * @param {number} p.patrolIntervalMinutes  sites.patrol_interval_minutes (default 120)
 * @param {number} p.rounds
 * @param {Date}   p.now
 * @returns {{tone: 'ok'|'warn'|'bad'|'idle', title: string, detail: string}}
 */
export function buildClientStatus({
  isToday, bounds, startLabel, guardShifts = [], lastPatrolScanAt, patrolIntervalMinutes = 120, rounds = 0, now = new Date(),
}) {
  const onShift = guardShifts.filter((g) => g.onShift)
  const names = onShift.map((g) => g.guardName.split(/\s+/)[0]).join(' and ')
  const roundsText = `${rounds} patrol round${rounds === 1 ? '' : 's'} done`

  if (!isToday) {
    return {
      tone: 'idle',
      title: guardShifts.length ? `${guardShifts.length} guard${guardShifts.length === 1 ? '' : 's'} worked this day` : 'No guard worked this day',
      detail: roundsText,
    }
  }
  if (!bounds) {
    return onShift.length
      ? { tone: 'ok', title: `${names} ${onShift.length > 1 ? 'are' : 'is'} on site`, detail: `No shift was scheduled today · ${roundsText}` }
      : { tone: 'idle', title: 'No shift scheduled today', detail: 'Your site has no guard hours today.' }
  }
  if (now < bounds.start && !onShift.length) {
    return { tone: 'idle', title: `Shift starts at ${startLabel}`, detail: 'You will see the guard here as soon as they clock in.' }
  }
  if (now > bounds.end && !onShift.length) {
    return { tone: guardShifts.length ? 'ok' : 'bad', title: guardShifts.length ? 'Today’s shift is finished' : 'No guard clocked in today', detail: roundsText }
  }
  if (!onShift.length) {
    const late = minsBetween(bounds.start, now)
    return late >= CLOCK_IN_GRACE_MIN
      ? { tone: 'bad', title: 'No guard has clocked in yet', detail: `The shift started at ${startLabel}, ${ago(late)}. Your security provider sees this too.` }
      : { tone: 'idle', title: 'Waiting for the guard to clock in', detail: `Shift started at ${startLabel}.` }
  }

  const clockedInAt = onShift
    .map((g) => new Date(g.isAdjusted ? g.clockInAt : g.signedInAt || g.clockInAt))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a - b)[0]
  const sinceCheck = lastPatrolScanAt ? minsBetween(lastPatrolScanAt, now) : clockedInAt ? minsBetween(clockedInAt, now) : 0
  if (sinceCheck > patrolIntervalMinutes) {
    return {
      tone: 'warn',
      title: lastPatrolScanAt ? `No patrol check for ${ago(sinceCheck).replace(' ago', '')}` : 'No patrol check yet this shift',
      detail: `${names} ${onShift.length > 1 ? 'are' : 'is'} clocked in, but no checkpoint has been scanned ${lastPatrolScanAt ? `since ${formatShiftTime(lastPatrolScanAt)}` : 'since clock-in'}. Your site expects one every ${patrolIntervalMinutes} min.`,
    }
  }
  return {
    tone: 'ok',
    title: `All good — ${names} ${onShift.length > 1 ? 'are' : 'is'} on site`,
    detail: `${lastPatrolScanAt ? `Last patrol check ${ago(sinceCheck)}` : 'Clocked in'} · ${roundsText}`,
  }
}

const TONE = {
  ok: { wrap: 'border-accent-green/30 bg-accent-green/10', icon: CircleCheck, iconCls: 'bg-accent-green/20 text-accent-green' },
  warn: { wrap: 'border-[#E8A33D]/40 bg-[#E8A33D]/10', icon: Clock, iconCls: 'bg-[#E8A33D]/20 text-[#B7791F]' },
  bad: { wrap: 'border-accent-red/40 bg-accent-red/10', icon: TriangleAlert, iconCls: 'bg-accent-red/20 text-accent-red' },
  idle: { wrap: 'border-[color:var(--hairline-strong)] bg-surface', icon: MoonStar, iconCls: 'bg-white/[0.06] text-ink-2' },
}

/**
 * @param {object} p
 * @param {{tone, title, detail}} p.status   from buildClientStatus
 * @param {Array<{name: string}>} p.missed  patrol checkpoints with no scan yet on this date
 * @param {Array} p.guardShifts
 */
export default function ClientStatusHero({ status, missed = [], guardShifts = [] }) {
  const t = TONE[status.tone] || TONE.idle
  const Icon = t.icon
  return (
    <section className={`mb-6 rounded-[24px] border p-5 sm:p-6 ${t.wrap}`} aria-live="polite">
      <div className="flex items-start gap-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${t.iconCls}`}>
          <Icon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">{status.title}</h2>
          <p className="mt-1 text-sm text-ink-2">{status.detail}</p>
        </div>
      </div>

      {(missed.length > 0 || guardShifts.length > 0) && (
        <div className="mt-4 grid gap-3 border-t border-[color:var(--hairline)] pt-4 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-2">Clock-ins</p>
            {guardShifts.length ? (
              <ul className="mt-1.5 space-y-1">
                {guardShifts.map((gs) => (
                  <li key={gs.guardId} className="flex items-center gap-2 text-sm text-ink">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${gs.onShift ? 'bg-accent-green' : 'bg-ink-3'}`} />
                    <span className="truncate font-semibold">{gs.guardName}</span>
                    <span className="shrink-0 text-ink-2">
                      {formatShiftTime(new Date(gs.isAdjusted ? gs.clockInAt : gs.signedInAt || gs.clockInAt))}
                      {gs.onShift ? ' · on shift' : gs.clockOutAt ? ` – ${formatShiftTime(new Date(gs.clockOutAt))}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-sm text-ink-2">No one has clocked in on this date.</p>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-2">Not checked yet</p>
            {missed.length ? (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {missed.slice(0, 8).map((cp) => (
                  <li key={cp.id} className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-ink">
                    <MapPin className="h-3 w-3 text-ink-2" /> {cp.name}
                  </li>
                ))}
                {missed.length > 8 && <li className="px-1 py-1 text-xs text-ink-2">+{missed.length - 8} more</li>}
              </ul>
            ) : (
              <p className="mt-1.5 text-sm text-ink-2">Every patrol checkpoint has been scanned.</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
