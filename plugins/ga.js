/**
 * Google Analytics 4. This is the only place that loads Google's script.
 *
 * It is given the page's address without its query, except campaign tags: the query can hold what
 * somebody typed (a search) or a sign-in answer. On /auth, where the address carries that answer,
 * the script is not loaded at all; it loads on the page that follows.
 */
import { hasHiveKey, looksLikeKey } from '~/utils/keyShape'

export const TRACKING_ID = 'G-HPZKPFM9GK'
const CAMPAIGN_TAG = /^(utm_(source|medium|campaign|content|term|id)|gclid|gbraid|wbraid|dclid)$/

export const isSignInReturn = (path) => /(^|\/)auth\/?$/i.test(String(path || ''))

/** origin + path + campaign tags only */
export function pageLocation (path, query, origin = window.location.origin) {
  const tags = new URLSearchParams()
  for (const [name, value] of Object.entries(query || {})) {
    if (CAMPAIGN_TAG.test(name) && typeof value === 'string' && value && !looksLikeKey(value)) tags.append(name, value)
  }
  const list = tags.toString()
  return origin + path + (list ? '?' + list : '')
}

/** The page the visitor came from: one of ours without its query, another site's as the browser gives it.
 *  Only the site when the address holds a key. */
export function pageReferrer (referrer, origin = window.location.origin) {
  try {
    const url = new URL(referrer)
    const page = url.origin === origin ? url.origin + url.pathname : referrer
    let text = page
    try { text = decodeURIComponent(page) } catch (e) { /* judged as it is */ }
    return looksLikeKey(text) ? url.origin : page
  } catch (e) {
    return ''
  }
}

export default ({ app }) => {
  let loaded = false
  window.dataLayer = window.dataLayer || []
  function gtag () { window.dataLayer.push(arguments) }

  const track = (to) => {
    if (isSignInReturn(to.path) || hasHiveKey(to.path)) return
    const page = { page_path: to.path, page_location: pageLocation(to.path, to.query) }
    if (!loaded) {
      loaded = true
      gtag('js', new Date())
      gtag('set', { ...page, page_referrer: pageReferrer(document.referrer) })
      gtag('config', TRACKING_ID, page)
      const script = document.createElement('script')
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${TRACKING_ID}`
      document.head.appendChild(script)
      return
    }
    // `set` as well: Google's own events (history changes, clicks) use it instead of the address bar
    gtag('set', page)
    gtag('config', TRACKING_ID, page)
  }
  // the first call is the page the visitor landed on: the router confirms it after the plugins ran
  app.router.afterEach(track)
  // except an address no page matches (404), which it never confirms
  if (typeof window.onNuxtReady === 'function') {
    window.onNuxtReady(() => { if (!loaded) track({ path: window.location.pathname, query: {} }) })
  }
}
