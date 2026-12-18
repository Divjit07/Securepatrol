import { ShieldCheck, RotateCw } from 'lucide-react'
import { formatShiftTime, getPatrolCheckpoints } from '../lib/clientStats.js'
import { shiftBounds, formatTimeLabel } from '../hooks/useClientShift.js'
import ClientStatusHero, { buildClientStatus } from '../components/ClientStatusHero.jsx'

const initials = (name) =>
  (name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
import Layout from '../components/Layout.jsx'
import ClientShiftBar from '../components/ClientShiftBar.jsx'
import LiveFeed from '../components/LiveFeed.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { useClientShift } from '../hooks/useClientShift.js'
import { useSiteHours } from '../hooks/useSiteHours.js'
import { useClientSiteData } from '../hooks/useClientSiteData.js'
import MessageBoard from '../components/MessageBoard.jsx'

export default function ClientDashboard() {
  const { profile } = useAuth()
  const siteId = profile?.site_id
  const operatingHours = useSiteHours(siteId)
  const { date, setDate, shift, scheduled } = useClientShift(operatingHours)
  const { site, scans, checkpoints, loading, rounds, patrolScanCount, patrolCheckpointCount, scannedCount, guardShifts, rosterHoursLabel, scansByCheckpoint } =
    useClientSiteData(siteId, date, shift)

  // On-site activity timeline (Live Summary): clock-ins + completed patrol tours,
  // derived from existing data — newest first.
  const activity = (() => {
    const evs = []
    for (const gs of guardShifts || []) {
      evs.push({
        id: `in-${gs.guardId}`,
        type: 'clock_in',
        guard: gs.guardName,
        onShift: gs.onShift,
        time: new Date(gs.isAdjusted ? gs.clockInAt : gs.signedInAt || gs.clockInAt),
      })
    }
    const patrolIds = new Set(getPatrolCheckpoints(checkpoints).map((c) => c.id))
    const perRound = getPatrolCheckpoints(checkpoints).length
    if (perRound > 0) {
      const asc = scans
        .filter((s) => patrolIds.has(s.checkpoint_id))
        .sort((a, b) => new Date(a.scanned_at) - new Date(b.scanned_at))
      let round = 0
      asc.forEach((s, idx) => {
        if ((idx + 1) % perRound === 0) {
          round += 1
          evs.push({ id: `tour-${s.id}`, type: 'tour', guard: s.profiles?.name, round, time: new Date(s.scanned_at) })
        }
      })
    }
    return evs.filter((e) => !Number.isNaN(e.time?.getTime?.())).sort((a, b) => b.time - a.time).slice(0, 8)
  })()

  // On-duty guard (or first clocked-in) → surfaced on the shift bar.
  const onDutyRow = guardShifts?.find((g) => g.onShift) || guardShifts?.[0]
  const onDutyGuard = onDutyRow
    ? {
        name: onDutyRow.guardName,
        time: formatShiftTime(new Date(onDutyRow.isAdjusted ? onDutyRow.clockInAt : onDutyRow.signedInAt || onDutyRow.clockInAt)),
      }
    : null

  // Exception-first answer: is everything fine right now, and if not, what?
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const patrolCps = getPatrolCheckpoints(checkpoints)
  const patrolIdSet = new Set(patrolCps.map((c) => c.id))
  const lastPatrolScan = scans
    .filter((s) => patrolIdSet.has(s.checkpoint_id))
    .reduce((latest, s) => (!latest || new Date(s.scanned_at) > latest ? new Date(s.scanned_at) : latest), null)
  const missed = patrolCps.filter((c) => !scansByCheckpoint?.[c.id])
  const status = buildClientStatus({
    isToday: date === todayStr,
    bounds: scheduled && !scheduled.isClosed ? shiftBounds(date, scheduled.start, scheduled.end) : null,
    startLabel: scheduled?.start ? formatTimeLabel(scheduled.start) : '',
    guardShifts: guardShifts || [],
    lastPatrolScanAt: lastPatrolScan,
    patrolIntervalMinutes: site?.patrol_interval_minutes ?? 120,
    rounds,
    now,
  })

  if (!siteId) {
    return (
      <Layout variant="client">
        <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 p-8 text-center">
          <h1 className="text-lg font-semibold text-accent-orange">No site assigned</h1>
          <p className="mt-2 text-sm text-accent-orange">
            Contact your administrator to link your account to a patrol site.
          </p>
        </div>
      </Layout>
    )
  }

  return (
    <Layout variant="client">
      <div className="mb-5">
        <p className="deck-eyebrow text-accent-green">Client Portal</p>
        <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight sm:text-[2rem]">{site?.name || 'Your site'}</h1>
        {site?.address && <p className="mt-1 text-sm text-ink-2">{site.address}</p>}
      </div>

      {loading ? (
        <div className="mb-6 h-[132px] animate-pulse rounded-[24px] bg-white/[0.04]" />
      ) : (
        <ClientStatusHero status={status} missed={missed} guardShifts={guardShifts || []} />
      )}

      <ClientShiftBar
        date={date}
        setDate={setDate}
        scheduled={scheduled}
        hoursLabel={rosterHoursLabel}
        onDutyGuard={onDutyGuard}
        stats={{
          rounds,
          patrolScanCount,
          patrolCheckpointCount,
          scannedCount,
          totalCheckpoints: patrolCheckpointCount,
        }}
      />

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent-orange border-t-transparent" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="slant-grid relative overflow-hidden rounded-[24px] border border-white/10 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                    <ShieldCheck className="h-4 w-4 text-[#96ee60]" /> On-site activity
                  </h2>
                  <p className="mt-0.5 text-xs text-white/45">Clock-ins & completed patrol tours · {date}</p>
                </div>
                <span className="flex items-center gap-1.5 rounded-full bg-[#96ee60]/15 px-2.5 py-1 text-[11px] font-semibold text-[#96ee60]">
                  <span className="live-dot" /> Live
                </span>
              </div>

              {activity.length === 0 ? (
                <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02] py-14 text-center">
                  <p className="px-6 text-sm text-white/45">No on-site activity yet today. Clock-ins and completed tours appear here.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {activity.map((ev) => {
                    const isTour = ev.type === 'tour'
                    const first = (ev.guard || 'Guard').split(/\s+/)[0]
                    return (
                      <div key={ev.id} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.05] px-3 py-3 backdrop-blur-sm transition hover:bg-white/[0.08]">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isTour ? 'bg-[#d9f0ff]/15 text-[#a9dcff]' : 'bg-[#96ee60]/15 text-[#96ee60]'}`}>
                          {isTour ? <RotateCw className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white">
                            {isTour ? `Patrol round ${ev.round} completed` : `${first} (${initials(ev.guard)}) on site`}
                          </p>
                          <p className="truncate text-xs text-white/45">
                            {isTour ? `by ${ev.guard || 'Guard'}` : ev.onShift ? 'Clocked in · on shift now' : 'Clocked in'}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs tabular-nums text-white/45">
                          {ev.time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          <div>
            <LiveFeed siteId={siteId} limit={20} passesOnly patrolOnly />

            <MessageBoard
              className="mt-6"
              siteId={siteId}
              mode="post"
              currentUserId={profile?.id}
              currentUserRole="client"
              title="Message board"
            />
          </div>
        </div>
      )}
    </Layout>
  )
}
