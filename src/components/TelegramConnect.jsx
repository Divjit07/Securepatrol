import { useCallback, useEffect, useState } from 'react'
import { Send, Unlink } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../hooks/useAuth.jsx'

const BOT = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || '').replace(/^@/, '')

/**
 * "Connect Telegram" for admins and clients. Asks the database for a one-time
 * code (migration 053) and opens t.me/<bot>?start=<code>; the telegram-bot
 * edge function redeems it. Hidden when VITE_TELEGRAM_BOT_USERNAME is unset, so
 * nothing shows until the bot exists.
 */
export default function TelegramConnect() {
  const { user } = useAuth()
  const [link, setLink] = useState(undefined) // undefined = loading, null = not linked
  const [code, setCode] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!user) return
    const { data, error: err } = await supabase
      .from('telegram_links')
      .select('telegram_username, linked_at')
      .eq('user_id', user.id)
      .maybeSingle()
    // Table missing (053 not run yet) → behave as "not linked" quietly.
    setLink(err ? null : data || null)
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  // While a code is out, poll so the card flips to "Connected" by itself.
  useEffect(() => {
    if (!code || link) return undefined
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [code, link, load])

  if (!BOT || link === undefined) return null

  const connect = async () => {
    setBusy(true)
    setError(null)
    const { data, error: err } = await supabase.rpc('create_telegram_link_code')
    setBusy(false)
    if (err || !data) {
      setError(err?.message || 'Could not create a link code.')
      return
    }
    setCode(data)
    window.open(`https://t.me/${BOT}?start=${data}`, '_blank', 'noopener,noreferrer')
  }

  const disconnect = async () => {
    setBusy(true)
    await supabase.from('telegram_links').delete().eq('user_id', user.id)
    setBusy(false)
    setCode(null)
    setLink(null)
  }

  if (link) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-cyan/25 bg-accent-cyan/10 px-3 py-1.5">
          <Send className="h-3.5 w-3.5 text-accent-cyan" />
          Telegram connected{link.telegram_username ? ` · @${link.telegram_username}` : ''}
        </span>
        <button type="button" onClick={disconnect} disabled={busy} className="dk-btn-2 !px-3 !py-1.5 !text-xs">
          <Unlink className="h-3.5 w-3.5" />
          Disconnect
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <button type="button" onClick={connect} disabled={busy} className="dk-btn-2">
        <Send className="h-4 w-4" />
        {code ? 'Open Telegram again' : 'Connect Telegram'}
      </button>
      {code && (
        <p className="max-w-xs text-xs text-ink-2">
          In Telegram, tap Start. If nothing opened, message @{BOT} with{' '}
          <span className="num select-all text-ink">/start {code}</span> (valid 15 minutes).
        </p>
      )}
      {error && <p className="text-xs text-accent-orange">{error}</p>}
    </div>
  )
}
