# SecurePatrol — Complete Project Reference

> Deep reference for anyone (human or AI) working on this codebase — especially UI/UX
> updates. Covers architecture, every page and button, the design system, data model,
> automation, and the feature roadmap. Last updated: 2026-07-09 (Dark Ops UI).

---

## 1. What this product is

**SecurePatrol** is a security-workforce management platform for **Productive Security Inc.**
(prodsec.ca). It verifies that guards actually patrol buildings, tracks their hours, and
reports everything to building owners.

Three portals, one React app, role-gated:

| Portal | Who | Core jobs |
|---|---|---|
| **Admin** | Company owner/office admin | Manage sites, guards, clients, checkpoints; build schedules (Roster); payroll reports; approve scans; monitor alerts |
| **Guard** | Field guards (phones) | Clock in/out (geofenced GPS or a clock NFC tag), tap NFC checkpoints on patrol (Android Chrome only — no Web NFC on iPhone), view schedule, claim open shifts, report incidents, approve timesheets |
| **Client** | Building owners | Read-only: scan history, who's on duty, coverage schedule, guard hours, incidents, PDF exports |

Physical layer: **NTAG NFC stickers** at checkpoints (QR retired in migration 045). A "scan" is
GPS-validated (guard must be within ~20 m of the checkpoint's recorded coordinates).
A checkpoint can be a normal patrol point or a **shift clock-in/out** point — clocking
in is just a pass scan on a `shift_clock_in` checkpoint.

---

## 2. Tech stack

- **React 19 + Vite 8** (JSX, no TypeScript in app code), `react-router-dom` 7
- **Tailwind CSS v4** (via `@tailwindcss/vite`, tokens in `@theme` block in `src/index.css`)
- **Supabase**: Postgres + RLS, Auth, Storage, Realtime, Edge Functions (Deno/TS)
- **Resend** for all outbound email
- **jsPDF + jspdf-autotable** (PDF exports), **qrcode** (QR generation), **html5-qrcode** (camera QR scanning), **lucide-react** (icons)
- PWA-ish: `manifest.json`, offline scan queue in localStorage, `public/sw.js` service
  worker (v18 2026-07-11: same-origin only — NEVER intercepts Supabase/fonts; cache-first
  for hashed `/assets/*`, network-first navigations with offline index.html fallback.
  Bump `CACHE_NAME` when changing it). Perf notes: fonts load via `<link>` in `index.html`
  (+ preconnects to Google Fonts & Supabase — update the preconnect if the project ref
  changes); vendor-react/vendor-supabase manual chunks in `vite.config.js` keep the main
  entry ~30 kB; auth boot uses `getSession()` only (no `getUser()` round trip) and reloads
  the profile only when the user id changes.
- All page routes are **lazy-loaded** (`React.lazy`) in `src/App.jsx` — keep new pages lazy

## 3. Repo map

```
src/
  App.jsx                 # All routes (lazy). Dev-only routes /dev/* (see §9)
  main.jsx                # Entry; AuthProvider wrap; online-event queue flush
  index.css               # Tailwind @theme tokens + sp-* component classes
  components/
    Layout.jsx            # THE app shells: SidebarLayout (admin+client), GuardLayout (dark top bar)
    PageHeader.jsx        # H1 + subtitle + right action slot (mb-8)
    Logo.jsx              # Brand logo, sizes sm/md/lg/xl/hero, framed variant
    SyncIndicator.jsx     # Offline-queue badge; polls every 5s; "dark" prop for navy bars
    ProtectedRoute.jsx    # Role gate + loading spinner + inactive-account screen
    QRScanner.jsx         # html5-qrcode camera wrapper
    NFCScanner.jsx        # Web NFC (Android Chrome only); reads text/url NDEF records
    CheckpointCard.jsx    # Guard dashboard checkpoint status card
    ClientShiftBar.jsx    # Date picker + shift stats strip (guard/client dashboards)
    ClientShiftClock.jsx  # Clock-in/out table for client checkpoints page
    LiveFeed.jsx          # Realtime scan feed (subscribes to scans inserts)
    QrPrintModal.jsx      # Print/download QR label modal
    ImageLightbox.jsx     # Full-size photo viewer for incident photos
    IncidentReportAttachments.jsx # Attachment list/preview for incidents
    NextShiftCard.jsx     # Guard dashboard: next published shift + Confirm
    SiteHoursModal.jsx    # Per-day operating hours editor (admin overview)
    roster/
      RosterGrid.jsx      # Presentational week grid (guards × days, drag-drop)
      ShiftSheet.jsx      # Create/edit shift bottom-sheet modal
  hooks/
    useAuth.jsx           # AuthProvider; user, profile, role flags, privileged flags
    useClientShift.js     # Schedule core: DEFAULT_OPERATING_HOURS, getScheduledShiftForDate(date, hours), describeOperatingHours, shiftBounds, useClientShift(hours)
    useClientSiteData.js  # Site+floors+checkpoints+scans+adjustments loader with realtime scans
    useSiteHours.js       # Fetch a site's operating_hours (feeds useClientShift)
    useRealtime.js        # Generic realtime helper
  lib/                    # Data layer — plain async functions over supabase client
    supabase.js           # Client init from VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
    scans.js              # fetchSitesForAdmin, fetchCheckpointsForSite, scan queries, status helpers
    guards.js             # fetchGuardsWithSites, assignGuardToSite, removeGuard (edge fn + fallback)
    clients.js            # Same pattern for client accounts
    sites.js              # deleteSite
    schedule.js           # Roster: shifts CRUD, series, copyWeek, publishWeek, claim/acknowledge RPCs, detectConflicts, date helpers
    payroll.js            # 15-min rounding, weekly OT split, accounting CSV, timesheet approvals
    clientStats.js        # Clock-in/out derivation from scans, hours reports, patrol rounds
    shiftAdjustments.js   # Manual clock edits + statutory holiday helpers
    offlineQueue.js       # localStorage scan queue: submitScan, flushOfflineQueue, submitScanWithGps
    gps.js                # Haversine, radius/accuracy rules, floor/altitude logic
    qr.js                 # QR payload + data-url builder
    labelExport.js        # Printable checkpoint label PNG composer
    incidentReports.js    # Attachment validation/upload (5 files, 10 MB each), storage paths
    incidentReportPdf.js  # Client-side incident PDF
    scanApproval.js       # Manual scan approval (approver allowlist + db flag)
    device.js             # isIOS, supportsWebNfc, preferredScanMode
  pages/                  # One file per route (see §9)
  pages/dev/              # DEV-only visual harnesses (excluded from prod builds)
supabase/
  schema.sql              # Base schema (applied manually long ago)
  migrations/             # 002…031 numbered SQL files — see §14 warning
                          # 031: signup role hardening (user_metadata role clamped to
                          # guard/client), clock-out passes from anywhere, guards.hourly_rate,
                          # scans(guard_id, scanned_at DESC) index
  functions/              # Edge functions (Deno): create/delete guard+client, list-clients,
                          # submit-incident-report, publish-schedule, roster-alerts
```

## 4. Environments & infrastructure

- **Supabase project**: `vktxadadhnrcuxtubzxr` ("Securepatrol"), region `ca-central-1`.
  Client env in `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- **Hosting**: Vercel (SPA rewrite in `vercel.json`). App currently on a `*.vercel.app` URL.
- **Email**: Resend. Sender currently `onboarding@resend.dev` → **delivers only to the
  account owner's inbox** until `send.prodsec.ca` is verified. Senders come from env:
  `INCIDENT_REPORT_FROM`, `SCHEDULE_FROM`, recipients `INCIDENT_REPORT_TO`, `ROSTER_ALERTS_TO`.
- **DNS facts (important)**: `prodsec.ca` nameservers + company email (MX) are at **Bell
  Canada Hosting** — NOT Vercel. Never move nameservers. Website cutover = change the
  A record (`69.156.240.29` → Vercel `76.76.21.21`); Resend = add records for the
  `send.prodsec.ca` subdomain at Bell.
- **Deploy commands**: `npm run build` (Vercel builds on push);
  `npm run deploy:client-functions`, `deploy:schedule-function`, `deploy:alerts-function`
  for edge functions.
- **Dev**: `npm run dev` → http://localhost:5173. Visual harnesses at `/dev/roster`,
  `/dev/admin`, `/dev/client`, `/dev/guard` and `/dev/reports` (mock data, no login
  needed; DEV builds only) — see §9.

## 5. Roles & auth

`profiles.role ∈ super_admin | admin | guard | client`. Guards and clients are tied to
exactly one site via `profiles.site_id`. Admins own sites via `sites.admin_id`
(super_admin sees all).

`useAuth()` exposes: `user, profile, loading, signIn, signOut, isAdmin, isGuard,
isClient, isSuperAdmin, canApproveScans, canManageShiftClock, refreshProfile`.
The two `can*` flags come from profile columns / email allowlist and gate the
Operations nav items (Shift Clock, Incidents, Approve).

`ProtectedRoute` props: `requireAdmin | requireGuard | requireClient`. Wrong role →
redirect to their home. Inactive profile (`active=false`, non-super-admin) → red
"Account Inactive" screen. Loading → centered brand spinner.

Guard identity lives in TWO rows: `profiles` (name/role/site/active) + `guards`
(**email** — this is where schedule/alert emails go; `*@guard.local` = placeholder,
email functions skip it).

## 6. Design system

> **⚠️ 2026-07-09 (later): DARK OPS supersedes the light spec below for ALL portals.**
> Tokens now live in `src/index.css` `@theme`: surfaces `canvas #1A1A1E / surface #27272A /
> surface-2 #3F3F46 / inset #18181B / paper #FAFAFA`; accents `accent-orange #F59E0B,
> accent-cyan #A5E8F5 (blocks) / accent-cyan-line #67E8F9 (strokes), accent-green, accent-red`;
> text `ink / ink-2 #A1A1AA / ink-3 #52525B (decorative only — fails contrast for body text)`.
> Primitives: `.dk-card .dk-inset .dk-cta` (white pill CTA) `.dk-btn-2` (glass) `.dk-label`
> `.dk-pill-ok/.dk-pill-bad` `.hatch-empty` (empty schedule cells). **No drop shadows** — 1px
> white/5 borders + inset top highlight. The `sp-*` classes were REDEFINED dark, so guard app
> and modals inherit automatically. Cyan hero KPI = only cyan card per page. Full pixel spec:
> `master-ui-spec-workforce-management.md` + `securepatrol-dark-ui-adaptation-plan.md`.
> The "enterprise light" section below is HISTORICAL — do not use for new work.
> **Themes (2026-07-11): exactly four** — Night, Day (appearance) + Forest, Sky (moods).
> Midnight/matte, Graphite, Ivory and Studio Glass were removed; `THEME_ALIASES` in
> ThemeSwitcher.jsx maps retired ids to night/day so stored preferences don't break.

### Fonts
- Body: **DM Sans** (`--font-sans`); Headings h1–h3: **Instrument Sans** (`--font-display`),
  `tracking-tight`. Loaded via Google Fonts import in `index.css`.

### Color tokens (`@theme` in `src/index.css`)
| Token | Hex | Use |
|---|---|---|
| `navy-950/900/800/700/600` | `#060d18 / #0a1628 / #0f2137 / #152a45 / #1e3a5f` | Guard top bar, dark overlays, login left panel |
| `brand-50/100/500/600/700` | `#eef4ff / #d9e6ff / #3b6bdb / #2b55c0 / #2348a8` | Legacy brand blue (guard app buttons, spinners) |
| `gold-400/500/600` | `#d4af37 / #b8962e / #9a7b26` | Accent (login subtitle) |

### The 2026-07 "enterprise light" spec (admin + client portals)
Newer screens follow this exactly — **use these tokens for all new admin/client UI**:
- App background `bg-gray-50` (#F9FAFB); cards/sidebar pure `bg-white`
- Borders `border-gray-200`; internal dividers `border-gray-100` / `divide-gray-50`
- Radius `rounded-xl` (12px) on cards; `rounded-lg` on buttons/inputs/nav items
- **No shadows** — separation by border. Hover-only: `shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)]`
- Primary CTA: `bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-medium`
- Micro-copy (table headers, group labels, metric labels): `text-[10px]`–`text-xs`,
  `font-semibold uppercase tracking-wider text-gray-400/500`
- Status pill: `bg-green-50 text-green-700 text-xs font-medium px-2.5 py-0.5 rounded-full`
  + 1.5px solid dot. Red variant for inactive/failed.
- KPI card anatomy: icon chip (h-9 w-9 `rounded-lg`, tinted bg e.g. `bg-blue-50 text-blue-600`)
  \+ `text-sm text-gray-600` label on one row → value `mt-4 text-3xl font-bold tracking-tight
  text-gray-900` → hint `mt-1 text-xs text-gray-400`. Icon chip tints: blue/violet/teal/orange.
- Site-card metrics bar: single `bg-gray-50 rounded-lg p-3` strip, 3 columns with
  `divide-x divide-gray-200/70`; value `text-base font-bold` over `text-[10px]` uppercase label;
  **compliance renders `text-red-600` when 0**.
- Warning banner: `border-amber-200 bg-amber-50 text-amber-900 rounded-xl px-4 py-3 text-sm`.

### Legacy `sp-*` classes (still used across guard app + modals + older pages)
`sp-card` (rounded-2xl white, soft slate shadow) · `sp-card-elevated` · `sp-input`
(rounded-xl, brand focus ring) · `sp-label` (uppercase tracked xs) · `sp-btn-primary`
(brand-600, rounded-xl, shadow) · `sp-btn-secondary` · `sp-btn-ghost` · `sp-page-header`
· `sp-stat-card` · `sp-nav-link(-active)` (dark bar links) · `sp-logo-frame(-lg)`.
When restyling an admin/client page to the new spec, replace these with the spec
tokens above; guard app keeps them.

### Modals / bottom sheets
Pattern (ShiftSheet, SiteHoursModal): fixed inset overlay `bg-navy-950/50 backdrop-blur-sm`,
sheet slides bottom on mobile (`items-end`, `rounded-t-3xl`) and centers on ≥sm
(`sm:items-center`, `sm:rounded-3xl`), `max-w-lg/md`, internal `p-6`, click-outside closes.

### Shift chip colors (Roster)
`SHIFT_COLORS = blue | violet | teal | amber | rose` → chip = white card with
`border-l-4` in the color + tinted bg (`bg-{color}-50/80`). Draft = amber dot + "Draft";
acknowledged = small green check; conflict = `ring-2 ring-red-400/70` + red triangle.

## 7. Layout shells (`src/components/Layout.jsx`)

### SidebarLayout — admin & client portals
- **Desktop**: fixed left sidebar `w-[260px]`, white, `border-r border-gray-200`.
  Content `lg:pl-[260px]`, page padding `px-10 py-8`, **no max-width** (fluid grid).
- **Brand header** (top of sidebar): `Logo size="sm"` + "SecurePatrol" (`text-base font-bold`)
  over "PRODUCTIVE SECURITY" (`text-[10px] uppercase text-gray-400`) + **collapse button**
  (`PanelLeft` icon, `aria-label="Collapse sidebar"`).
- **Collapse behavior**: sidebar `-translate-x-full`, content `lg:pl-14`; a floating
  reopen button (`aria-label="Open sidebar"`, fixed left-4 top-4, white bordered) appears.
  State persisted in `localStorage['sp-sidebar-collapsed']`.
- **Nav groups** (label `text-xs uppercase tracking-wider text-gray-400 mb-2 px-3`; items
  `flex gap-3 px-3 py-2 text-sm text-gray-600 rounded-lg`, active `bg-gray-100 text-gray-900 font-medium`, icons h-4 w-4 stroke-2):
  - **Admin**: (no label) Overview `/admin`, Roster `/admin/roster` · **SITE** Sites
    `/admin/sites`, Live Map, Checkpoints, Guards, Clients · **PAYROLL** Payroll
    `/admin/payroll` · **INSIGHTS** Reports, Alerts · **OPERATIONS** (conditional on
    can-flags) Shift Clock, Incidents, Approve. (A sidebar-embedded sites list was tried
    2026-07-11 and removed same day — too many sites, cluttered; the directory page won.)
  - **Client**: (no label) Scan History `/client` · **SITE** Coverage, Shift Clock ·
    **OPERATIONS** Incidents · **INSIGHTS** Reports
- **Sidebar footer**: SyncIndicator, then profile row — avatar circle (`bg-blue-100
  text-blue-700` initials) + name (`text-sm font-semibold`) + role (`text-[10px]` uppercase:
  "Administrator"/"Client") + logout icon button.
- **Mobile (<lg)**: sticky white top bar (hamburger → slide-over drawer of the same sidebar,
  overlay `bg-gray-900/30 backdrop-blur-sm`).

### GuardLayout — guard portal (intentionally different: dark, mobile-first)
Sticky `bg-navy-900` top bar: framed logo left; centered nav links (Dashboard, Scan,
Schedule, Report, History) on ≥md; right side SyncIndicator (dark), name + "FIELD GUARD",
logout. <md: hamburger dropdown panel. Content `max-w-7xl px-4 py-8`.

### PageHeader (every page's first element)
`mb-8`, flex between: H1 `text-2xl sm:text-3xl font-bold tracking-tight text-gray-900`
(+ display font via base h1 style), subtitle `mt-1 text-sm text-gray-500 max-w-2xl`,
right-side `action` slot for the page's primary button.

## 8. Database schema (Supabase Postgres, RLS on everything)

Base tables (`schema.sql`): 
- **profiles** (id=auth.users.id, name, role, site_id, active, can_approve_scans, can_manage_shift_clock)
- **sites** (name, address, admin_id, `patrol_interval_minutes` int default 120,
  `operating_hours` jsonb — per-day `{start,end}` or null=closed; null column = company
  default Mon–Fri 11:00–20:00, Sat 10:00–17:00, Sun closed)
- **floors** (site_id, floor_number, floor_name)
- **checkpoints** (floor_id, name, lat/lng, radius, active, `checkpoint_role ∈ patrol |
  shift_clock_in | shift_clock_out`)
- **guards** (id=profile id, name, **email**, site_id, active) — patrol/email metadata
- **scans** (checkpoint_id, guard_id, scanned_at, guard_lat/lng, distance_metres,
  status pass|fail, sync_method realtime|offline_sync)
- **alert_configs** (per-checkpoint: minutes_until_alert, enabled) + **alerts** (log)
- **guard_shift_adjustments** (guard_id, site_id, shift_date, clock_in_at, clock_out_at,
  note — "Statutory holiday — X" prefix drives stat-holiday logic)
- **incident_reports** (guard_id, site_id, description, gps, attachments jsonb,
  email_sent_at/email_error) + storage bucket `incident-photos`

Roster tables (migration 025):
- **shifts** (site_id, guard_id nullable → **null = open shift**, starts_at, ends_at,
  break_minutes, status `draft|published|cancelled`, notes, color, recurrence_id,
  published_at, acknowledged_at, claimed_at, created_by). Drafts invisible to guards/clients.
- **shift_recurrences** (frequency weekly|biweekly|monthly) — series are materialized rows
- **shift_templates** (site_id nullable, name, start_minutes, duration_minutes, break, color)
- **schedule_publications** (audit: who published what range, emails_sent, email_error)
- RPCs: `claim_open_shift(uuid)` (atomic `WHERE guard_id IS NULL` = race-safe; checks role,
  site, overlap) and `acknowledge_shift(uuid)` — both SECURITY DEFINER.

Automation tables (migration 026):
- **alert_events** (site_id, shift_id, guard_id, event_type `late|no_show|stale_patrol`,
  message, acknowledged) — written by roster-alerts function, admin-readable
- **timesheet_approvals** (guard_id, site_id, week_start, hours_snapshot, approved_at,
  UNIQUE(guard_id, week_start))
- pg_cron job `roster-alerts-every-10min` → `net.http_post` to the roster-alerts function

RLS helpers used everywhere: `get_user_role()`, `get_user_site_id()`, `user_owns_site(id)`.
Pattern: admins FOR ALL via ownership; guards/clients narrow SELECTs; guard writes via
SECURITY DEFINER RPCs, never direct UPDATE policies.

## 9. Page-by-page reference

### Public
**`/` — Home.jsx (marketing homepage, prerendered).** Light "paper" sales page for
non-technical Canadian guard-company owners (benchmark: guardowlco.com): hero with a **live
shift demo** (guard phone scans → client portal feed fills → late alert rises and clears;
pausable) → module strip → **one night** pinned scroll story (scroll = clock; night turns to
day at 08:40; clickable time rail; plain list without JS / reduced motion) → **how it works**
simulator (put tags on a building cutaway, walk the round, send the client report) → **old way vs Kronus** switch (dark
until switched, then paper) → **walk the round** flashlight patrol (dark; tap 5 tags, client
feed fills, lights come on) → **product tour** tabs → **your client asks** chat → **GPS
tracking** replay map (light; geofence on clock-in/out only, tap proves the patrol) →
**savings calculator** → industries → pricing → FAQ → dark demo form + footer.
- **All copy lives in `src/marketing/content.js`** (also feeds the JSON-LD, incl. FAQPage). Rule:
  only claim what the code does — no accounting sync, deductions CPP + EI only, no "AI" (use
  "smart"/"automated"), GPS = per-scan/clock-in only (no continuous vehicle tracking).
- **Styles:** `src/marketing/marketing.css` (plain CSS scoped to `.mk`, not Tailwind) so the same
  page renders identically as static HTML and inside the React app.
- **Interactivity:** `src/marketing/enhance.js` (vanilla, no React state) — live demo loop, switch,
  tabs, map replay, calculator, nav state, billing toggle, demo form. Loops stop off-screen and
  under reduced motion. Form inserts into `demo_requests` (migration 051) via PostgREST with
  the anon key; on failure it opens a pre-filled `mailto:` so no lead is lost.
- **Build:** `npm run build` = SPA build + `vite build --ssr src/marketing/entry-server.jsx` +
  `scripts/prerender.mjs` → `dist/index.html` is real HTML (meta, OG, canonical, JSON-LD),
  `dist/app.html` is the SPA shell (noindex), plus `sitemap.xml`. `vercel.json` rewrites every
  non-file route to `/app.html`. Signed-in visitors hop to `/app` (PortalRedirect).
  **Capacitor uses `npm run build:app`** (no prerender) so the native app's index stays the SPA,
  and `HomeRedirect` never shows marketing inside the native shell.
- Screenshots in `public/marketing/` come from the `/dev/*` harnesses with sample names swapped
  in; `public/og-image.png` is the 1200×630 share card. `public/robots.txt` blocks the portals.

**Keyword landing pages — Landing.jsx (prerendered).** `/guard-tour-app`, `/gps-guard-tracking`,
`/security-guard-scheduling-software`, `/incident-reporting-software`,
`/security-guard-software-toronto`. One search intent each: keyword title/H1/description,
breadcrumbs, a "what is it" answer (featured-snippet bait), six benefits, one hands-on demo
(simulator / flashlight patrol / calculator / client chat / product tour), price band, own FAQ,
related-page links, demo form. Copy in `src/marketing/pages.js`; shared sections in
`src/marketing/sections.jsx` (Home uses them too). Built to `dist/<slug>/index.html` with
WebPage + BreadcrumbList + FAQPage + SoftwareApplication + Organization JSON-LD, hreflang
en-CA, and listed in `sitemap.xml`. **Adding a page = add it to `pages.js`, `slugs.js`,
`vercel.json` rewrites and `MARKETING_PATHS` in `public/sw.js`.**
- **IndexNow:** key file `public/<key>.txt`; after a deploy is live run `npm run indexnow`
  to tell Bing/DuckDuckGo/Yahoo/Copilot every page changed.

**Document pages — DocPage.jsx (prerendered).** `/privacy` (privacy policy) and `/support`
(help + account deletion). Copy in `src/marketing/docs.jsx`, slugs in `DOC_SLUGS`
(`slugs.js`); same vercel.json / sw.js sync rule as landing pages. Inside the iOS app they
render as SPA routes with a plain ← Back bar instead of the marketing header/footer, and the
sign-in card links to both (Apple wants the policy reachable in-app). **The privacy policy
was written against the code on 2026-11-16 — any change to what is collected, who can see
it, or which service processes it must update `docs.jsx` (and the App Store privacy
answers) in the same change.**

**`/login` — Login.jsx.** Split screen: left navy panel (hero logo, product pitch, three
feature bullets, gold "PRODUCTIVE SECURITY INC." accent), right form card — EMAIL/PASSWORD
(`sp-label`+`sp-input`), full-width `sp-btn-primary` **"Sign in to SecurePatrol"**. On auth →
HomeRedirect routes by role (`/admin`, `/client`, `/guard`).

### Admin portal (SidebarLayout)
**`/admin` — AdminDashboard "Overview".** Header action: **"+ New Site"** (blue-600 CTA)
→ inline create form (name+address, Create/Cancel). KPI row (4 cards): Sites, Active guards
(hint: unassigned count), Scans today (sum), Avg compliance. Amber banner when guards are
unassigned (links to Guards). Site cards grid (2-col): building icon + name/address (links
to site dashboard); action icons top-right — **Clock** (opens SiteHoursModal), **Trash**
(delete site w/ confirm listing what's destroyed), **ChevronRight** (open); schedule strip
(clock icon + `describeOperatingHours`); ASSIGNED GUARDS list; gray metrics bar
(Checkpoints / Scanned today / Compliance, red at 0%). Auto-refreshes on window focus.
NOTE: Guard Assignments table was removed from this page (2026-07-09) — management lives in /admin/guards.

**`/admin/roster` — AdminRoster "Roster".** Header action: **"Publish N drafts"** (primary;
disabled when 0 → "All published"). Toolbar: site select (if >1), week nav (‹ Today ›),
week-range label, Week/Fortnight toggle (dark pill), **"Copy last week"**. Stats strip
(hours scheduled, guards scheduled, open count, conflicts count). **RosterGrid**: sticky
header (day columns, today tinted), amber **Open shifts lane**, guard rows (name + weekly
hours, red if >40h). Cells: click empty → ShiftSheet create (seeded 9:00); click chip →
edit; **drag chip to any cell** → move day/reassign guard (optimistic + reload). Chips
show time range, hours, Open/Draft badges, ack check, conflict ring+tooltip.
**ShiftSheet** fields: template quick-chips, Assign to (Open shift option), Date/Start/End
(end ≤ start ⇒ "+1 day" overnight), break minutes, 5 color swatches, repeat
(weekly/biweekly/monthly × occurrences), notes; edit mode adds Delete + "Delete series".
Live: refetches on focus + Supabase realtime on shifts/profiles. Publish → edge function
(emails + .ics) with silent DB fallback if function missing.

**`/admin/sites` — AdminSites "Sites".** Site directory built for many sites: big
autofocused search (name/address, live count), red banner totalling sites without GPS,
then one row per site — building icon, name + address, assigned-guard count, geofence
badge (green pill + radius, or red "No GPS" — every site is geofenced for clock-in/out),
chevron → `/admin/site/:id`.

**`/admin/site/:id` — SiteDashboard.** "← Back to overview" link; ClientShiftBar (date
picker + shift stats); live scan feed + guard clock table for one site. Respects site hours.

**`/admin/site/:id/live` — LiveFeedPage.** Full-page realtime scan feed for a site.

**`/admin/checkpoints` — CheckpointManager "Checkpoints".** Site selector; **"Create floor"**;
per floor: **"Create checkpoint"** (name + **"Use my current GPS location"** — captures
device GPS; checkpoint_role select patrol/clock-in/clock-out). Table rows: copy-UUID button
("Copy full UUID for NFC tag" — used with NFC Tools app), **QR print** button ("Generate &
print QR label" → QrPrintModal with PNG label download/print), rename (pencil→save/cancel),
delete. This page is the source of checkpoint IDs written to physical NFC tags.

**`/admin/guards` — GuardManager.** Guard list; create guard (name/email/password → edge
function `create-guard`); assign-to-site select; **"Remove guard permanently"** (edge fn
`delete-guard`, fallback to table deletes). Guard emails here = login + schedule emails.

**`/admin/clients` — ClientManager "Client Manager".** Same pattern via `create-client` /
`list-clients` / `delete-client` edge functions; assigns client login to a site.

**`/admin/reports` — Reports "Reports".** Patrol scans only (site+date filters; CSV + PDF
export buttons; stat cards total/passed/failed; scan table; "Guard hours → Payroll" link).
The old Guard-hours tab moved to `/admin/payroll` (2026-07-11).

**`/admin/payroll` — AdminPayroll "Payroll".** The payroll department's home. Shared filter
bar (site, pay-period from/to, **Exact / 15-min rounding** toggle — defaults to 15-min).
Two tabs: **Guard hours** (the report formerly in Reports: Payroll CSV weekly
regular/OT/stat split + approvals column, daily CSV, PDF, per-guard total cards with OT
badge, detail table) and **Paystub generator** — per guard with hours in the period: hourly
rate input (persisted to `guards.hourly_rate`, migration 031; session-only with an amber
warning if the column is missing), **percentage-based statutory deductions** — Net = Gross −
(Gross × EI%) − ((Gross − exemption) × CPP%) − other fees; defaults EI 1.63%, CPP 5.95%
over $134.62/period ($3,500/yr ÷ 26), all three editable in a settings strip; only "Other
fees" is a typed per-guard dollar amount — live Gross/Deductions/Net line, **Paystub PDF**
per guard + **All paystubs (PDF)** (one page per guard). The PDF is a **Dayforce-style
statement** (`src/lib/paystub.js`): company logo top-left (fetched from `/logo.png`,
cached), PRODUCTIVE SECURITY INC. letterhead, employee/pay-period blocks, one bordered
grid with **Current + YTD** column groups and Earnings (REG/OT/STAT with hours+rate) /
Taxes (E.I., C.P.P., Other) / Net Pay sections, employer-messages box. YTD is computed
from real punches (Jan 1 of the period's year → period end; cached per site+period).
Third tab **Invoice generator** (`src/lib/invoice.js`): bill a client for extra services —
invoice #/date/due, bill-to, line items (description × qty × rate, add/remove), tax %
(HST 13 default), notes; letterheaded **Invoice PDF**. Nothing persisted — the PDF is the
artifact. Both PDF builders export `build*Doc` for Node testing (named `{ jsPDF }` import
works in both browser and Node). Hours derive from clock punches +
`guard_shift_adjustments`, windowed by per-site operating_hours.

**`/admin/alerts` — Alerts.** Per-checkpoint alert configs (minutes_until_alert, enabled
toggle) + recent alerts log. (Roster alert_events currently email-only — surfacing them
here is a natural TODO.)

**`/admin/approve-scan` — ScanApproval "Approve Scan"** (gated `canApproveScans`). Manually
record a pass scan for a guard at a checkpoint (note field) — used when GPS fails; logs
approver.

**`/admin/shift-clock` — AdminShiftClock** (gated `canManageShiftClock`). Date + site pick;
per-guard clock-in/out rows derived from scans; **edit** any row (manual times = writes
`guard_shift_adjustments`), mark **statutory holiday** (credits full scheduled hours).
Respects per-site hours.

**`/admin/incidents` — AdminIncidents "Incident reports".** Cards show an email badge:
green "Emailed" (`email_sent_at`) or red "Email failed — hover for reason" (`email_error`
tooltip; the report itself is always stored). Note: while Resend is sandboxed
(`onboarding@resend.dev`), `INCIDENT_REPORT_TO` must be the Resend account owner's inbox
or every send fails. Create-guard/create-client errors surface via `src/lib/fnError.js`
(reads the real message out of FunctionsHttpError.context). List of guard-submitted
incidents: description, GPS, attachments (ImageLightbox for photos), email status; edit
capability per migration 023.

### Guard portal (GuardLayout — dark top bar)
**`/guard` — GuardDashboard "Patrol Dashboard".** **Locked portal (2026-07-11):** clock
state comes from `useGuardClockStatus` (latest clock punch). Clocked OUT → the page shows
ONLY the ClockInCard + a lock notice (schedule stays reachable). Clocked IN → full
dashboard: GuardClockedInPanel, ClockInCard, NextShiftCard, Scan checkpoint / Report
incident buttons, ClientShiftBar, scan history table, checkpoint status cards.
**ClockInCard is a traffic light** (card border + pill + button): grey = off duty /
before the window, yellow = 15-min early window, green = on duty (clocked in), red =
late for clock-in or overdue clock-out. Clock-IN requires the site geofence;
**clock-OUT works from anywhere** (GPS recorded for audit only — trigger passes it,
migration 031). More clock behaviors (2026-07-11):
- **Early clock-out confirm**: punching out >15 min before shift end opens an amber
  confirm panel — "still on shift, sure?" + a required reason (min 3 chars), stored on
  the clock-out scan's `approval_note` and shown to admins in Shift Clock ("Early out: …",
  via `clockOutNote` from `computeGuardShiftForDay`).
- **Instant portal lock**: `useGuardClockStatus` is a module-level shared store — one
  state for Layout nav, ClockGate, and dashboard, so a punch anywhere locks/unlocks the
  whole portal (incl. sidebar links) immediately, no 60s poll lag.
- **Shift over ≠ late**: once today's window has passed, the card goes grey and shows
  the guard's next published shift ("Next shift: tomorrow 9:00 PM at X — clock-in opens
  8:45 PM", via `fetchNextShift`) instead of "you're late".
- **New hires**: the no-site screen still renders ClockInCard, so Face ID can be
  enrolled with no site or schedule assigned.
- **Handoffs**: clock state is strictly per-guard — guard B clocks in normally while
  guard A is still on shift; both rows appear in Shift Clock.

**`/guard/scan` — ScanScreen.** **NFC only** (QR scanning retired 2026-07-11; checkpoints
are physical NFC tags — `html5-qrcode` and QRScanner.jsx were removed). NFCScanner:
**"Start NFC Scan"** → Web NFC read → checkpoint UUID → GPS captured for audit →
`submitScanWithGps` (NFC taps trusted server-side) → `/guard/scan/result`. Non-NFC
browsers (all iOS) see an info banner pointing to Face ID clock-in; iPhone tap-to-scan
arrives with the Capacitor wrap. Offline: scan queued locally, syncs on reconnect.

**`/guard/scan/result` — ScanResult.** Big green Verified / red Failed state, distance,
checkpoint name, "Scan another" / back-to-dashboard actions.

**`/guard/schedule` — GuardSchedule "My Schedule".** Range toggle **2 weeks / Month**.
TimesheetCard ("Last week's timesheet · Xh scheduled" + **"Approve hours"** → insert
timesheet_approvals; shows "Signed off ✓"). Amber **"Available shifts — first come, first
served"** card with **Claim** buttons (race-safe RPC; loser sees "just claimed"). Day-grouped
shift cards with time range, site, hours, notes + **Confirm** per shift (acknowledge RPC).

**`/guard/incident` — GuardIncidentReport "Site incident report".** Description textarea,
attachment picker (≤5 files, 10 MB each; images/PDF/DOCX), GPS auto-capture, submit →
`submit-incident-report` edge function → stores + emails admin (Resend). Send button has
loading state (was a past UX fix — keep it obviously tappable).

**`/guard/history` — GuardHistory.** Today's scans for the logged-in guard (list).

### Client portal (SidebarLayout)
**`/client` — ClientDashboard "Scan History".** Date-picked scan table for their site +
shift stats bar; realtime insert updates.
**`/client/coverage` — ClientCoverage "Coverage".** Week nav (‹ label ›); emerald **"On duty
now"** banner (live from published shifts); 7 day cards listing guard + time range
(today ringed). Read-only.
**`/client/checkpoints` — ClientCheckpoints "Shift Clock".** ClientShiftClock: per-guard
clock-in/out + hours for chosen date; checkpoint list.
**`/client/incidents` — ClientIncidents "Incident reports".** Read incidents for their site;
photo lightbox; PDF export of an incident.
**`/client/reports` — ClientReports.** Scan history + guard-hours reports w/ CSV+PDF
export for their site (same engines as admin Reports, site-locked, uses site hours).

### Dev harnesses (DEV builds only, no auth)
`/dev/roster` — RosterGrid + ShiftSheet with mock guards/shifts/conflicts.
`/dev/admin` — sidebar shell + spec components with mock data. **Use these to screenshot
UI changes** (headless browser) without credentials.
`/dev/client` — client dashboard surfaces (shift bar, clock-ins, activity, live feed).
`/dev/guard` — guard portal on a phone: identity + shift status, the shift clock on duty
(`?state=ended` backdates the shift so the card goes red), scan history and checkpoint
cards. `?view=incident` renders the real `GuardIncidentReport` page — it needs no session
because it only touches Supabase on submit.
`/dev/reports` — the real `ClientReports` (`?view=hours` for the pay-period tab) and
`ClientIncidents` (`?view=incident`), fed by a seeded July dataset through the `demo` prop
those two pages accept. The prop seeds every row the page would have fetched and
short-circuits the queries, so the harness renders the shipping page rather than a
look-alike that can drift. **This is the seam to use when a marketing screenshot has to
show a real product screen.**
`/dev/admin-scale` — **admin Overview at scale**: the real Overview widget tiles
(Compliance/Rounds/Scans/Clock/Feed/Coverage/Workforce/Alerts), coverage + activity charts,
all 15 site cards and the day's alerts, computed from the /dev/scale dataset's last day.
Re-roll button reseeds; "Logic checks" links to /dev/scale.
`/dev/scale` — **scale + logic test harness**: seeded generator (`pages/dev/scaleData.js`)
builds 40 guards × 15 sites × 14 days of punches (late/no-show/forgot-out/early-out-with-
note/stat-holiday/adjusted/overnight scenarios) and runs them through the REAL payroll,
rounding, OT, paystub and punch-state code, asserting 18 invariants on the page (all-green
banner or red failures). Re-roll button changes the seed. This harness caught the
overnight-shift bug fixed 2026-07-11: `shiftBounds`/`scheduledClockOutAt`/`fixedShiftHours`
now roll the end to the next day when `end <= start` — before that, 20:00→06:00 sites
produced negative hours and dropped evening scans.

## 10. Edge functions & automation

| Function | Trigger | What it does |
|---|---|---|
| `create-guard` / `delete-guard` / `create-client` / `delete-client` / `list-clients` | Admin UI | Auth-user + rows management with service role |
| `submit-incident-report` | Guard UI | Stores incident, downloads attachments, emails admin (Resend, attachments inlined) |
| `publish-schedule` | Roster **Publish** | Verifies caller is admin → flips drafts→published in range → per-guard Resend email with **.ics calendar attachment** + open-shift broadcast → logs to schedule_publications. Client falls back to direct DB publish (no emails) if undeployed |
| `roster-alerts` | **pg_cron every 10 min** | Detects: **late** (≥10 min after published start, no clock-in scan), **no_show** (≥30 min), **stale_patrol** (clocked in but no scan for > site `patrol_interval_minutes`). Dedupes via alert_events, inserts events, sends one Resend digest to `ROSTER_ALERTS_TO`/`INCIDENT_REPORT_TO` |

Realtime channels: scans inserts (LiveFeed, useClientSiteData), shifts+profiles changes
(AdminRoster). Offline: `offlineQueue.js` localStorage queue; SyncIndicator polls count
every 5 s; flush on `online` event, app load, and dashboard mount.

## 11. Feature status

### Live now
Three portals · NFC checkpoint taps (GPS logged, never the proof) · offline queue · shift clock via
clock-in checkpoints · manual adjustments + stat holidays · incident reports w/ attachments
+ email + PDF · Roster (drag-drop scheduling, templates, recurrence, conflicts,
draft→publish w/ .ics emails) · open-shift claim (race-safe) · shift confirm ·
late/no-show/stale-patrol auto-alerts (10-min cron) · payroll (15-min rounding, OT split,
accounting CSV) · timesheet sign-offs · client coverage view · per-site operating hours
(editable) · realtime + focus refresh · enterprise-light sidebar shells (admin + client,
collapsible) · lazy-loaded routes.

### Built, awaiting a one-time step
- **Mobile patrol routes + live GPS (2026-12-09)** → run `supabase/migrations/053_mobile_patrol.sql`.
  `/admin/map` gains a **Patrol routes** card (`src/components/map/RoutePanel.jsx`): build an
  ordered route of owned sites (dropdown or click a site label), "Best order" (nearest-neighbour +
  2-opt, `src/lib/map/routeMath.js`, self-check `node scripts/check-route-math.mjs`), distance and
  a drive estimate (straight line × 1.3 at 35 km/h), assign a guard; stops tick off from that
  guard's pass scans at each site today. The guard sees "Your route" (`GuardRouteCard`) with
  directions links; while clocked in **with the app open** the guard app pings `guard_pings`
  every 2 min (`useRoutePings`) and the map draws it as live trail/last position. Only route
  guards are pinged; clients never see pings; route guards may tap checkpoints at every route
  stop while they hold a published shift. Privacy policy (`docs.jsx`) updated to match — **App
  Store privacy answers must say location is collected during a shift for route guards.**
  Background tracking = native Capacitor plugin, not built. Dev harness: `/dev/routes`.
- **Map tiles:** CARTO's free basemaps return an "API key required" tile for every request
  (seen 2026-12-09) — the Live Map now uses OpenStreetMap tiles darkened in CSS
  (`src/lib/map/tiles.js`, `.kr-dark-tiles`). Move to a keyed provider if traffic grows.
- **Guards read only their own scans** → run `supabase/migrations/052_guards_read_own_scans_only.sql`.
  The base policy let a guard read every scan (with GPS) at their home site; the privacy
  policy says other guards can't see your location. Clients/admins unchanged.
- **Homepage demo leads** → run `supabase/migrations/051_demo_requests.sql` in the SQL editor.
  Until then the form falls back to the visitor's email app. Leads are read in Table Editor →
  `demo_requests` (admin-only RLS). Confirm `hello@kronus.space` actually receives mail.
- **Real guard email delivery** → verify `send.prodsec.ca` in Resend (records at Bell DNS),
  then set `SCHEDULE_FROM` / `INCIDENT_REPORT_FROM` secrets to `@send.prodsec.ca` senders.
- Custom domain for the app (`app.prodsec.ca` CNAME → Vercel).

### Planned roadmap (in intended order)
1. **UI/UX sweep**: bring remaining admin/client pages (Reports, Checkpoints, Guards,
   Clients, Shift Clock, Incidents, Alerts, client pages) fully onto the §6 enterprise-light
   spec. Guard app later gets a soft-card mobile redesign (reference: mint healthcare app —
   rounded cards, camera frame w/ corner brackets) recolored to brand.
2. **Face clock-in**: camera-based enrollment + verify screens (MediaPipe landmarks +
   on-device embeddings; consent gate; NFC/PIN fallbacks). WebAuthn passkey as fast path.
   Designed, not built. UI: FaceEnrollIntro → FaceEnrollCapture (3 angles) →
   FaceVerifySheet at clock-in (% progress) → fallback chooser.
3. **Web push notifications** (service worker + VAPID + subscriptions table): open-shift
   broadcasts, patrol reminders to guards, publish notifications. iOS requires
   installed-PWA; full fidelity arrives with native wrap.
4. **Capacitor wrap of guard app** (user has Apple dev account): native Face ID
   (LocalAuthentication), **Core NFC on iPhone**, background geofencing + live guard map,
   APNs push. Ship via Xcode → App Store Connect → TestFlight → review. Admin/client stay web.
5. Nice-to-haves discussed: alert_events surfaced in `/admin/alerts`, guard-hours variance
   (scheduled vs actual) on payroll PDF, schedule diff emails on republish.

## 12. Conventions & guardrails for future work

- **New pages**: lazy-import in `App.jsx`, wrap in `ProtectedRoute`, add nav item in
  `Layout.jsx` groups, use `PageHeader`, follow §6 tokens (admin/client) or `sp-*` (guard).
- **Data access**: add functions to `src/lib/*.js` (throw on error); never call supabase
  inline in components except trivial one-offs; keep RLS-first mindset — guard/client writes
  go through SECURITY DEFINER RPCs or edge functions.
- **Schema changes**: write `supabase/migrations/0XX_name.sql`. ⚠️ **NEVER run
  `supabase db push`** — remote migration history is empty (002–024 were applied by hand);
  push would re-run everything. Apply new migrations via the Supabase SQL editor (owner
  does this) or repair history first with explicit approval.
- **Emails**: always read sender/recipient from env vars; never hardcode; remember the
  resend.dev sandbox limitation.
- **Verification**: `npm run build` must pass; drive the UI headlessly (Playwright,
  browsers cached at `~/Library/Caches/ms-playwright`) against `/dev/*` harnesses or the
  login page; **look at the screenshots**. No test suite or linter exists — the build and
  the browser are the safety net. macOS note: no `timeout` cmd — poll with a `for`+`curl` loop.
- **Dates/times**: shifts stored as timestamptz (ISO); day-level payroll math is local-time
  via string `YYYY-MM-DD` + `shiftBounds`. Rounding: nearest 15 (never floor).
- Keep raw punches immutable — payroll rounding/OT are derived views, never overwrite.
