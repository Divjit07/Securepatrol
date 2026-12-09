# Kronus: competitor research and what to build next

Researched 2026-12-09. Covers prices, positioning, live ads, feature gaps and an AI-native roadmap.

**How much to trust it:** most competitors hide their prices. Figures marked *(3rd party)*
come from review sites or rival blogs, and may be stale or slanted. The ads were seen live
on 2026-12-09 in the Meta Ad Library and the Google Ads Transparency Center (region Canada).

---

## 1. The one-line read

The market has split in two. **Big suites** (TrackTik/Trackforce, Belfry) sell "one platform
for the whole back office" on quotes, per-site or per-employee prices, setup fees and annual
contracts. **Cheap patrol apps** (QR-Patrol, GuardsPro, GuardTrac) sell per-guard prices and
fewer modules. In 2026 every serious player now leads with **AI agents that chase missed
shifts and write reports**.

Kronus already does the suite jobs: patrols, scheduling, payroll, client portal and alerts.
It also has the only **flat price per company** in the market. That flat price is the wedge.
The gaps are **mobile patrol and dispatch**, **iPhone NFC**, **licence tracking and post
orders**, and **AI**.

---

## 2. Who charges what

| Vendor | Pricing model | Price | Notes |
|---|---|---|---|
| **TrackTik (Trackforce)**, Montreal | Quote; per site + modules | ~US$78–85 per site/mo, ~US$1,404 setup, 12-month minimum *(3rd party)* | Enterprise leader. Bought Silvertrac. Products include ReportPro AI, mobile patrol with route optimization, and nearest-guard dispatch with live ETA. |
| **Silvertrac** (now Trackforce) | Per device, quote | ~US$249/mo for 10 devices *(3rd party, conflicting)* | Strong in mobile patrol and parking enforcement. Has live GPS with off-route geofence flags. |
| **Belfry**, US | Per active employee, demo only | ~US$10–25 per employee/mo, US$500–15k setup *(3rd party)* | All-in-one: scheduling, payroll, billing and HR. **Belle AI Dispatcher** calls and texts guards about missed clock-ins (vendor says 86% of those guards then clocked in). Has a recruiting module. |
| **Guard Owl** | "Custom"; FAQ says from US$300/mo | ~US$25 per user/mo *(3rd party)* | Main homepage message: "all-in-one platform, run by AI agents". **Owly** is an AI voice agent that phones guards and lines up cover. Translates reports. Claims QuickBooks/Xero sync. |
| **GuardTrac** | Per user | US$7.50–10 per user/mo (published) | TracBot AI assistant, dispatch console, geofenced clock-in. |
| **GuardsPro** | Per user, 3-user minimum | US$5–10 per user/mo + US$1–2 add-ons | Live GPS, vehicle patrol, client portal. Scheduling and payroll cost extra. |
| **Guardix** | Per user | US$8.99–19.99 per user/mo *(3rd party)* | Has an AI assistant on every tier. |
| **OfficerReports** | Per site | US$60–70 per site/mo; mobile patrol US$40/site, 5-site minimum *(3rd party)* | Reports, tours and time and attendance. |
| **QR-Patrol** | Per guard, tiered | from ~US$3–11 per guard/mo *(3rd party)* | Cheap patrol-only app with SOS and geofence. |
| **Kronus** | **Flat per company** | **CA$99.99 / 149.99 / 199.99 per month**, 7-day trial, no card, cancel anytime | The only flat price per company. Payroll handles CPP and EI. Made in Toronto. |

**What the same customer pays each vendor.** Take a 25-guard company with 12 sites:

| Vendor | Monthly cost |
|---|---|
| OfficerReports | ~US$840 |
| TrackTik | ~US$960, plus setup |
| Guard Owl | ~US$625 |
| GuardTrac Pro | ~US$250 |
| Kronus Max | **CA$199.99** |

Put this comparison on the website. A price calculator would make it stronger.

**Risk to flag:** a flat price does not survive AI costs or 300-guard customers forever. Two options:

1. Keep the flat base price, and sell AI as a flat **"Kronus AI" add-on per company** (for example CA$79–99/mo).
2. Cap each tier by guards (for example up to 25 / 75 / unlimited).

Either way, "flat" stays true.

---

## 3. What their ads say, and what is winning

**Belfry (Meta video ads, running since Sep 2025, new versions May 2026):**
- The ads attack messy operations first: "Running operations across 5+ tools is burning hours
  and bleeding margin", and "bloated enterprise tools and duct-taped spreadsheets".
- Then they sell money outcomes: "stops OT bloat", "fill call-offs fast", and "payroll in hours, not days".
- The call to action is an **interactive demo** they map to your workflow.
- These ads have run for over a year. Advertisers keep ads that convert, so this is the strongest signal in this research.

**Trackforce (Meta, new Nov 2026):**
- A lead-magnet report on margins: "40% of firms are absorbing non-billable overtime"
  and "see where your firm measures up against 300+ others".
- Invoicing ads: "Shift data flows straight into invoicing … 100% accurate shift data, every invoice."
- 15 Google ads in Canada.

**Guard Owl (Google Search, Canada):**
- Headline: "Security Guard Patrol Software - AI Operating System for Guards".
- Description: "Real-Time Tracking And Smart Reporting".
- Call to action: "Request A Demo Today".

**What wins:**
1. **Money, not features.** Overtime, margin, billing accuracy, faster payroll. Nobody's ad says "NFC".
2. **"All-in-one, replace your 5 tools."** Every leader says it.
3. **AI agents that do work**: calling guards, filling shifts, writing reports. This is the 2026 headline.
4. **Interactive demo** or a benchmark report as the offer, not "free trial" alone.

**Kronus ad angles to test** (Meta and Google, Ontario and Canada):
- **"Flat CA$199/month. Not per guard. Not per site."** No competitor can copy this line.
- "Your client sees every patrol live, so they renew." This is a retention angle and the original Kronus promise.
- "Payroll with CPP and EI, straight from clock-ins", for the Canadian market.
- Search keywords to target: guard tour app, security guard software Canada, TrackTik alternative,
  mobile patrol software.

---

## 4. What Kronus has today, against the market

| Capability | Kronus | Market leaders |
|---|---|---|
| NFC guard tour, offline sync | ✅ Android. **No iPhone tap yet** | Android and iPhone |
| GPS-geofenced clock-in/out | ✅ | ✅ |
| Live map: geofences, last positions, trails, heat | ✅ | ✅ |
| **Mobile patrol routes** (multi-site, ordered, progress) | ✅ Built 2026-12-09 (see §6) | ✅ TrackTik, Silvertrac |
| **Live GPS tracking between stops** | ✅ Built 2026-12-09, foreground only | ✅ |
| Dispatch: alarm call to nearest guard with ETA | ❌ | ✅ TrackTik, GuardTrac, Guard Owl |
| Scheduling: drag-drop, templates, open shifts, publish | ✅ | ✅ |
| Late, no-show and stale-patrol alerts | ✅ | ✅ |
| Automated outreach on a missed clock-in (SMS/voice) | ❌ (email/in-app alerts only) | ✅ Belfry Belle, Guard Owl Owly |
| Incident reports with photos and PDF | ✅ | ✅ |
| Payroll: rounding, overtime, CPP/EI, CSV | ✅ | ✅ (US-centric) |
| Client invoicing from shift data | ⚠️ Extra coverage and call-outs only | ✅ |
| QuickBooks/Xero sync | ❌ (CSV) | ✅ some |
| Client portal | ✅ | ✅ |
| Guard licence/certificate expiry tracking | ❌ | ✅ |
| Post orders and pass-down notes | ⚠️ Message board only | ✅ |
| Lone worker / SOS / man-down | ❌ | ✅ QR-Patrol, TeamMap |
| Visitor and parking logs | ❌ | ✅ Silvertrac |
| AI report writing and translation | ❌ | ✅ Trackforce, Guard Owl |
| AI assistant over your ops data | ⚠️ Deterministic bot, no LLM | ✅ TracBot, Guardix |
| Flat price per company | ✅ **unique** | ❌ |

---

## 5. What to build, in order

### A. Close the gaps that lose deals (non-AI)
1. **iPhone NFC (Core NFC plugin in the Capacitor app).** Half of guards carry iPhones. Today
   they cannot tap checkpoints. This is the #1 objection waiting to happen.
2. **Push notifications.** Shift published, open shift, patrol reminder, SOS.
3. **Dispatch.** An alarm or client call becomes a ticket. Show the nearest on-duty guard (from the new live
   pings) with a straight-line ETA. The guard accepts and arrives, and the geofence proves it. Bill the call-out.
4. **Licence tracking.** Store each guard's Ontario security licence and First Aid expiry dates, and
   warn 30 days ahead. Block expired guards from the roster.
5. **Post orders per site** (guard must acknowledge) and **pass-down notes** between shifts.
6. **Lone worker check-ins and an SOS button.**
7. **Full client invoicing from approved hours**, then a QuickBooks Online sync.

### B. The AI-native layer (keep the rule: *AI never computes, it only fetches and phrases*)
Every number still comes from SQL. The model only picks the query and writes the sentence.

| # | Feature | Why it wins | Builds on |
|---|---|---|---|
| 1 | **AI call-out agent.** A missed clock-in triggers an SMS, then a voice call, to the guard ("Running late? Reply 1 / 2 / 3"). If there's no answer, the agent offers the open shift to the nearest qualified guard. | This is the headline feature of Belfry and Guard Owl. It saves owners their 3 a.m. phone calls. | late/no-show alerts, open-shift claim, live pings |
| 2 | **Report writer.** The guard types or speaks rough notes. AI turns them into a clean incident report. The **original stays beside it, immutable**, with a "polished by AI" label. | Clients judge a company by its reports. | incident_reports |
| 3 | **Translate anything.** Guards write in Punjabi, Hindi, Tagalog, Spanish or French. The office and the client read English. | Toronto's guard workforce speaks many languages. This could be the strongest local wedge. | incidents, message board |
| 4 | **Nightly client summary.** The existing templated digest gets a natural written summary: "Quiet night at 800 Bay: 3 rounds, 27 taps, one open door handled at 01:46." | Clients renew when they see this. | ai-daily-digest |
| 5 | **Ops copilot.** The current deterministic assistant gets LLM routing over the **same** functions, so it can never invent a number. | "Ask your company a question." | src/lib/assistant |
| 6 | **Patrol anomaly flags.** Rounds that are too fast, the same two tags every round, clock-ins on the geofence edge, guards who are always 6 minutes late. | Catches cheating before the client does. | scans, punches |
| 7 | **Post-order Q&A for guards.** "What do I do if the fire panel beeps?" The answer comes from that site's post orders. | Cuts down on new-guard errors. | post orders (A5) |
| 8 | **Bid helper.** Takes a new site's hours, past overtime and travel, and produces a suggested price for an RFP. | Helps the owner win contracts. | payroll, roster |

Suggested AI stack: Claude via an edge function. Make tool calls only against existing `src/lib` and
SQL functions. Keep an audit log of every AI output. Update the privacy policy (`docs.jsx`) when it ships.

### C. Website and sales
- Lead the homepage with **the whole operation and the flat price**, not only patrol proof. *(Done
  2026-12-09.)*
- Add a **"Kronus vs TrackTik / Belfry / Guard Owl" price page** for comparison search traffic.
- Offer a **margin benchmark report or overtime calculator** as a lead magnet, copying Trackforce's offer.
- Run Meta video ads that show the product, using the existing 77-second film cut to 15 s. Use the "flat price" hook.

---

## 6. Built on 2026-12-09: mobile patrol on the Live Map
- **Patrol routes:** an admin builds an ordered route of sites on the Live Map, and can choose "Best order"
  (nearest-neighbour, then 2-opt). The map shows the route line, distance and drive estimate. A guard is assigned to the
  route, and stops tick off from that guard's scans at each site today.
- **Live tracking:** while clocked in, the guard app sends a GPS ping every 2 minutes (only while
  the app is open). The admin map draws today's breadcrumb trail and a live dot.
  Background tracking needs the native Capacitor plugin (next step).
- Migration `053_mobile_patrol.sql` must be run in the Supabase SQL editor.

---

Sources:
[Trackforce ReportPro AI](https://www.trackforce.com/products/tracktik/reportpro-ai/) ·
[Trackforce mobile patrol](https://www.trackforce.com/tracktik-security-software/mobile-patrol/) ·
[Belfry AI Dispatcher](https://www.securityinfowatch.com/ai/product/55397955/belfrys-ai-dispatcher) ·
[Guard Owl](https://guardowlco.com/) · [Guard Owl pricing](https://guardowlco.com/pricing) ·
[Capterra Guard Owl](https://www.capterra.com/p/10147579/Guard-Owl/) ·
[TeamMap: TrackTik alternatives](https://teammap.co/posts/tracktik-alternatives-2025) ·
[GuardTrac: best guard software 2026](https://www.guardtrac.com/blog/best-security-guard-software/) ·
[Rankite comparison](https://rankite.com/blog/best-security-guard-management-software) ·
[GetApp Silvertrac](https://www.getapp.com/operations-management-software/a/silvertrac-software/) ·
[Meta Ad Library](https://www.facebook.com/ads/library/) ·
[Google Ads Transparency Center](https://adstransparency.google.com/)
