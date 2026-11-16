// Build-time renderer for the public marketing pages. Bundled by
// `vite build --ssr` and called from scripts/prerender.mjs — never shipped to
// the browser.
import { renderToString } from 'react-dom/server'
import Home from '../pages/Home.jsx'
import Landing from '../pages/Landing.jsx'
import DocPage from '../pages/DocPage.jsx'
import { SITE, structuredData } from './content.js'
import { PAGES, pageStructuredData } from './pages.js'
import { DOC_PAGES, docStructuredData } from './docs.jsx'

export function render() {
  return renderToString(<Home />)
}

export function renderLanding(slug) {
  return renderToString(<Landing slug={slug} />)
}

export function renderDoc(slug) {
  return renderToString(<DocPage slug={slug} />)
}

export { DOC_PAGES, PAGES, SITE, docStructuredData, pageStructuredData, structuredData }
