// Entity extraction for the ops assistant: figure out which guard or site a
// question is about by matching real names from the database against the text.
// Deterministic — a name either appears (whole name or a name-part token) or it
// doesn't. Ambiguity (two "Raj"s) is surfaced so the UI can ask which one.
import { listSites } from './data.js'

// Short-lived caches so a single conversation doesn't refetch the roster each
// turn. Keyed by ctx object (WeakMap), so two bot users never share a cache.
const TTL = 60_000
const caches = new WeakMap()

function cacheFor(ctx) {
  let c = caches.get(ctx)
  if (!c) {
    c = { guards: null, guardsAt: 0, sites: null, sitesAt: 0 }
    caches.set(ctx, c)
  }
  return c
}

async function loadGuards(ctx) {
  const c = cacheFor(ctx)
  if (c.guards && Date.now() - c.guardsAt < TTL) return c.guards
  let q = ctx.db.from('guards').select('id, name, active, site_id, sites(name)')
  if (ctx.siteIds) q = q.in('site_id', ctx.siteIds)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  c.guards = data || []
  c.guardsAt = Date.now()
  return c.guards
}

async function loadSites(ctx) {
  const c = cacheFor(ctx)
  if (c.sites && Date.now() - c.sitesAt < TTL) return c.sites
  c.sites = await listSites(ctx)
  c.sitesAt = Date.now()
  return c.sites
}

function normalize(text) {
  return ` ${text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ')} `
}

// Common words that happen to appear in text — never treat these as a name part.
const NAME_STOPWORDS = new Set([
  'the', 'and', 'for', 'was', 'were', 'did', 'has', 'have', 'how', 'many',
  'hours', 'work', 'worked', 'shift', 'shifts', 'clock', 'clocked', 'schedule',
  'week', 'today', 'yesterday', 'site', 'sites', 'guard', 'guards', 'now',
])

/**
 * Find guards referenced in the text. Matches the full name as a substring, or
 * any name-part (≥3 chars, first/last name) as a whole token.
 * Returns [{ id, name, active, site }] — 0, 1, or several.
 */
export async function findGuardsInText(ctx, text) {
  const guards = await loadGuards(ctx)
  const hay = normalize(text)
  const hits = new Map()

  for (const g of guards) {
    const full = normalize(g.name).trim()
    if (full && hay.includes(` ${full} `)) {
      hits.set(g.id, g)
      continue
    }
    for (const part of full.split(' ')) {
      if (part.length >= 3 && !NAME_STOPWORDS.has(part) && hay.includes(` ${part} `)) {
        hits.set(g.id, g)
        break
      }
    }
  }
  return [...hits.values()].map((g) => ({
    id: g.id, name: g.name, active: g.active, site: g.sites?.name || null,
  }))
}

/** Resolve a guard from a bare answer like "Raj Singh" (follow-up to "which one?"). */
export async function resolveGuardByName(ctx, name) {
  const guards = await loadGuards(ctx)
  const q = normalize(name).trim()
  if (!q) return []
  const exact = guards.filter((g) => normalize(g.name).trim() === q)
  if (exact.length) return exact.map((g) => ({ id: g.id, name: g.name, active: g.active, site: g.sites?.name || null }))
  return (await findGuardsInText(ctx, name))
}

/** Find sites referenced in the text (full name or a distinctive token). */
export async function findSitesInText(ctx, text) {
  const sites = await loadSites(ctx)
  const hay = normalize(text)
  const hits = new Map()
  for (const s of sites) {
    const full = normalize(s.name).trim()
    if (!full) continue
    if (hay.includes(` ${full} `)) {
      hits.set(s.id, s)
      continue
    }
    for (const part of full.split(' ')) {
      if (part.length >= 4 && !NAME_STOPWORDS.has(part) && hay.includes(` ${part} `)) {
        hits.set(s.id, s)
        break
      }
    }
  }
  return [...hits.values()].map((s) => ({ id: s.id, name: s.name }))
}
