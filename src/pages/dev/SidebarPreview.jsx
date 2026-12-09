// DEV-ONLY (/dev/sidebar): the admin sidebar with ALL permission flags forced
// on, no auth — verifies every nav item (incl. Operations → Approve) fits the
// viewport. Uses the real rail pieces from Layout.jsx so the two never drift.
import ThemeSwitcher from '../../components/ThemeSwitcher.jsx'
import { buildAdminNavGroups, RailHead, RailUser, SidebarNav } from '../../components/Layout.jsx'

export default function SidebarPreview() {
  const groups = buildAdminNavGroups({
    canApproveScans: true,
    canManageShiftClock: true,
    isSuperAdmin: true,
  })

  return (
    <div className="app-shell">
      <aside className="app-rail fixed inset-y-0 left-0 z-40 flex w-[268px] flex-col">
        <RailHead onCollapse={() => {}} />
        <SidebarNav groups={groups} onNavigate={() => {}} />
        <div className="app-rail-foot">
          <ThemeSwitcher />
          <RailUser name="Divjit Singh" roleLabel="Administrator" onSignOut={() => {}} />
        </div>
      </aside>
      <main className="p-8 pl-[300px] text-sm text-ink-2">
        DEV sidebar harness — all flags true. The Operations group must end with “Approve” and be
        fully visible without scrolling at the target viewport height.
      </main>
    </div>
  )
}
