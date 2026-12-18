// Deterministic natural-language date-range parser for the ops assistant.
// Turns "yesterday", "this week", "last 7 days", "June", "last month" into an
// explicit { start, end, label } with ISO timestamps. No LLM — pure date math.
// The owner operates in America/Toronto; ranges and formatting use that zone.

export const TZ = 'America/Toronto'

// All calendar math happens in TZ, not the host's local zone, so the same code
// gives the same answer in a browser anywhere and in a UTC edge function.
const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric',
})

function zonedParts(ts) {
  const p = {}
  for (const { type, value } of partsFmt.formatToParts(new Date(ts))) p[type] = value
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second }
}

// Offset (ms) of TZ from UTC at instant ts.
function tzOffset(ts) {
  const p = zonedParts(ts)
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ts / 1000) * 1000
}

/** The instant of local midnight in TZ for calendar date y-m-d (m is 1-based; overflow ok). */
export function zonedMidnight(y, m, d) {
  const guess = Date.UTC(y, m - 1, d)
  let ts = guess - tzOffset(guess)
  ts = guess - tzOffset(ts) // second pass settles DST transitions
  return new Date(ts)
}

function startOfDay(d) {
  const p = zonedParts(d.getTime())
  return zonedMidnight(p.y, p.m, p.d)
}

function addDays(d, n) {
  const p = zonedParts(d.getTime())
  return zonedMidnight(p.y, p.m, p.d + n)
}

// Monday-based week start, in TZ.
function startOfWeek(d) {
  const p = zonedParts(d.getTime())
  const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()
  return zonedMidnight(p.y, p.m, p.d - ((dow + 6) % 7))
}

function ymOf(d) {
  const p = zonedParts(d.getTime())
  return { year: p.y, month: p.m - 1 } // month 0-based like Date#getMonth
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

/**
 * Parse a relative/absolute range out of free text.
 * Returns { start: ISO, end: ISO, label } or null when nothing matches.
 */
export function parseRange(text, now = new Date()) {
  const t = ` ${text.toLowerCase()} `
  const end = new Date(now)

  const range = (start, endAt, label) => ({
    start: start.toISOString(),
    end: endAt.toISOString(),
    label,
  })

  // "last 7 days" / "past 30 days" / "last 24 hours"
  const nDays = t.match(/\b(?:last|past)\s+(\d{1,3})\s+day/)
  if (nDays) {
    const n = Math.min(365, parseInt(nDays[1], 10))
    return range(new Date(now.getTime() - n * 86400000), end, `last ${n} days`)
  }
  const nHours = t.match(/\b(?:last|past)\s+(\d{1,3})\s+hour/)
  if (nHours) {
    const n = Math.min(168, parseInt(nHours[1], 10))
    return range(new Date(now.getTime() - n * 3600000), end, `last ${n} hours`)
  }

  if (/\btoday\b/.test(t)) return range(startOfDay(now), end, 'today')
  if (/\byesterday\b/.test(t)) return range(addDays(now, -1), startOfDay(now), 'yesterday')
  if (/\b(this week|so far this week)\b/.test(t)) return range(startOfWeek(now), end, 'this week')
  if (/\b(last week|past week|previous week)\b/.test(t)) {
    const thisWeek = startOfWeek(now)
    return range(addDays(thisWeek, -7), thisWeek, 'last week')
  }
  if (/\b(last 14|biweekly|two weeks|last two weeks|fortnight)\b/.test(t)) {
    return range(new Date(now.getTime() - 14 * 86400000), end, 'last 14 days')
  }
  const { year: nowY, month: nowM } = ymOf(now)
  if (/\bthis month\b/.test(t)) return range(zonedMidnight(nowY, nowM + 1, 1), end, 'this month')
  if (/\blast month\b/.test(t)) {
    return range(zonedMidnight(nowY, nowM, 1), zonedMidnight(nowY, nowM + 1, 1), 'last month')
  }
  if (/\bthis year\b/.test(t)) return range(zonedMidnight(nowY, 1, 1), end, 'this year')

  // A bare month name → that month in the current year (or last year if future).
  for (let i = 0; i < MONTHS.length; i += 1) {
    const re = new RegExp(`\\b${MONTHS[i]}\\b`)
    if (re.test(t)) {
      let year = nowY
      if (i > nowM) year -= 1 // "June" in March → last June
      const s = zonedMidnight(year, i + 1, 1)
      const e = zonedMidnight(year, i + 2, 1)
      return range(s, e, MONTHS[i][0].toUpperCase() + MONTHS[i].slice(1) + ` ${year}`)
    }
  }

  return null
}

export function fmtTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-CA', {
    timeZone: TZ, hour: 'numeric', minute: '2-digit',
  })
}

export function fmtDateTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-CA', {
    timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

export function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-CA', {
    timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric',
  })
}

export function fmtHoursMinutes(totalMinutes) {
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}
