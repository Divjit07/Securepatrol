// Intent catalogue for the ops assistant. Each intent declares example phrasings
// (for the matcher), which entities it needs, a default date range, the query it
// runs, and a template that turns the result into plain English. No LLM: the
// template only formats numbers the database already computed.
//
// run(ctx, slots) gets the caller's ctx (see data.js). `roles` limits who may
// use an intent; omitted = admins only. Clients never get hours or raw clock
// punches (payroll data) — the same split the client portal makes.
const ADMINS = ['admin', 'super_admin']
const EVERYONE = ['admin', 'super_admin', 'client']
import {
  getOnShiftNow, listSites, getHours, getClockEvents, getSchedule, getPatrolActivity,
  getIncidents, getSiteSummary,
} from './data.js'
import { fmtTime, fmtDate, fmtDateTime, fmtHoursMinutes } from './dates.js'

const intents = [
  {
    id: 'on_shift_now',
    examples: [
      'who is on shift', 'who is working now', 'who is clocked in', 'who is on duty',
      'anyone on shift', 'guards on shift', 'who is currently working',
      'who is on shift right now and when did they clock in', 'is anyone working',
      'who is on duty now',
    ],
    keywords: ['onshift'],
    needs: [],
    roles: EVERYONE,
    async run(ctx) { return getOnShiftNow(ctx) },
    render(r) {
      const lines = []
      if (!r.on_shift.length) {
        lines.push('No one is clocked in right now.')
      } else {
        lines.push(`On shift right now (${r.on_shift.length}):`)
        for (const g of r.on_shift) {
          lines.push(`• ${g.guard}${g.site ? ` — ${g.site}` : ''} · clocked in ${fmtTime(g.clocked_in_at)}`)
        }
      }
      if (r.recently_clocked_out.length) {
        lines.push('')
        lines.push('Recently clocked out:')
        for (const g of r.recently_clocked_out.slice(0, 6)) {
          lines.push(`• ${g.guard}${g.site ? ` — ${g.site}` : ''} · out ${fmtTime(g.clocked_out_at)}${g.note ? ` (note: ${g.note})` : ''}`)
        }
      }
      return lines.join('\n')
    },
  },

  {
    id: 'guard_hours',
    examples: [
      'how many hours did guard work', 'hours for guard this week', 'time worked by guard',
      'guard hours this week', 'total hours guard', 'how much did guard work',
    ],
    keywords: ['hours'],
    needs: ['guard'],
    defaultRange: 'this week',
    roles: ADMINS,
    async run(ctx, { guard, range }) { return getHours(ctx, guard.id, range.start, range.end) },
    render(r, { guard, range }) {
      if (!r.sessions.length) return `${guard.name} has no clock punches ${range.label}.`
      const lines = [`${guard.name} — ${fmtHoursMinutes(r.total_minutes)} ${range.label} (${r.sessions.length} session${r.sessions.length === 1 ? '' : 's'}):`]
      for (const s of r.sessions) {
        lines.push(
          s.clock_out
            ? `• ${fmtDate(s.clock_in)}: ${fmtTime(s.clock_in)} → ${fmtTime(s.clock_out)} (${fmtHoursMinutes(s.minutes)})`
            : `• ${fmtDate(s.clock_in)}: ${fmtTime(s.clock_in)} → still on the clock`,
        )
      }
      if (r.open) lines.push('An open session isn’t counted in the total until clock-out.')
      return lines.join('\n')
    },
  },

  {
    id: 'clock_events',
    examples: [
      'clock events for guard', 'when did guard clock in', 'guard clock in and out times',
      'clock punches for guard today', 'what time did guard clock in', 'guard punches',
      'last 10 clock outs for guard', 'last clock ins for guard', 'give me clock outs for guard',
      'recent punches for guard', 'guard last clock out', 'last 10 punches for guard',
    ],
    keywords: ['clock'],
    needs: ['guard'],
    defaultRange: 'last 7 days',
    roles: ADMINS,
    async run(ctx, { guard, range }) { return getClockEvents(ctx, guard.id, range.start, range.end) },
    render(r, { guard, range }) {
      if (!r.length) return `${guard.name} has no clock punches ${range.label}.`
      const lines = [`${guard.name} — clock punches (${range.label}):`]
      for (const e of r.slice(0, 12)) {
        lines.push(`• ${e.type === 'clock_in' ? 'Clock in ' : 'Clock out'} · ${fmtDateTime(e.at)}${e.by_admin ? ' (by admin)' : ''}${e.note ? ` — ${e.note}` : ''}`)
      }
      if (r.length > 12) lines.push(`…and ${r.length - 12} more.`)
      return lines.join('\n')
    },
  },

  {
    id: 'schedule',
    examples: [
      'what is on the schedule this week', 'schedule for this week', 'who is scheduled',
      'shifts this week', 'roster for this week', 'upcoming shifts', 'schedule for guard',
      'when does guard shift end', 'what time does guard finish', 'when does guard shift start',
      'when is guard next shift', 'when does guard finish today',
    ],
    keywords: ['schedule', 'shift', 'end'],
    needs: [],
    optional: ['guard', 'site'],
    defaultRange: 'this week',
    roles: EVERYONE,
    async run(ctx, { range, guard, site }) {
      return getSchedule(ctx, { startISO: range.start, endISO: range.end, guardId: guard?.id, siteId: site?.id })
    },
    render(r, { range, guard, site }) {
      const scope = guard ? ` for ${guard.name}` : site ? ` at ${site.name}` : ''
      if (!r.length) return `No published shifts${scope} ${range.label}.`
      const lines = [`Published shifts${scope} ${range.label} (${r.length}):`]
      for (const s of r.slice(0, 40)) {
        lines.push(`• ${fmtDate(s.starts_at)} ${fmtTime(s.starts_at)}–${fmtTime(s.ends_at)}${s.guard ? ` · ${s.guard}` : ' · unassigned'}${s.site ? ` · ${s.site}` : ''}`)
      }
      if (r.length > 40) lines.push(`…and ${r.length - 40} more.`)
      return lines.join('\n')
    },
  },

  {
    id: 'patrol_activity',
    examples: [
      'patrol activity at site', 'missed checkpoints at site', 'gps rejects at site',
      'checkpoint misses', 'how many patrols at site', 'checkpoint activity for site',
    ],
    keywords: ['patrol', 'checkpoint', 'missed', 'reject'],
    needs: ['site'],
    defaultRange: 'last 7 days',
    roles: EVERYONE,
    async run(ctx, { site, range }) { return getPatrolActivity(ctx, site.id, range.start, range.end) },
    render(r, { site, range }) {
      const lines = [`Patrol activity — ${site.name}, ${range.label}:`]
      const totalPass = r.checkpoints.reduce((n, c) => n + c.pass_scans, 0)
      lines.push(`• ${totalPass} passing checkpoint scan${totalPass === 1 ? '' : 's'} across ${r.checkpoints.length} checkpoint${r.checkpoints.length === 1 ? '' : 's'}.`)
      lines.push(`• ${r.gps_rejects} GPS-rejected scan${r.gps_rejects === 1 ? '' : 's'}.`)
      if (r.misses.length) {
        lines.push(`• ${r.misses.length} recorded miss${r.misses.length === 1 ? '' : 'es'}:`)
        for (const m of r.misses.slice(0, 10)) {
          lines.push(`   – ${m.guard} missed ${m.checkpoint} · ${fmtDateTime(m.at)}`)
        }
      } else {
        lines.push('• No recorded checkpoint misses.')
      }
      return lines.join('\n')
    },
  },

  {
    id: 'list_sites',
    examples: ['list my sites', 'what sites do i have', 'show my sites', 'my locations', 'which sites'],
    keywords: ['sites'],
    needs: [],
    roles: EVERYONE,
    async run(ctx) { return listSites(ctx) },
    render(r) {
      if (!r.length) return 'You don’t have any sites yet.'
      return [`Your sites (${r.length}):`, ...r.map((s) => `• ${s.name}`)].join('\n')
    },
  },

  {
    id: 'incidents',
    examples: [
      'incident reports', 'recent incidents', 'any incidents today', 'incidents at site',
      'show incident photos', 'incident pictures', 'what incidents happened', 'latest incident report',
    ],
    keywords: ['incident', 'photo'],
    needs: [],
    optional: ['site'],
    roles: EVERYONE,
    defaultRange: 'last 7 days',
    async run(ctx, { range, site }) {
      return getIncidents(ctx, { startISO: range.start, endISO: range.end, siteId: site?.id })
    },
    render(r, { range, site }) {
      const scope = site ? ` at ${site.name}` : ''
      if (!r.length) return `No incident reports${scope} ${range.label}.`
      const lines = [`Incident reports${scope}, ${range.label} (${r.length}${r.length === 10 ? ', newest shown' : ''}):`]
      for (const i of r) {
        const desc = i.description.length > 160 ? `${i.description.slice(0, 157)}…` : i.description
        const photos = i.attachments.filter((a) => a.kind === 'image').length
        const meta = [i.site, i.guard, photos ? `${photos} photo${photos === 1 ? '' : 's'}` : null, i.reviewed ? null : 'pending review']
          .filter(Boolean).join(' · ')
        lines.push(`• ${fmtDateTime(i.at)}${meta ? ` — ${meta}` : ''}`)
        lines.push(`   ${desc}`)
      }
      return lines.join('\n')
    },
    // Images the chat surface can show next to the text (newest first).
    attachments(r) {
      const out = []
      for (const i of r) {
        for (const a of i.attachments) {
          if (a.kind === 'image') out.push({ path: a.path, caption: `${fmtDateTime(i.at)}${i.site ? ` · ${i.site}` : ''}` })
        }
      }
      return out
    },
  },

  {
    id: 'site_report',
    examples: [
      'daily report', 'report for site', 'site report', 'summary for site', 'how did last night go',
      'give me a report', 'operations summary', 'send me the report', 'shift report', 'overnight report',
    ],
    keywords: ['report', 'summary'],
    needs: ['site'],
    roles: EVERYONE,
    defaultRange: 'last 24 hours',
    async run(ctx, { site, range }) {
      const data = await getSiteSummary(ctx, site.id, range.start, range.end)
      return { role: ctx.role, data }
    },
    render({ role, data: d }, { site, range }) {
      if (!d) return `No data for ${site.name} ${range.label}.`
      if (role === 'client') {
        const cov = d.coverage || {}
        const cp = d.checkpoints || {}
        const staffing = {
          fully_staffed: 'All scheduled shifts were staffed.',
          gaps_under_review: 'Some coverage gaps are under review by management.',
          no_shifts_scheduled: 'No shifts were scheduled in this window.',
        }[d.staffing] || ''
        const lines = [`${d.site_name || site.name} — ${range.label}:`]
        lines.push(`• Coverage: ${cov.shifts_covered || 0} of ${cov.shifts_scheduled || 0} scheduled shift${(cov.shifts_scheduled || 0) === 1 ? '' : 's'} staffed.`)
        lines.push(`• Patrols: ${cp.confirmed_visits || 0} confirmed checkpoint visit${(cp.confirmed_visits || 0) === 1 ? '' : 's'} across ${cp.total || 0} checkpoint${(cp.total || 0) === 1 ? '' : 's'}.`)
        if ((d.reviewed_delays || 0) > 0) lines.push(`• ${d.reviewed_delays} delay${d.reviewed_delays === 1 ? '' : 's'} noted, all reviewed by management.`)
        if (staffing) lines.push(staffing)
        return lines.join('\n')
      }
      const lines = [`${d.site?.name || site.name} — ${range.label}:`]
      const shifts = d.shifts || []
      if (shifts.length) {
        const worked = shifts.filter((x) => x.clock_in_at).length
        const late = shifts.filter((x) => (x.late_minutes || 0) > 0).length
        const noShow = shifts.filter((x) => x.no_show).length
        lines.push(`• Coverage: ${shifts.length} shift${shifts.length === 1 ? '' : 's'}, ${worked} worked, ${late} late, ${noShow} no-show${noShow === 1 ? '' : 's'}.`)
        for (const x of shifts.slice(0, 12)) {
          if (x.no_show) { lines.push(`   – ${x.guard || 'Unassigned'}: no-show`); continue }
          if (!x.clock_in_at) { lines.push(`   – ${x.guard || 'Unassigned'}: starts ${fmtTime(x.starts_at)}`); continue }
          const out = x.clock_out_at ? fmtTime(x.clock_out_at) : (x.missing_clock_out ? 'no clock-out' : 'on shift')
          lines.push(`   – ${x.guard}: ${fmtTime(x.clock_in_at)} → ${out}${(x.late_minutes || 0) > 0 ? ` (late ${x.late_minutes}m)` : ''}`)
        }
      } else {
        lines.push('• No published shifts in this window.')
      }
      const cp = d.checkpoints || {}
      lines.push(`• Patrols: ${cp.pass_scans || 0} scan${(cp.pass_scans || 0) === 1 ? '' : 's'}, ${cp.gps_rejects || 0} GPS reject${(cp.gps_rejects || 0) === 1 ? '' : 's'}.`)
      const misses = d.misses || []
      if (misses.length) {
        lines.push(`• Missed checkpoints: ${misses.length}.`)
        for (const m of misses.slice(0, 8)) lines.push(`   – ${m.guard} missed ${m.checkpoint} · ${fmtTime(m.window_start)}`)
      }
      const a = d.alerts || {}
      if ((a.total || 0) > 0) lines.push(`• Alerts: ${a.total} (${a.unacknowledged || 0} unacknowledged).`)
      const inc = d.incidents || {}
      lines.push(`• Incidents: ${inc.total || 0}.`)
      return lines.join('\n')
    },
  },
]

export default intents
