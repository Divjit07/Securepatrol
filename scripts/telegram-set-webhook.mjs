// Point the Telegram bot at the telegram-bot edge function and register its
// command menu. Run once after deploying (and again if the secret changes):
//
//   TELEGRAM_BOT_TOKEN=123:abc TELEGRAM_WEBHOOK_SECRET=<same as the function env> \
//     node scripts/telegram-set-webhook.mjs
//
// Reads nothing else; prints Telegram's answers.
const token = process.env.TELEGRAM_BOT_TOKEN
const secret = process.env.TELEGRAM_WEBHOOK_SECRET
const projectRef = process.env.SUPABASE_PROJECT_REF || 'vktxadadhnrcuxtubzxr'

if (!token || !secret) {
  console.error('Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first.')
  process.exit(1)
}
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error('TELEGRAM_WEBHOOK_SECRET may only contain A-Z, a-z, 0-9, _ and -.')
  process.exit(1)
}

const api = (method, body) =>
  fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json())

const url = `https://${projectRef}.supabase.co/functions/v1/telegram-bot`

console.log('setWebhook →', await api('setWebhook', {
  url,
  secret_token: secret,
  allowed_updates: ['message', 'callback_query'],
  drop_pending_updates: true,
}))

console.log('setMyCommands →', await api('setMyCommands', {
  commands: [
    { command: 'onshift', description: 'Who is on shift right now' },
    { command: 'report', description: 'Last 24 hours report (add a site name)' },
    { command: 'incidents', description: 'Incident reports, last 7 days' },
    { command: 'schedule', description: 'Published shifts this week' },
    { command: 'sites', description: 'List your sites' },
    { command: 'help', description: 'What I can answer' },
    { command: 'unlink', description: 'Disconnect this chat from Kronus' },
  ],
}))

console.log('getWebhookInfo →', await api('getWebhookInfo', {}))
