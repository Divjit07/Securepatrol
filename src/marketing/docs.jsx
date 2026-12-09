/**
 * Copy for the plain document pages (DocPage.jsx): privacy policy + support.
 *
 * THE PRIVACY POLICY MUST MATCH THE CODE. Every claim below was checked
 * against the repo on 2026-11-16 (tables, RLS, edge functions, device
 * permissions). When a feature changes what is collected, who can see it, or
 * which service processes it, update this file and `updated` in the same
 * change — App Store "App Privacy" answers are derived from it too.
 */
import { SITE } from './content.js'

const mail = <a href={`mailto:${SITE.email}`}>{SITE.email}</a>

function Rows({ rows }) {
  return (
    <dl className="mk-doc-table">
      {rows.map(([term, detail]) => (
        <div className="mk-doc-row" key={term}>
          <dt>{term}</dt>
          <dd>{detail}</dd>
        </div>
      ))}
    </dl>
  )
}

const PRIVACY = {
  slug: 'privacy',
  short: 'Privacy policy',
  title: 'Privacy Policy | Kronus',
  description:
    'How Kronus handles guard, client and company data: what we collect, when location is recorded, who can see it, and how to delete it.',
  h1: 'Privacy policy',
  updated: 'December 9, 2026',
  updatedIso: '2026-12-09',
  intro: (
    <p>
      Kronus is security workforce software made in Toronto. This policy covers the kronus.space
      website and the Kronus app on the web and on iPhone. If anything here is unclear, email{' '}
      {mail}.
    </p>
  ),
  summary: [
    'Kronus is a work app. Your security company creates your account and decides what is recorded.',
    'Your location is saved when you clock in or out, tap a checkpoint, or send an incident report. Guards on a mobile patrol route also share it every 2 minutes while clocked in with the app open. Never when you are off the clock or the app is closed.',
    'We don’t sell your data, show ads, or use analytics or tracking tools.',
    'To see, fix or delete your data, ask your company’s admin or email us.',
  ],
  sections: [
    {
      id: 'who',
      h: 'Who we are and whose data this is',
      body: (
        <>
          <p>
            Kronus is run by {SITE.owner} in {SITE.city}, {SITE.region}, Canada (“Kronus”, “we”).
            Security companies (“your company”) use Kronus to schedule guards, verify patrols, keep
            time and file incident reports.
          </p>
          <p>
            When you use Kronus through your company, your company decides who gets an account and
            what is recorded about the work. We store and process that information on your
            company’s behalf. For visitors to kronus.space and people who ask us for a demo, Kronus
            is responsible for the information directly.
          </p>
        </>
      ),
    },
    {
      id: 'collect',
      h: 'What we collect',
      body: (
        <>
          <Rows
            rows={[
              [
                'Account',
                'Your name, work email, role (guard, client or admin) and the site you are assigned to. Your company’s admin creates the account. Passwords are handled by our sign-in provider and stored hashed; we never see them.',
              ],
              [
                'Time and shifts',
                'Clock-in and clock-out times, your scheduled shifts, timesheet approvals, any corrections an admin makes, and the reason you give if you clock out early.',
              ],
              [
                'Location',
                'Your precise GPS position at the moment you clock in or out, tap a patrol checkpoint, or submit an incident report, and every 2 minutes during a shift if you are on a mobile patrol route. See “When location is recorded” below.',
              ],
              [
                'Patrol records',
                'Which checkpoint you tapped and when, the serial number of the NFC tag, and whether the visit passed or was approved by your company.',
              ],
              [
                'Incident reports',
                'What you write, the photos or files you attach (up to 5 per report, 10 MB each), the location where you sent it, and whether your company has reviewed it.',
              ],
              [
                'Messages',
                'Notes your company or its client post on a site’s message board, and when you mark them as read.',
              ],
              [
                'Pay',
                'The hourly rate your company enters for you. Pay stubs and invoices are created on the device and downloaded; Kronus does not store them.',
              ],
              [
                'Demo requests',
                'If you book a demo on kronus.space: your name, company, email, phone number, team size, the plan you are interested in, your message, and the page or campaign link that brought you.',
              ],
            ]}
          />
          <p>
            We do <strong>not</strong> collect your social insurance number, banking details, home
            address, date of birth, contacts, microphone or advertising identifiers.
          </p>
        </>
      ),
    },
    {
      id: 'location',
      h: 'When location is recorded',
      body: (
        <>
          <p>Kronus saves your position at these times only:</p>
          <ul>
            <li>
              <strong>Clocking in or out.</strong> It confirms you are at the site. Clocking out
              works from anywhere, but the position is still saved with the punch.
            </li>
            <li>
              <strong>Tapping a patrol checkpoint.</strong> The position is logged next to the tap.
              The tap itself is what proves the visit.
            </li>
            <li>
              <strong>Sending an incident report.</strong> So the office knows where it happened.
            </li>
            <li>
              <strong>Driving a mobile patrol route.</strong> Only if your company assigns you to a
              route: while you are clocked in and the Kronus app is open on screen, your position
              is saved every 2 minutes so the office can see you on the route map. The app shows
              “Live GPS on” while this happens. It stops when you clock out or close the app.
            </li>
          </ul>
          <p>
            During a shift, while the clock-in screen is open, the app checks your position on your
            phone to show whether you are inside the site boundary. That check stays on your phone
            and is not saved. Kronus never tracks you in the background, when the app is closed or
            when you are off the clock. Unless you are on a mobile patrol route, there is no
            continuous trail of where you have been.
          </p>
          <p>
            You can turn location off at any time in your phone’s settings (on iPhone: Settings →
            Kronus → Location). Geofenced clock-in will not work without it.
          </p>
        </>
      ),
    },
    {
      id: 'use',
      h: 'How we use it',
      body: (
        <>
          <ul>
            <li>To run Kronus for your company: schedules, time, patrol proof, incident reports and payroll totals.</li>
            <li>To send the alerts and summaries your company sets up, such as a late guard, a no-show or a missed checkpoint.</li>
            <li>To answer demo requests and support emails.</li>
            <li>To keep the service secure and fix problems.</li>
          </ul>
          <p>
            We don’t sell personal information, use it for advertising, or share it with data
            brokers. Kronus has no analytics, advertising or tracking tools.
          </p>
        </>
      ),
    },
    {
      id: 'sharing',
      h: 'Who can see it',
      body: (
        <>
          <Rows
            rows={[
              [
                'Your company',
                'Its admins can see the records for the guards and sites they manage, including pay rates, timesheets and the live position of guards on a mobile patrol route.',
              ],
              [
                'Your company’s client',
                'The client whose property you guard can see, for their site only: patrol records (time, checkpoint and location of each tap), published shifts, guards’ names and work emails, and incident reports after your company has reviewed them. Clients can’t see pay rates, timesheets, internal alerts or a guard’s live route position.',
              ],
              [
                'Other guards',
                'Guards on the same site can see that site’s message board and who has read each note.',
              ],
              [
                'Kronus',
                'We access data only to support your company, fix problems, or when the law requires it.',
              ],
            ]}
          />
          <h3>Services we use to run Kronus</h3>
          <ul>
            <li>
              <strong>Supabase</strong> — database, sign-in and file storage. Your data may be
              stored and processed outside your province or outside Canada.
            </li>
            <li>
              <strong>Resend</strong> — sends email: incident reports, alerts and daily summaries
              to your company’s office, and your published schedule to you.
            </li>
            <li>
              <strong>Vercel</strong> — hosts the kronus.space website.
            </li>
            <li>
              <strong>Google Fonts</strong> — the website and app load their typefaces from Google,
              which receives your device’s IP address when it does.
            </li>
            <li>
              <strong>Map services</strong> — when an admin uses the live map, map images load from
              OpenStreetMap, and an address typed into the map search is sent to Photon
              (Komoot) or OpenStreetMap Nominatim to find it.
            </li>
          </ul>
          <p>We may also disclose information when the law requires it.</p>
        </>
      ),
    },
    {
      id: 'device',
      h: 'What stays on your device',
      body: (
        <p>
          The app keeps your sign-in session and display preferences (such as light or dark theme)
          in your browser’s or app’s local storage. Checkpoint taps made without signal are kept on
          your phone and uploaded when you are back online, then removed. Kronus does not use
          cookies.
        </p>
      ),
    },
    {
      id: 'retention',
      h: 'How long we keep it, and deleting it',
      body: (
        <>
          <p>
            We keep work records while your company uses Kronus. When your company’s admin removes
            your account, your sign-in, profile, clock punches, patrol taps, incident reports and
            pay rate are deleted. Shift history and alert logs stay in your company’s records but
            are no longer linked to your account, although an alert message may still show your
            name. Emails already sent stay in the inboxes they went to.
          </p>
          <p>
            <strong>To delete your account and data</strong>, ask your company’s admin, or email{' '}
            {mail} from your work email. We will confirm the request with your company and delete
            your account, records and attached files within 30 days.
          </p>
          <p>Demo requests are kept until we no longer need them to follow up. Ask us and we will delete yours.</p>
        </>
      ),
    },
    {
      id: 'rights',
      h: 'Your rights',
      body: (
        <>
          <p>
            You can ask to see the personal information we hold about you, have it corrected, or
            have it deleted. Email {mail}. Because your company controls its work records, we may
            pass your request to them or ask them to confirm it.
          </p>
          <p>
            If you are not satisfied with our answer, you can complain to the{' '}
            <a href="https://www.priv.gc.ca/" rel="noopener noreferrer" target="_blank">
              Office of the Privacy Commissioner of Canada
            </a>
            .
          </p>
        </>
      ),
    },
    {
      id: 'security',
      h: 'Security',
      body: (
        <p>
          Data is encrypted in transit. Access is limited by role inside the database itself, so a
          client or guard can only load the records their role allows. Incident photos and files
          are stored privately and opened through links that expire after an hour.
        </p>
      ),
    },
    {
      id: 'children',
      h: 'Children',
      body: <p>Kronus is a workplace tool for security companies and is not meant for children.</p>,
    },
    {
      id: 'changes',
      h: 'Changes to this policy',
      body: (
        <p>
          When we change this policy we update the date at the top. If a change affects how your
          information is used, we will tell your company before it takes effect.
        </p>
      ),
    },
    {
      id: 'contact',
      h: 'Contact',
      body: (
        <p>
          Kronus — {SITE.owner}, {SITE.city}, {SITE.region}, Canada. Email {mail}.
        </p>
      ),
    },
  ],
}

const SUPPORT = {
  slug: 'support',
  short: 'Support',
  title: 'Help and Support | Kronus',
  description:
    'Get help with Kronus: signing in, clocking in, location and camera permissions, checkpoint taps, incident reports and deleting your account.',
  h1: 'Help and support',
  intro: (
    <p>
      Help for guards, office staff and clients using Kronus. Can’t find your answer? Email {mail}{' '}
      and include your company’s name.
    </p>
  ),
  sections: [
    {
      id: 'contact',
      h: 'Get in touch',
      body: (
        <div className="mk-doc-cards">
          <div className="mk-doc-card">
            <p>Email Kronus</p>
            <p>
              {mail}
              <br />
              For sign-in problems, bugs, account deletion and anything about the app.
            </p>
          </div>
          <div className="mk-doc-card">
            <p>Your company’s admin</p>
            <p>For your schedule, your sites, pay questions, and adding or removing guards.</p>
          </div>
        </div>
      ),
    },
    {
      id: 'sign-in',
      h: 'Signing in',
      body: (
        <ul>
          <li>Your company’s admin creates your account. Sign in with the work email and password they gave you.</li>
          <li>
            Forgot your password? Email {mail} from your work email and we will help you reset it.
          </li>
          <li>Seeing the wrong sites or no sites? Ask your admin to check which site you are assigned to.</li>
        </ul>
      ),
    },
    {
      id: 'clock',
      h: 'Clocking in and out',
      body: (
        <ul>
          <li>Clock-in works when your phone shows you inside the site boundary during your shift.</li>
          <li>
            Allow location “While Using the App”. On iPhone: Settings → Kronus → Location → While
            Using the App, with Precise Location on.
          </li>
          <li>Indoors or underground, GPS can drift. Step near a door or window and try again.</li>
          <li>Clocking out works from anywhere.</li>
        </ul>
      ),
    },
    {
      id: 'checkpoints',
      h: 'Tapping checkpoints',
      body: (
        <ul>
          <li>Hold the top of your phone against the NFC tag until it confirms.</li>
          <li>Checkpoint taps currently work in Chrome on Android phones. iPhone support for tapping tags is on the way.</li>
          <li>No signal? Taps are saved on your phone and upload on their own when you are back online.</li>
        </ul>
      ),
    },
    {
      id: 'incidents',
      h: 'Incident reports',
      body: (
        <ul>
          <li>Attach up to 5 photos or files per report (JPEG, PNG, HEIC, PDF or Word), 10 MB each.</li>
          <li>
            Can’t add photos on iPhone? Settings → Kronus → Photos (and Camera) → allow access.
          </li>
          <li>Your report goes to your company’s office. Your company decides what the client sees.</li>
        </ul>
      ),
    },
    {
      id: 'delete',
      h: 'Deleting your account',
      body: (
        <p>
          Ask your company’s admin to remove you, or email {mail} from your work email. We confirm
          with your company and delete your account, records and attached files within 30 days.
          The <a href="/privacy">privacy policy</a> explains what is deleted and what your company
          keeps.
        </p>
      ),
    },
    {
      id: 'companies',
      h: 'For security company owners',
      body: (
        <p>
          Want Kronus for your company? <a href="/#demo">Book a free demo</a> or email {mail}.
        </p>
      ),
    },
  ],
}

export const DOC_PAGES = [PRIVACY, SUPPORT]
export const DOC_BY_SLUG = Object.fromEntries(DOC_PAGES.map((d) => [d.slug, d]))

export function docStructuredData(doc) {
  const url = `${SITE.url}/${doc.slug}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: doc.title,
        description: doc.description,
        inLanguage: 'en-CA',
        isPartOf: { '@id': `${SITE.url}/#website` },
        ...(doc.updatedIso ? { dateModified: doc.updatedIso } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE.url}/` },
          { '@type': 'ListItem', position: 2, name: doc.short, item: url },
        ],
      },
    ],
  }
}
