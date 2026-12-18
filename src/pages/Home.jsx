/**
 * KRONUS — public homepage (Persuade).
 *
 * THESIS: show a real night shift working — scan, proof on the client's screen,
 * alert, payroll — in words a non-technical guard-company owner gets in five
 * seconds. Refuses the vague "AI platform" pitch and the static feature grid.
 * OWN-WORLD: warm paper ground and white sheets; olive-black ink for type and
 * device frames; lime as the live signal and as a highlighter on the promise;
 * one dark olive band to close. Archivo display, DM Sans body, hairline rules,
 * soft offset shadows on devices only.
 * STORY (slimmed 2026-12 to five sections after the hero): watch the film → see proof happen
 * live → recognise the old way → tour each role → pick a hands-on demo (each lives on
 * its keyword landing page) → pricing → FAQ → book.
 * FIRST VIEWPORT: left, the promise + "Book a free demo"; right, the live
 * shift — guard phone scanning, client portal filling, a late alert resolving.
 * FORM: category canon at full fidelity (owner-pinned bar: guardowlco.com).
 *
 * Rendered twice, identically: to static HTML at build (scripts/prerender.mjs)
 * and inside the React app. No browser APIs in render, no React state, plain
 * <a> links. All behaviour lives in src/marketing/enhance.js.
 */
import { useEffect, useRef } from 'react'
import {
  ArrowRight,
  Check,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  DemoSection,
  FaqSection,
  LiveShift,
  ProductTour,
  SiteFooter,
  SiteHeader,
  TrySection,
} from '../marketing/sections.jsx'
import { BEFORE_AFTER, FILM, HERO, MODULES, PLANS, PRICING, SITE } from '../marketing/content.js'
import { enhance } from '../marketing/enhance.js'
import '../marketing/marketing.css'

export default function Home() {
  const rootRef = useRef(null)

  useEffect(() => {
    document.title = SITE.title
    return enhance(rootRef.current)
  }, [])

  return (
    <div ref={rootRef} className="mk" id="top">
      <a href="#main" className="mk-skip">
        Skip to content
      </a>

      <SiteHeader />

      <main id="main">
        {/* ================= HERO ======================================== */}
        <section className="mk-hero" aria-labelledby="hero-title">
          {/* First viewport: the promise, then the film right under it. */}
          <div className="mk-wrap mk-hero-head">
            <p className="mk-eyebrow">
              <span className="mk-dot" aria-hidden="true" />
              {HERO.eyebrow}
            </p>
            <h1 id="hero-title" className="mk-h1">
              <span className="mk-h1-kicker">{HERO.kicker}</span>
              {HERO.titleA}
              <br />
              <span className="mk-mark">{HERO.titleB}</span>
            </h1>
          </div>

          {/* Plays muted while on screen (enhance.js); poster + controls without JS or under reduced motion.
              The sound button stays hidden until enhance.js wires it up. */}
          <div className="mk-wrap">
            <div className="mk-film-frame">
              <video
                className="mk-film-video"
                data-mk-film
                controls
                muted
                loop
                playsInline
                preload="metadata"
                poster={FILM.poster}
                aria-label={FILM.label}
              >
                <source src={FILM.src4k} type='video/mp4; codecs="av01.0.13M.08"' media="(min-width: 1280px)" />
                <source src={FILM.src} type="video/mp4" />
                <track kind="captions" src={FILM.captions} srcLang="en" label="English" />
              </video>
              <button type="button" className="mk-film-sound" data-mk-film-sound data-on="false" hidden>
                <Volume2 className="mk-film-sound-off" aria-hidden="true" />
                <VolumeX className="mk-film-sound-on" aria-hidden="true" />
                <span data-mk-film-sound-label>{FILM.soundOn}</span>
              </button>
            </div>
          </div>

          <div className="mk-wrap mk-hero-grid">
            <div className="mk-hero-copy">
              <p className="mk-lede">{HERO.lede}</p>
              <div className="mk-cta-row">
                <a href="#demo" className="mk-btn mk-btn--ink mk-btn--lg">
                  {HERO.primary}
                  <ArrowRight aria-hidden="true" />
                </a>
                <a href="#tour" className="mk-btn mk-btn--line mk-btn--lg">
                  {HERO.secondary}
                </a>
              </div>
              <ul className="mk-assure" aria-label="Trial terms">
                {HERO.assurances.map((a) => (
                  <li key={a}>
                    <Check aria-hidden="true" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>
            <LiveShift />
          </div>

          <div className="mk-wrap">
            <nav className="mk-modules" aria-label="What’s included">
              <span className="mk-modules-lead">All in one app</span>
              {MODULES.map((m) => (
                <a key={m.label} href={m.href}>
                  {m.label}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* ================= OLD WAY vs KRONUS =========================== */}
        <section className="mk-section mk-ba" aria-labelledby="ba-title" data-mk-ba data-ba="old">
          <div className="mk-wrap mk-ba-grid">
            <div className="mk-ba-head">
              <h2 id="ba-title" className="mk-h2">
                {BEFORE_AFTER.title}
              </h2>
              <p className="mk-intro">{BEFORE_AFTER.intro}</p>
              <div className="mk-switch" role="group" aria-label="Compare">
                <button type="button" data-ba-set="old" aria-pressed="true">
                  {BEFORE_AFTER.oldLabel}
                </button>
                <button type="button" data-ba-set="new" aria-pressed="false">
                  {BEFORE_AFTER.newLabel}
                </button>
              </div>
            </div>
            <ul className="mk-ba-list">
              {BEFORE_AFTER.rows.map((r) => (
                <li key={r.topic}>
                  <strong>{r.topic}</strong>
                  <span className="mk-ba-text">
                    <span className="mk-ba-old">
                      <X aria-hidden="true" />
                      {r.old}
                    </span>
                    <span className="mk-ba-new">
                      <Check aria-hidden="true" />
                      {r.next}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <ProductTour />

        <TrySection />

        {/* ================= PRICING ===================================== */}
        <section
          id="pricing"
          className="mk-section mk-band"
          aria-labelledby="pricing-title"
          data-billing="monthly"
          data-mk-pricing
        >
          <div className="mk-wrap">
            <div className="mk-head mk-head--center">
              <h2 id="pricing-title" className="mk-h2">
                {PRICING.title}
              </h2>
              <p className="mk-intro">{PRICING.intro}</p>
            </div>
            <div className="mk-switch mk-switch--center" role="group" aria-label="Billing period">
              <button type="button" data-billing-set="monthly" aria-pressed="true">
                Monthly
              </button>
              <button type="button" data-billing-set="annual" aria-pressed="false">
                Yearly <em>save 20%</em>
              </button>
            </div>
            <div className="mk-plans">
              {PLANS.map((p) => (
                <article
                  key={p.id}
                  className={`mk-plan${p.featured ? ' mk-plan--featured' : ''}`}
                  aria-labelledby={`plan-${p.id}`}
                >
                  {p.featured && <p className="mk-plan-badge">Most popular</p>}
                  <h3 id={`plan-${p.id}`}>{p.name}</h3>
                  <p className="mk-plan-tagline">{p.tagline}</p>
                  <div className="mk-price">
                    <p className="mk-price-amount">
                      <span className="mk-when-monthly">${p.monthly}</span>
                      <span className="mk-when-annual">${p.annualMonthly}</span>
                      <small>/month</small>
                    </p>
                    <p className="mk-price-note">
                      <span className="mk-when-monthly">CAD, billed monthly</span>
                      <span className="mk-when-annual">
                        ${p.annualTotal} billed yearly · <b>save ${p.saving}</b>
                      </span>
                    </p>
                  </div>
                  <a
                    href="#demo"
                    data-plan={p.name}
                    className={`mk-btn mk-btn--block ${p.featured ? 'mk-btn--lime' : 'mk-btn--line'}`}
                  >
                    Start free trial
                  </a>
                  {p.inherits && <p className="mk-plan-inherits">{p.inherits}</p>}
                  <ul className="mk-checks mk-checks--sm">
                    {p.features.map((f) => (
                      <li key={f}>
                        <Check aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <p className="mk-pricing-note">
              {PRICING.note}. Need NFC tags, checkpoint mounts or guard uniforms?{' '}
              <a href="/shop">Order them from the Kronus shop</a>.
            </p>
          </div>
        </section>

        <FaqSection />

        <DemoSection />
      </main>

      <SiteFooter />
    </div>
  )
}
