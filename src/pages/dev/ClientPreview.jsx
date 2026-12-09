// Dev-only harness (/dev/client) — renders the client dashboard surfaces with
// mock data so the client view can be previewed/screenshotted without auth.
// Uses the same panels as ClientDashboard (components/client/ClientPanels.jsx).
import { useState } from 'react'
import Layout from '../../components/Layout.jsx'
import ClientShiftBar from '../../components/ClientShiftBar.jsx'
import ClientShiftClock from '../../components/ClientShiftClock.jsx'
import { GuardClockIns, OnDutyStrip, OnSiteActivity } from '../../components/client/ClientPanels.jsx'
import { LiveFeedHead, ScanRow } from '../../components/LiveFeed.jsx'

const at = (h, m) => new Date(new Date().setHours(h, m, 0, 0))

const ACTIVITY = [
  { id: 1, type: 'tour', guard: 'Divjit Singh', round: 3, time: at(17, 26) },
  { id: 2, type: 'tour', guard: 'Sukhi Kaur', round: 2, time: at(14, 10) },
  { id: 3, type: 'clock_in', guard: 'Divjit Singh', onShift: true, time: at(11, 4) },
  { id: 4, type: 'clock_in', guard: 'Sukhi Kaur', time: at(7, 2) },
]

const CLOCK_ROWS = [
  { guardId: '1', guardName: 'Divjit Singh', clockInAt: at(11, 4), clockOutAt: at(20, 0), onShift: true, clockInCheckpoint: 'Clock In', hoursLabel: '8h 56 mins' },
  { guardId: '2', guardName: 'Sukhi Kaur', clockInAt: at(7, 2), clockOutAt: at(15, 0), onShift: false, clockInCheckpoint: 'Clock In', hoursLabel: '7h 58 mins' },
]

const SCANS = [
  { id: 1, cp: 'Main Entrance', guard: 'Divjit Singh', when: 'just now', pass: true },
  { id: 2, cp: 'Parking Level B', guard: 'Divjit Singh', when: '6m ago', pass: true },
  { id: 3, cp: 'Rooftop Access', guard: 'Sukhi Kaur', when: '12m ago', pass: false },
  { id: 4, cp: 'Lobby Desk', guard: 'Divjit Singh', when: '18m ago', pass: true },
]

const GUARD_SHIFTS = [
  { guardId: '1', guardName: 'Divjit Singh', onShift: true, signedInAt: at(11, 13) },
  { guardId: '2', guardName: 'Sukhi Kaur', onShift: false, signedInAt: at(7, 2), clockOutAt: at(15, 0) },
]

export default function ClientPreview() {
  const [date, setDate] = useState('2026-07-28')
  return (
    <Layout variant="client">
      <div className="mb-6">
        <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[32px]">800 Bathurst-DJ</h1>
        <p className="mt-1 text-sm text-ink-2">800 Bathurst Street, Toronto</p>
      </div>

      <ClientShiftBar
        date={date}
        setDate={setDate}
        scheduled={{ scheduleLabel: 'Tuesday · 11:00 AM – 8:00 PM' }}
        onDutyGuard={{ name: 'Divjit Singh', time: '11:04 AM' }}
        stats={{ rounds: 3, patrolScanCount: 30, patrolCheckpointCount: 9, scannedCount: 9, totalCheckpoints: 9 }}
      />

      <GuardClockIns guardShifts={GUARD_SHIFTS} />
      <OnDutyStrip guards={[{ id: '1', name: 'Divjit Singh' }]} />

      <div className="mb-6">
        <ClientShiftClock guardShifts={CLOCK_ROWS} scheduled={{ endLabel: '8:00 PM' }} loading={false} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <OnSiteActivity activity={ACTIVITY} date={date} />
        </div>
        <div className="overflow-hidden rounded-2xl border border-[color:var(--hairline)] bg-surface">
          <LiveFeedHead connected />
          <div className="px-2 pb-2">
            {SCANS.map((s) => (
              <ScanRow key={s.id} label={s.cp} guard={s.guard} when={s.when} pass={s.pass} onClick={() => {}} />
            ))}
          </div>
        </div>
      </div>
    </Layout>
  )
}
