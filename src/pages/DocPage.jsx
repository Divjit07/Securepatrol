/**
 * KRONUS — plain document page (privacy policy, support).
 *
 * Same paper world as the marketing site, set as a readable document: one
 * measure-width column, an "on this page" index beside it on wide screens.
 * Copy lives in src/marketing/docs.jsx. Prerendered to /<slug>/index.html at
 * build; inside the app (and the iOS wrap) it renders as a normal route.
 *
 * In the iOS app there is no marketing site to navigate, so the header and
 * footer are replaced by a single back bar.
 */
import { useEffect, useRef } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { SiteFooter, SiteHeader } from '../marketing/sections.jsx'
import { DOC_BY_SLUG } from '../marketing/docs.jsx'
import { enhance } from '../marketing/enhance.js'
import { isNativeShell } from '../lib/native.js'
import '../marketing/marketing.css'

function NativeBar({ title }) {
  const back = () => {
    if (window.history.length > 1) window.history.back()
    else window.location.assign('/login')
  }
  return (
    <div className="mk-doc-bar">
      <button type="button" onClick={back} className="mk-doc-back">
        <ArrowLeft aria-hidden="true" />
        Back
      </button>
      <span className="mk-doc-bar-title">{title}</span>
    </div>
  )
}

export default function DocPage({ slug }) {
  const doc = DOC_BY_SLUG[slug]
  const rootRef = useRef(null)
  const native = isNativeShell()

  useEffect(() => {
    document.title = doc.title
    window.scrollTo(0, 0)
    if (native) return undefined
    return enhance(rootRef.current)
  }, [doc, native])

  return (
    <div className="mk mk-doc" ref={rootRef}>
      {native ? <NativeBar title={doc.short} /> : <SiteHeader base="/" demoHref="/#demo" />}

      <main id="main">
        <div className="mk-wrap">
          <header className="mk-doc-head">
            {!native && (
              <nav aria-label="Breadcrumb" className="mk-crumbs">
                <ol>
                  <li>
                    <a href="/">Home</a>
                    <ChevronRight aria-hidden="true" />
                  </li>
                  <li aria-current="page">{doc.short}</li>
                </ol>
              </nav>
            )}
            <h1 className="mk-h1">{doc.h1}</h1>
            {doc.updated && (
              <p className="mk-doc-updated">
                Last updated <time dateTime={doc.updatedIso}>{doc.updated}</time>
              </p>
            )}
            {doc.intro && <div className="mk-doc-intro">{doc.intro}</div>}
          </header>

          <div className="mk-doc-grid">
            <nav aria-label="On this page" className="mk-doc-toc">
              <p>On this page</p>
              <ol>
                {doc.sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.h}</a>
                  </li>
                ))}
              </ol>
            </nav>

            <article className="mk-doc-body">
              {doc.summary && (
                <aside className="mk-doc-summary" aria-label="The short version">
                  <p className="mk-doc-summary-title">The short version</p>
                  <ul>
                    {doc.summary.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </aside>
              )}
              {doc.sections.map((s) => (
                <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
                  <h2 id={`${s.id}-h`}>{s.h}</h2>
                  {s.body}
                </section>
              ))}
            </article>
          </div>
        </div>
      </main>

      {!native && <SiteFooter base="/" demoHref="/#demo" />}
    </div>
  )
}
