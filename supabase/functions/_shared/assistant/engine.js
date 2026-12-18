// Ops-assistant orchestrator, shared by the web Assistant page and the
// Telegram bot. createAssistant(ctx).ask(text) matches an intent, fills its slots
// (date range + guard/site resolved from the text), runs the deterministic
// query, and returns a templated reply. When a required slot is missing or
// ambiguous it returns { needs, pending } so the chat UI can ask a follow-up —
// that's the whole "conversation" without any LLM.
// ctx = { db, role, siteIds } — see data.js. Nothing here imports a client, so
// the same file runs under Vite and Deno.
import intents from './intents.js'
import { matchIntent } from './match.js'
import { parseRange } from './dates.js'
import { findGuardsInText, findSitesInText, resolveGuardByName } from './entities.js'
import { listSites } from './data.js'

export const ADMIN_SUGGESTIONS = [
  "Who's on shift right now?",
  'Hours for a guard this week',
  'Incident reports this week',
  'Daily report',
]

export const CLIENT_SUGGESTIONS = [
  "Who's on shift right now?",
  'Daily report',
  'Incident reports this week',
  'Schedule this week',
]

export const SUGGESTIONS = [
  "Who's on shift right now?",
  'Hours for a guard this week',
  'Schedule this week',
  'List my sites',
]

const ADMIN_CAPABILITIES = [
  'I answer straight from your live data — no guessing. Try:',
  '• Who’s on shift right now (with clock-in times)',
  '• Hours for a guard — e.g. “hours for Raj this week”',
  '• Clock punches for a guard — e.g. “when did Amit clock in today”',
  '• Schedule — e.g. “schedule this week”',
  '• Patrol activity — e.g. “missed checkpoints at Downtown last 7 days”',
  '• Daily report — e.g. “report for Downtown yesterday”',
  '• Incidents — e.g. “incident reports this week”',
  '• Your sites — “list my sites”',
].join('\n')

const CLIENT_CAPABILITIES = [
  'I answer straight from your site’s live data. Try:',
  '• Who’s on shift right now',
  '• Daily report — e.g. “report for yesterday”',
  '• Incidents — e.g. “incident reports this week”',
  '• Schedule — e.g. “schedule this week”',
  '• Patrol activity — e.g. “patrol activity last 7 days”',
].join('\n')

function needResponse(intent, slots, need) {
  return {
    reply: need.prompt,
    needs: need,
    options: need.options || [],
    pending: { intentId: intent.id, slots, need },
  }
}

/**
 * Build an assistant bound to one caller.
 * @param {{ db, role: 'admin'|'super_admin'|'client', siteIds: string[]|null }} ctx
 */
export function createAssistant(ctx) {
  const role = ctx.role || 'admin'
  const allowed = intents.filter((i) => (i.roles || ['admin', 'super_admin']).includes(role))
  const byId = (id) => allowed.find((i) => i.id === id)
  const CAPABILITIES = role === 'client' ? CLIENT_CAPABILITIES : ADMIN_CAPABILITIES

  async function resolveGuardSlot(text, slots) {
    if (slots.guard) return { guard: slots.guard }
    const matches = await findGuardsInText(ctx, text)
    if (matches.length === 1) return { guard: matches[0] }
    if (matches.length === 0) return { need: { slot: 'guard', prompt: 'Which guard? Type their name.' } }
    return { need: { slot: 'guard', prompt: 'I found a few guards — which one?', options: matches.map((m) => m.name) } }
  }

  async function resolveSiteSlot(text, slots) {
    if (slots.site) return { site: slots.site }
    const matches = await findSitesInText(ctx, text)
    if (matches.length === 1) return { site: matches[0] }
    if (matches.length === 0) {
      // A user with exactly one site (every client) never has to name it.
      const all = await listSites(ctx)
      if (all.length === 1) return { site: all[0], implicit: true }
      return {
        need: {
          slot: 'site',
          prompt: 'Which site?',
          options: all.length <= 8 ? all.map((x) => x.name) : [],
        },
      }
    }
    return { need: { slot: 'site', prompt: 'Which site?', options: matches.map((m) => m.name) } }
  }

  async function fulfil(intent, text, prefill) {
    const slots = { ...prefill }

    // Date range: keep an already-resolved one (from a follow-up), else parse the
    // text, else fall back to the intent's default.
    if (!slots.range) {
      slots.range = parseRange(text) || (intent.defaultRange ? parseRange(intent.defaultRange) : null)
    }

    const wants = new Set([...(intent.needs || []), ...(intent.optional || [])])

    if (wants.has('guard') && !slots.guard) {
      const g = await resolveGuardSlot(text, slots)
      if (g.guard) slots.guard = g.guard
      else if (g.need && (intent.needs || []).includes('guard')) return needResponse(intent, slots, g.need)
    }

    if (wants.has('site') && !slots.site) {
      const s = await resolveSiteSlot(text, slots)
      // An implicit single site only fills a required slot; as an optional
      // filter it would just repeat the obvious in the reply.
      if (s.site && !(s.implicit && !(intent.needs || []).includes('site'))) slots.site = s.site
      else if (s.need && (intent.needs || []).includes('site')) return needResponse(intent, slots, s.need)
    }

    const result = await intent.run(ctx, slots)
    return {
      reply: intent.render(result, slots),
      intent: intent.id,
      attachments: intent.attachments ? intent.attachments(result, slots) : [],
    }
  }

  async function completePending(pending, text) {
    const intent = byId(pending.intentId)
    if (!intent) return { reply: CAPABILITIES }
    const slots = { ...pending.slots }

    if (pending.need.slot === 'guard') {
      const matches = await resolveGuardByName(ctx, text)
      if (matches.length === 1) slots.guard = matches[0]
      else if (matches.length === 0) {
        return needResponse(intent, slots, { slot: 'guard', prompt: `No guard named “${text}”. Type the name again.` })
      } else {
        return needResponse(intent, slots, { slot: 'guard', prompt: 'Still a few matches — which one?', options: matches.map((m) => m.name) })
      }
    } else if (pending.need.slot === 'site') {
      const matches = await findSitesInText(ctx, text)
      if (matches.length === 1) slots.site = matches[0]
      else if (matches.length === 0) {
        return needResponse(intent, slots, { slot: 'site', prompt: `No site named “${text}”. Type the name again.` })
      } else {
        return needResponse(intent, slots, { slot: 'site', prompt: 'Which site?', options: matches.map((m) => m.name) })
      }
    }

    return fulfil(intent, text, slots)
  }

  /**
   * @param {string} text  the user's message
   * @param {object|null} pending  a prior { intentId, slots, need } when answering a follow-up
   * @returns {{ reply, intent?, attachments?, needs?, options?, pending?, fallback? }}
   */
  async function ask(text, pending = null) {
    const trimmed = (text || '').trim()
    if (!trimmed) return { reply: CAPABILITIES }
    try {
      if (pending) return await completePending(pending, trimmed)
      if (/^(help|hi|hello|hey|menu|what can you do\??)$/i.test(trimmed)) {
        return { reply: CAPABILITIES }
      }
      const m = matchIntent(trimmed, allowed)
      if (!m) {
        // Say plainly when the question is one this role can't ask, rather
        // than pretending not to understand it.
        const any = matchIntent(trimmed, intents)
        if (any && role === 'client') {
          return { reply: `Guard hours and clock punches are only available to your security company.\n\n${CAPABILITIES}`, fallback: true }
        }
        return { reply: `I didn’t quite catch that.\n\n${CAPABILITIES}`, fallback: true }
      }
      return await fulfil(m.intent, trimmed, {})
    } catch (err) {
      return { reply: `Something went wrong reading your data: ${err.message}` }
    }
  }

  return { ask, capabilities: CAPABILITIES }
}
