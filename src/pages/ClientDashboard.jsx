import { formatShiftTime, getPatrolCheckpoints } from '../lib/clientStats.js'
import Layout from '../components/Layout.jsx'
import ClientShiftBar from '../components/ClientShiftBar.jsx'
import LiveFeed from '../components/LiveFeed.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { useClientShift } from '../hooks/useClientShift.js'
import { useSiteHours } from '../hooks/useSiteHours.js'
import { useClientSiteData } from '../hooks/useClientSiteData.js'
import MessageBoard from '../components/MessageBoard.jsx'
import { GuardClockIns, OnDutyStrip, OnSiteActivity } from '../components/client/ClientPanels.jsx'

export default function ClientDashboard() {
  const { profile } = useAuth()
  const siteId = profile?.site_id
  const operatingHours = useSiteHours(siteId)
  const { date, setDate, shift, scheduled } = useClientShift(operatingHours)
  const { site, guards, scans, checkpoints, loading, rounds, patrolScanCount, patrolCheckpointCount, scannedCount, guardShifts, rosterHoursLabel } =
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

  // On-duty guard (or first clocked-in) → surfaced on the Coverage card + header.
  const onDutyRow = guardShifts?.find((g) => g.onShift) || guardShifts?.[0]
  const onDutyGuard = onDutyRow
    ? {
        name: onDutyRow.guardName,
        time: formatShiftTime(onDutyRow.isAdjusted ? onDutyRow.clockInAt : onDutyRow.signedInAt || onDutyRow.clockInAt),
      }
    : null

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
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[32px]">{site?.name || 'Patrol Overview'}</h1>
          <p className="mt-1 text-sm text-ink-2">{site?.address || 'Live scan activity for your site'}</p>
        </div>
        {onDutyGuard && (
          <span className="hidden shrink-0 items-center gap-2 pt-2 text-sm font-medium text-ink-2 sm:flex">
            <span className="live-dot" aria-hidden="true" /> {onDutyGuard.name} on duty
          </span>
        )}
      </div>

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

      <GuardClockIns guardShifts={guardShifts} />

      <OnDutyStrip guards={guards} />

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent-orange border-t-transparent" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <OnSiteActivity activity={activity} date={date} />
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
