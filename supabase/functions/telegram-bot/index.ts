// Kronus Telegram bot — webhook receiver. Zero-cost: Telegram's Bot API is free
// and every answer comes from the same deterministic assistant as the web
// Assistant page (supabase/functions/_shared/assistant). No LLM.
//
// Who can use it: linked admins, super admins and clients, in a private chat.
// Guards can't link: clock-in/out stays in the app behind the geofence/NFC
// checks, since a chat message proves nothing about where the guard stands.
//
// Security model: this function runs with the service-role key, so RLS does
// NOT apply. Every query is scoped by ctx.siteIds (computed below from the
// linked profile), clients get only client intents, and client incident
// queries are limited to reviewed reports — mirroring the portal's RLS.
//
// Env: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET (also passed to setWebhook as
// secret_token), plus the usual SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.
// Deploy with verify_jwt = false (Telegram sends no Supabase JWT); the secret
// header check below is the auth.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createAssistant, ADMIN_SUGGESTIONS, CLIENT_SUGGESTIONS } from '../_shared/assistant/engine.js'

const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
const WEBHOOK_SECRET = Deno.env.get('TELEGRAM_WEBHOOK_SECRET') || ''
const APP_URL = Deno.env.get('KRONUS_APP_URL') || 'https://kronus.space'
const PHOTO_BUCKET = 'incident-photos'
const MAX_PHOTOS = 5
const TG_TEXT_LIMIT = 4000 // Telegram caps at 4096; leave headroom

const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
)

// ---------------------------------------------------------------------------
// Telegram API helpers
// ---------------------------------------------------------------------------
// deno-lint-ignore no-explicit-any
async function tg(method: string, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!json.ok) console.error(`telegram ${method} failed`, json.description || res.status)
  return json
}

function chunk(text: string): string[] {
  if (text.length <= TG_TEXT_LIMIT) return [text]
  const out: string[] = []
  let buf = ''
  for (const line of text.split('\n')) {
    if ((buf + '\n' + line).length > TG_TEXT_LIMIT) {
      if (buf) out.push(buf)
      buf = line.slice(0, TG_TEXT_LIMIT)
    } else {
      buf = buf ? `${buf}\n${line}` : line
    }
  }
  if (buf) out.push(buf)
  return out
}

type Keyboard = Record<string, unknown> | undefined

// Plain text only (no parse_mode): guard/site names and incident text come
// from users, and plain text can't be broken or abused by markup.
async function send(chatId: number, text: string, keyboard?: Keyboard) {
  const parts = chunk(text)
  for (let i = 0; i < parts.length; i += 1) {
    const last = i === parts.length - 1
    await tg('sendMessage', {
      chat_id: chatId,
      text: parts[i],
      disable_web_page_preview: true,
      ...(last && keyboard ? { reply_markup: keyboard } : {}),
    })
  }
}

// Follow-up choices ("Which site?") as inline buttons. callback_data is capped
// at 64 bytes, so buttons carry an index into pending.need.options.
function optionsKeyboard(options: string[]): Keyboard {
  if (!options?.length) return undefined
  return {
    inline_keyboard: options.slice(0, 12).map((label, i) => [{ text: label.slice(0, 60), callback_data: `opt:${i}` }]),
  }
}

// Persistent reply keyboard with the common questions for this role.
function menuKeyboard(role: string): Keyboard {
  const s: string[] = role === 'client' ? CLIENT_SUGGESTIONS : ADMIN_SUGGESTIONS
  const rows: { text: string }[][] = []
  for (let i = 0; i < s.length; i += 2) rows.push(s.slice(i, i + 2).map((text) => ({ text })))
  return { keyboard: rows, resize_keyboard: true, is_persistent: true }
}

async function sendPhotos(chatId: number, photos: { path: string; caption: string }[]) {
  const picked = photos.slice(0, MAX_PHOTOS)
  const urls: { url: string; caption: string }[] = []
  for (const p of picked) {
    // Short-lived URL: Telegram downloads it once, right now.
    const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUrl(p.path, 300)
    if (!error && data?.signedUrl) urls.push({ url: data.signedUrl, caption: p.caption })
  }
  if (!urls.length) return
  if (urls.length === 1) {
    await tg('sendPhoto', { chat_id: chatId, photo: urls[0].url, caption: urls[0].caption })
  } else {
    await tg('sendMediaGroup', {
      chat_id: chatId,
      media: urls.map((u) => ({ type: 'photo', media: u.url, caption: u.caption })),
    })
  }
  if (photos.length > MAX_PHOTOS) {
    await send(chatId, `${photos.length - MAX_PHOTOS} more photo${photos.length - MAX_PHOTOS === 1 ? '' : 's'} in the Kronus app.`)
  }
}

// ---------------------------------------------------------------------------
// Account linking
// ---------------------------------------------------------------------------
const NOT_LINKED = [
  'This chat isn’t linked to a Kronus account yet.',
  '',
  `To link it, sign in at ${APP_URL} as an admin or client and tap “Connect Telegram” (Assistant page for admins, Reports page for clients). It opens this chat with a one-time code.`,
].join('\n')

// deno-lint-ignore no-explicit-any
async function linkWithCode(chatId: number, code: string, from: any) {
  // Delete-and-return in one statement: a code can only ever be redeemed once.
  const { data: row } = await db
    .from('telegram_link_codes')
    .delete()
    .eq('code', code)
    .select('user_id, expires_at')
    .maybeSingle()
  if (!row || new Date(row.expires_at) < new Date()) {
    await send(chatId, 'That link code has expired or was already used. Tap “Connect Telegram” in Kronus again for a fresh one.')
    return
  }

  const profile = await loadProfile(row.user_id)
  if (!profile) {
    await send(chatId, 'The Kronus bot is for admins and clients. Guards clock in and out from the Kronus app, which checks you’re on site.')
    return
  }

  // One chat per user and one user per chat: clear both sides, then insert.
  await db.from('telegram_links').delete().or(`user_id.eq.${row.user_id},chat_id.eq.${chatId}`)
  const { error } = await db.from('telegram_links').insert({
    chat_id: chatId,
    user_id: row.user_id,
    telegram_username: from?.username || null,
    linked_at: new Date().toISOString(),
    last_seen_at: new Date().toISOString(),
  })
  if (error) {
    console.error('link insert failed', error.message)
    await send(chatId, 'Linking failed — please try again.')
    return
  }

  const assistant = createAssistant(await buildCtx(profile))
  await send(
    chatId,
    `Linked to Kronus as ${profile.name || 'your account'}.\n\n${assistant.capabilities}\n\nSend /unlink any time to disconnect.`,
    menuKeyboard(profile.role),
  )
}

// ---------------------------------------------------------------------------
// Profile → assistant ctx
// ---------------------------------------------------------------------------
type Profile = { id: string; name: string | null; role: string; site_id: string | null; active: boolean | null }

async function loadProfile(userId: string): Promise<Profile | null> {
  const { data } = await db
    .from('profiles')
    .select('id, name, role, site_id, active')
    .eq('id', userId)
    .maybeSingle()
  if (!data) return null
  if (!['admin', 'super_admin', 'client'].includes(data.role)) return null
  if (data.active === false && data.role !== 'super_admin') return null
  return data as Profile
}

async function buildCtx(profile: Profile) {
  if (profile.role === 'super_admin') return { db, role: 'super_admin', siteIds: null }
  if (profile.role === 'client') {
    return { db, role: 'client', siteIds: profile.site_id ? [profile.site_id] : [] }
  }
  // admin: the sites they own (same rule as user_owns_site()).
  const { data } = await db.from('sites').select('id').eq('admin_id', profile.id)
  return { db, role: 'admin', siteIds: (data || []).map((s: { id: string }) => s.id) }
}

// Slash commands → the plain-English question the assistant already knows.
const COMMANDS: Record<string, string> = {
  '/onshift': 'who is on shift right now',
  '/report': 'daily report',
  '/incidents': 'incident reports last 7 days',
  '/schedule': 'schedule this week',
  '/sites': 'list my sites',
  '/help': 'help',
  '/menu': 'help',
}

// ---------------------------------------------------------------------------
// Update handler
// ---------------------------------------------------------------------------
// deno-lint-ignore no-explicit-any
async function handleUpdate(update: any) {
  // Button press on an inline "Which site?" option.
  const cb = update.callback_query
  const msg = update.message || cb?.message
  if (!msg) return
  const chat = msg.chat
  const chatId: number = chat.id
  if (cb) await tg('answerCallbackQuery', { callback_query_id: cb.id })

  // Group chats would show one person's data to everyone in the group.
  if (chat.type !== 'private') {
    if (!cb) await send(chatId, 'For privacy, Kronus only answers in a private chat. Message me directly.')
    return
  }

  let text: string = cb ? '' : (msg.text || '').trim()
  if (!cb && !text) {
    await send(chatId, 'I can only read text messages for now.')
    return
  }

  // /start <code> links; must work before the chat is linked.
  const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{8,64}))?$/)
  if (start?.[1]) return linkWithCode(chatId, start[1], msg.from)

  const { data: link } = await db
    .from('telegram_links')
    .select('chat_id, user_id, pending')
    .eq('chat_id', chatId)
    .maybeSingle()
  if (!link) return send(chatId, NOT_LINKED, { remove_keyboard: true })

  if (/^\/unlink(@\w+)?$/.test(text)) {
    await db.from('telegram_links').delete().eq('chat_id', chatId)
    return send(chatId, 'Disconnected from Kronus. Link again any time from the app.', { remove_keyboard: true })
  }

  const profile = await loadProfile(link.user_id)
  if (!profile) {
    await db.from('telegram_links').delete().eq('chat_id', chatId)
    return send(chatId, 'Your Kronus account is no longer active, so this chat was disconnected.', { remove_keyboard: true })
  }

  const ctx = await buildCtx(profile)
  if (ctx.siteIds && ctx.siteIds.length === 0) {
    return send(chatId, 'Your account has no sites yet, so there’s nothing to report. Add a site in Kronus first.')
  }
  const assistant = createAssistant(ctx)

  let pending = link.pending || null
  // Tapping a menu button mid-follow-up starts a new question, not an answer.
  if (!cb && [...ADMIN_SUGGESTIONS, ...CLIENT_SUGGESTIONS].includes(text)) pending = null
  if (cb) {
    const idx = Number(String(cb.data || '').replace(/^opt:/, ''))
    const opt = pending?.need?.options?.[idx]
    if (!opt) return send(chatId, 'That choice has expired — ask again.')
    text = opt
  } else if (text.startsWith('/')) {
    const cmd = text.split(/\s+/)[0].replace(/@\w+$/, '').toLowerCase()
    if (cmd === '/start') {
      return send(chatId, `You’re already linked.\n\n${assistant.capabilities}`, menuKeyboard(profile.role))
    }
    const mapped = COMMANDS[cmd]
    if (!mapped) return send(chatId, assistant.capabilities, menuKeyboard(profile.role))
    // "/report downtown yesterday" → "daily report downtown yesterday"
    text = `${mapped} ${text.slice(text.split(/\s+/)[0].length)}`.trim()
    pending = null // a command always starts a fresh question
  }

  const result = await assistant.ask(text, pending)

  await db
    .from('telegram_links')
    .update({ pending: result.needs ? result.pending : null, last_seen_at: new Date().toISOString() })
    .eq('chat_id', chatId)

  await send(chatId, result.reply, result.needs ? optionsKeyboard(result.options || []) : undefined)
  if (result.attachments?.length) await sendPhotos(chatId, result.attachments)
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')
  if (!BOT_TOKEN || !WEBHOOK_SECRET) {
    console.error('TELEGRAM_BOT_TOKEN / TELEGRAM_WEBHOOK_SECRET not set')
    return new Response('not configured', { status: 500 })
  }
  if (req.headers.get('x-telegram-bot-api-secret-token') !== WEBHOOK_SECRET) {
    return new Response('forbidden', { status: 401 })
  }
  try {
    const update = await req.json()
    await handleUpdate(update)
  } catch (err) {
    // Always 200 after auth: a non-200 makes Telegram retry the same update.
    console.error('telegram-bot error', err instanceof Error ? err.message : err)
  }
  return new Response('ok')
})
