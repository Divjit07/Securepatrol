# Verify the Kronus sending domain in Resend

Until this is done, mail goes from `onboarding@resend.dev` (sandbox), which **only delivers to
the Resend account owner** — guards, clients and new customers get nothing. The health check
reports this as `degraded` until it's fixed.

Rules (from CLAUDE.md): send only from a **kronus.space** identity. Do not add, change or use
any `prodsec.ca` DNS record — that domain belongs to a client.

## Steps

1. **Resend → Domains → Add domain.** Use a subdomain so marketing/personal mail on the root
   domain is never affected: `mail.kronus.space` (recommended; a guess at the name — any
   subdomain works). Region: pick the one closest to Supabase `ca-central-1`
   (us-east-1 is the usual choice).
2. Resend shows 3 records. Copy them **exactly** from the dashboard; they look like:

   | Type | Name (host) | Value | Purpose |
   |---|---|---|---|
   | TXT | `resend._domainkey.mail` | `p=MIGfMA0GCSq…` (long key) | DKIM |
   | MX  | `send.mail` | `feedback-smtp.<region>.amazonses.com`, priority 10 | bounce handling |
   | TXT | `send.mail` | `v=spf1 include:amazonses.com ~all` | SPF |

   Hosts are relative to `kronus.space`. Some DNS panels want the full name
   (`send.mail.kronus.space`) — Vercel and Cloudflare want the short form shown above.
3. **Add a DMARC record** (not required by Resend, but Gmail/Yahoo bulk-sender rules expect it):

   | Type | Name | Value |
   |---|---|---|
   | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:<your address>` |

   Start at `p=none`; move to `p=quarantine` after a couple of weeks of clean reports.
4. Add the records at whoever hosts **kronus.space** DNS (Vercel → Domains → kronus.space →
   DNS Records, if the domain is on Vercel). Cloudflare users: set the records to *DNS only*
   (grey cloud).
5. Back in Resend click **Verify DNS records**. Usually minutes, up to 72 h. If it stalls,
   check with `dig TXT resend._domainkey.mail.kronus.space +short` and
   `dig MX send.mail.kronus.space +short`.
6. **Point every function at the new sender** (all read env vars only):
   ```
   supabase secrets set \
     SCHEDULE_FROM="Kronus <schedule@mail.kronus.space>" \
     INCIDENT_REPORT_FROM="Kronus <reports@mail.kronus.space>" \
     OPS_ALERTS_FROM="Kronus Alerts <alerts@mail.kronus.space>" \
     --project-ref vktxadadhnrcuxtubzxr
   ```
   Also update Supabase **Auth → SMTP settings** if auth emails (password reset, invites) go
   through Resend SMTP: host `smtp.resend.com`, port 465, user `resend`, password = API key,
   sender `no-reply@mail.kronus.space`.
7. **Confirm:** call the health check with your token; `email.status` should read
   `verified`. (It reads `unknown` if your API key is sending-only — that's fine, Resend's
   dashboard is the source of truth then.) Send yourself a schedule publish and check the
   message headers show `dkim=pass` and `spf=pass`.

Docs: https://resend.com/docs/dashboard/domains/introduction
