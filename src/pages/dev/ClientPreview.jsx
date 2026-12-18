// Dev-only harness (/dev/client) — renders the client dashboard surfaces with
// mock data so the Apple-Bento client view can be previewed/screenshotted
// without auth.
import { useState } from 'react'
import { CheckCircle2, ChevronRight, ShieldCheck, RotateCw } from 'lucide-react'

const ACTIVITY = [
  { id: 1, title: 'Patrol round 3 completed', sub: 'by Divjit Singh', time: '5:26 PM', tour: true },
  { id: 2, title: 'Divjit (DS) on site', sub: 'Clocked in · on shift now', time: '11:04 AM' },
  { id: 3, title: 'Patrol round 2 completed', sub: 'by Sukhi Kaur', time: '2:10 PM', tour: true },
  { id: 4, title: 'Sukhi (SK) on site', sub: 'Clocked in', time: '7:02 AM' },
]
import Layout from '../../components/Layout.jsx'
import ClientShiftBar from '../../components/ClientShiftBar.jsx'
import ClientStatusHero, { buildClientStatus } from '../../components/ClientStatusHero.jsx'



const SCANS = [
  { id: 1, cp: 'Main Entrance', floor: 'Ground Floor', guard: 'Divjit Singh', time: '5:26 PM' },
  { id: 2, cp: 'Parking Level B', floor: 'Basement', guard: 'Divjit Singh', time: '5:12 PM' },
  { id: 3, cp: 'Rooftop Access', floor: '12th Floor', guard: 'Sukhi', time: '4:55 PM' },
  { id: 4, cp: 'Lobby Desk', floor: 'Ground Floor', guard: 'Divjit Singh', time: '4:40 PM' },
  { id: 5, cp: 'East Stairwell', floor: '6th Floor', guard: 'Sukhi', time: '4:18 PM' },
]

const GUARD_SHIFTS = [
  { guardId: '1', guardName: 'Divjit Singh', onShift: true, signedInAt: new Date().setHours(11, 13) },
  { guardId: '2', guardName: 'Sukhi', onShift: false, signedInAt: new Date().setHours(7, 2), clockOutAt: new Date().setHours(15, 0) },
]

// ?state=ok (default) | stale | noshow | before — previews each answer the
// exception-first status card can give, from the same buildClientStatus the
// live page uses.
const at = (h, m) => new Date(new Date().setHours(h, m, 0, 0))

export default function ClientPreview() {
  const [date, setDate] = useState('2026-07-28')
  const state = new URLSearchParams(window.location.search).get('state') || 'ok'
  const NOW = { ok: at(17, 38), stale: at(19, 50), noshow: at(11, 40), before: at(9, 15) }[state] || at(17, 38)
  const shifts = state === 'noshow' || state === 'before'
    ? []
    : GUARD_SHIFTS.map((g) => ({ ...g, clockInAt: g.signedInAt }))
  const missed = state === 'stale' ? [{ id: 'r', name: 'Rooftop Access' }, { id: 'p', name: 'Parking Level B' }] : []
  const status = buildClientStatus({
    isToday: true,
    bounds: { start: at(11, 0), end: at(20, 0) },
    startLabel: '11:00 AM',
    guardShifts: shifts,
    lastPatrolScanAt: state === 'before' || state === 'noshow' ? null : at(17, 26),
    patrolIntervalMinutes: 120,
    rounds: 3,
    now: NOW,
  })
  return (
    <Layout variant="client">
      <div className="mb-5">
        <p className="deck-eyebrow text-accent-green">Client Portal</p>
        <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight sm:text-[2rem]">800 Bathurst-DJ</h1>
        <p className="mt-1 text-sm text-ink-2">800 Bathurst Street, Toronto, Ontario, M5S 1Y6, Canada</p>
      </div>

      <ClientStatusHero status={status} missed={missed} guardShifts={shifts} />

      <ClientShiftBar
        date={date}
        setDate={setDate}
        scheduled={{ scheduleLabel: 'Tuesday · 11:00 AM – 8:00 PM' }}
        onDutyGuard={state === 'noshow' ? null : { name: 'Divjit Singh', time: '11:04 AM' }}
        stats={{ rounds: 3, patrolScanCount: 30, patrolCheckpointCount: 9, scannedCount: 9 - missed.length, totalCheckpoints: 9 }}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* On-site activity (Live Summary) */}
        <div className="lg:col-span-2">
          <div className="slant-grid relative overflow-hidden rounded-[24px] border border-white/10 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-[#96ee60]" /> On-site activity
                </h2>
                <p className="mt-0.5 text-xs text-white/45">Clock-ins & completed patrol tours · 2026-07-28</p>
              </div>
              <span className="flex items-center gap-1.5 rounded-full bg-[#96ee60]/15 px-2.5 py-1 text-[11px] font-semibold text-[#96ee60]"><span className="live-dot" /> Live</span>
            </div>
            <div className="space-y-2">
              {ACTIVITY.map((ev) => (
                <div key={ev.id} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.05] px-3 py-3 backdrop-blur-sm transition hover:bg-white/[0.08]">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ev.tour ? 'bg-[#d9f0ff]/15 text-[#a9dcff]' : 'bg-[#96ee60]/15 text-[#96ee60]'}`}>
                    {ev.tour ? <RotateCw className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{ev.title}</p>
                    <p className="truncate text-xs text-white/45">{ev.sub}</p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-white/45">{ev.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Feed (mock of the LiveFeed component look) */}
        <div>
          <div className="dk-card overflow-hidden p-0">
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <h3 className="font-display text-base font-bold text-ink">Live Feed</h3>
              <span className="flex items-center gap-1.5 rounded-full bg-accent-green/15 px-2.5 py-1 text-[11px] font-semibold text-accent-green"><span className="live-dot" /> Live</span>
            </div>
            <div className="space-y-1 px-2 pb-2">
              {SCANS.slice(0, 4).map((s, i) => (
                <button key={s.id} type="button" className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all duration-200 hover:bg-white/[0.06] ${i === 0 ? 'bg-accent-green/[0.06] ring-1 ring-accent-green/20' : ''}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-green/15 text-accent-green">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{s.cp}</p>
                    <p className="truncate text-xs text-ink-3">{s.guard} · {i === 0 ? 'just now' : `${i * 6}m ago`}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-accent-green/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-accent-green">PASS</span>
                  <ChevronRight className="h-4 w-4 shrink-0 -translate-x-1 text-ink-3 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  )
}
