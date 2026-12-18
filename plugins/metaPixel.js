/**
 * Meta pixel (dataset "Actifit Website (actifit.io)").
 *
 * - Loads ONLY after the visitor accepted cookies in the banner (components/Footer.vue,
 *   vue-cookie-accept-decline keeps the choice in localStorage under CONSENT_KEY).
 * - Loads and fires ONLY on Arena challenge pages (/arena/<id>), where ad visitors land.
 *   Never on /auth (HiveSigner's access_token is in that URL), /signup (keys on screen),
 *   the wallet or any other page. A third-party script can read the page and its storage,
 *   so leaving the Arena while it is loaded is a full page load, which drops it.
 * - Meta's automatic collection (autoConfig: button text, form fields, advanced matching)
 *   and its own pushState PageViews are off: we send only the events below.
 *
 * Events carry an event_id so the browser event and the server's Conversions API event for
 * the same action count once. CompleteRegistration happens on /signup, where the pixel
 * never runs: signup queues it (queueRegistration) and the challenge page it returns to
 * sends it. No personal data is sent from here.
 */
export const PIXEL_ID = '1003110165851596'
export const CONSENT_KEY = 'vue-cookie-accept-decline-myPanel1'
export const PIXEL_SRC = 'https://connect.facebook.net/en_US/fbevents.js'
export const PENDING_KEY = 'actifit_pixel_pending'

/** The only pages the pixel may run on. */
export function pixelRoute (path) {
  return /^\/arena\/[^/?#]+\/?$/.test(String(path || '').split(/[?#]/)[0])
}

export function hasConsent (storage) {
  try {
    return (storage || window.localStorage).getItem(CONSENT_KEY) === 'accept'
  } catch (e) {
    return false
  }
}

// ours carries this mark (Meta's script keeps the stub object): an fbq some other script
// defined is never used
export function pixelLoaded (win = window) {
  return typeof win.fbq === 'function' && win.fbq.actifitPixel === true
}

/** Meta's standard loader, without the inline script (the CSP allows only the script host). */
export function loadPixel (win = window, doc = document) {
  if (pixelLoaded(win)) return false
  if (typeof win.fbq === 'function') {
    console.warn('Meta pixel: window.fbq already defined elsewhere; not loading ours')
    return false
  }
  const fbq = function () {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments)
    else fbq.queue.push(arguments)
  }
  if (!win._fbq) win._fbq = fbq
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  fbq.queue = []
  // our router sends the PageViews; Meta's own pushState tracking would count them twice
  fbq.disablePushState = true
  fbq.actifitPixel = true
  win.fbq = fbq
  const script = doc.createElement('script')
  script.async = true
  script.src = PIXEL_SRC
  doc.head.appendChild(script)
  fbq('set', 'autoConfig', false, PIXEL_ID)
  fbq('init', PIXEL_ID)
  fbq('track', 'PageView')
  return true
}

/** Standard event (CompleteRegistration) or, with custom, a custom one (JoinChallenge). */
export function trackPixel (name, params, eventId, custom, win = window) {
  if (!pixelLoaded(win)) return false
  const options = eventId ? { eventID: String(eventId) } : undefined
  win.fbq(custom ? 'trackCustom' : 'track', name, params || {}, options)
  return true
}

/** Signup (no pixel there) leaves CompleteRegistration for the challenge page to send. */
export function queueRegistration (params, eventId, storage) {
  try {
    (storage || window.sessionStorage).setItem(PENDING_KEY, JSON.stringify({ params, eventId: String(eventId || '') }))
  } catch (e) { /* no storage: the server-side event still counts it */ }
}

export function flushRegistration (storage, win = window) {
  if (!pixelLoaded(win)) return false
  let pending = null
  try {
    const s = storage || window.sessionStorage
    pending = JSON.parse(s.getItem(PENDING_KEY) || 'null')
    s.removeItem(PENDING_KEY)
  } catch (e) { return false }
  if (!pending || typeof pending !== 'object') return false
  return trackPixel('CompleteRegistration', pending.params || {}, pending.eventId || undefined, false, win)
}

//Meta's _fbp/_fbc cookies (only there once the visitor accepted cookies and the pixel loaded)
export function metaBrowserIds (cookie) {
  const out = {}
  for (const part of String(cookie || '').split(';')) {
    const [name, ...rest] = part.trim().split('=')
    const value = rest.join('=')
    if ((name === '_fbp' || name === '_fbc') && /^fb\.[0-9]\.[0-9]+\.[A-Za-z0-9_.-]{1,200}$/.test(value)) out[name.slice(1)] = value
  }
  return out
}

/** On an Arena page, with consent: load (once), then send anything signup queued. */
function startHere (path, justAccepted) {
  if (!(justAccepted || hasConsent()) || !pixelRoute(path)) return false
  loadPixel()
  flushRegistration()
  return true
}

export default ({ app }, inject) => {
  startHere(window.location.pathname)
  app.router.beforeEach((to, from, next) => {
    // leaving the Arena with Meta's script in the page: a full load leaves it behind
    if (pixelLoaded() && !pixelRoute(to.path)) {
      window.location.assign(to.fullPath)
      return next(false)
    }
    next()
  })
  let lastPath = window.location.pathname
  app.router.afterEach((to) => {
    if (to.path === lastPath) return
    lastPath = to.path
    if (pixelLoaded()) trackPixel('PageView')
    else startHere(to.path)
  })
  inject('pixel', {
    // the visitor just accepted cookies (loads only on an Arena page)
    // (the banner may store its choice after emitting the accept)
    consent: () => startHere(window.location.pathname, true),
    track: (name, params, eventId) => trackPixel(name, params, eventId, false),
    trackCustom: (name, params, eventId) => trackPixel(name, params, eventId, true),
    queueRegistration: (params, eventId) => queueRegistration(params, eventId)
  })
}
