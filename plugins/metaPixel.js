/**
 * Meta pixel (dataset "Actifit Website (actifit.io)") — browser side, for ad visitors only.
 *
 * A third-party script can read everything the page can, including localStorage, which the
 * whole site shares (session token, a saved posting key). So the pixel runs only where there
 * is nothing to read:
 * - only after the visitor accepted cookies (components/Footer.vue, vue-cookie-accept-decline
 *   keeps the choice in localStorage under CONSENT_KEY);
 * - only for a visitor who is NOT logged in;
 * - only on Arena challenge pages (/arena/<id>), where ad visitors land: never on /auth
 *   (an old sign-in link can hold a token), /signup (keys on screen) or any other page.
 * Leaving the Arena, or logging in, while it is loaded is a full page load, which drops it.
 * Meta's automatic collection (autoConfig: buttons, form fields) and its own pushState
 * PageViews are off: it sends PageViews only.
 *
 * The funnel events (CompleteRegistration, JoinChallenge) are sent by actifit-bot's
 * Conversions API, for campaign signups that accepted cookies (signup sends meta_consent and
 * Meta's _fbp/_fbc cookies, see metaBrowserIds). Meta refuses an event without either, and the
 * pixel sets them on Arena pages only, so the ad's click id is kept here (see keepClickId).
 */
import { isChallengeId } from '~/utils/arenaInvite'

export const PIXEL_ID = '1003110165851596'
export const CONSENT_KEY = 'vue-cookie-accept-decline-myPanel1'
export const PIXEL_SRC = 'https://connect.facebook.net/en_US/fbevents.js'

/** The only pages the pixel may run on: a well-formed challenge id under /arena/. */
export function pixelRoute (path) {
  const m = /^\/arena\/([^/?#]+)\/?$/.exec(String(path || '').split(/[?#]/)[0])
  if (!m) return false
  let id
  try { id = decodeURIComponent(m[1]) } catch (e) { return false }
  return isChallengeId(id) && id !== 'create'
}

export function hasConsent (storage) {
  try {
    return (storage || window.localStorage).getItem(CONSENT_KEY) === 'accept'
  } catch (e) {
    return false
  }
}

// session and key entries, including HiveAuth's (logout does not remove them all)
export const SESSION_KEYS = ['access_token', 'actiToken', 'std_login', 'acti_posting_key', 'acti_blurt_posting_key',
  'hiveauth_has_token', 'key', '3s_access_token']

/** Any sign of a session or key in this browser (the pixel must not run next to it). */
export function hasSession (storage) {
  try {
    const s = storage || window.localStorage
    return SESSION_KEYS.some((k) => !!s.getItem(k))
  } catch (e) {
    return true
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

export function trackPageView (win = window) {
  if (!pixelLoaded(win)) return false
  win.fbq('track', 'PageView')
  return true
}

const CLICK_ID = /^[A-Za-z0-9_-]{1,500}$/

/** The click id Meta adds to an ad's link (?fbclid=), or null. */
export function clickIdFrom (search) {
  const id = new URLSearchParams(search || '').get('fbclid')
  return CLICK_ID.test(id || '') ? id : null
}

/**
 * Keeps the ad's click id in Meta's own _fbc cookie, in Meta's format, for a logged-out visitor
 * who accepted cookies (or just did). Until then it is only in this page's memory.
 */
export function keepClickId (clickId, justAccepted, hostname = window.location.hostname) {
  if (!clickId || !(justAccepted || hasConsent()) || hasSession()) return false
  const kept = metaBrowserIds(document.cookie).fbc
  if (kept && kept.endsWith('.' + clickId)) return false
  const host = hostname.replace(/^www\./, '')
  document.cookie = '_fbc=fb.1.' + Date.now() + '.' + clickId + '; Max-Age=7776000; path=/; SameSite=Lax' +
    (host.includes('.') ? '; domain=.' + host : '')
  return true
}

//Meta's _fbp/_fbc cookies (only there once the visitor accepted cookies and the pixel loaded)
export function metaBrowserIds (cookie) {
  const out = {}
  for (const part of String(cookie || '').split(';')) {
    const [name, ...rest] = part.trim().split('=')
    const value = rest.join('=')
    if ((name === '_fbp' || name === '_fbc') && /^fb\.[0-9]\.[0-9]+\.[A-Za-z0-9_.-]{1,500}$/.test(value)) out[name.slice(1)] = value
  }
  return out
}

/** Load here if allowed: consent (or just given), logged out, a challenge page. */
export function startHere (path, justAccepted) {
  if (!(justAccepted || hasConsent()) || hasSession() || !pixelRoute(path)) return false
  return loadPixel()
}

/**
 * Leave this page by a full load (drops Meta's script). When the URL already moved (Back/Forward)
 * reload it: replace() to the same URL with a #hash would only scroll.
 */
export function reloadTo (fullPath, loc = window.location) {
  if (loc.pathname + loc.search + loc.hash === fullPath) loc.reload()
  else loc.assign(fullPath)
}

export default ({ app, store }, inject) => {
  const clickId = clickIdFrom(window.location.search)
  keepClickId(clickId)
  startHere(window.location.pathname)
  app.router.beforeEach((to, from, next) => {
    // leaving the Arena with Meta's script in the page: a full load leaves it behind. The
    // navigation is left pending (next(false) would push the old URL back on Back/Forward).
    if (pixelLoaded() && !pixelRoute(to.path)) return reloadTo(to.fullPath)
    next()
  })
  let lastPath = window.location.pathname
  app.router.afterEach((to) => {
    if (to.path === lastPath) return
    lastPath = to.path
    if (!trackPageView()) startHere(to.path)
  })
  // logged in on this page (e.g. a login modal) while it is loaded: reload without it
  if (store && typeof store.subscribe === 'function') {
    store.subscribe((mutation) => {
      if (mutation.type === 'steemconnect/login' && pixelLoaded()) window.location.reload()
    })
  }
  // logged in or consent withdrawn in another tab (localStorage is shared), or this page came
  // back from the back/forward cache after a login: reload, and the reload does not load it again
  const recheck = () => {
    if (pixelLoaded() && (hasSession() || !hasConsent())) window.location.reload()
  }
  window.addEventListener('storage', recheck)
  window.addEventListener('pageshow', (e) => { if (e.persisted) recheck() })
  inject('pixel', {
    // the visitor just accepted cookies (the banner may store its choice after emitting it)
    consent: () => {
      keepClickId(clickId, true)
      return startHere(window.location.pathname, true)
    },
    loaded: () => pixelLoaded()
  })
}
