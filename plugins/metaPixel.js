/**
 * Meta pixel (dataset "Actifit Website (actifit.io)"), loaded ONLY after the visitor
 * accepted cookies in the banner (components/Footer.vue, vue-cookie-accept-decline, which
 * keeps the choice in localStorage under CONSENT_KEY). Before that nothing is loaded and
 * every track call is dropped.
 *
 * Events carry an event_id so the browser event and a later server-side (Conversions API)
 * event for the same action are counted once. No personal data is sent from here.
 */
export const PIXEL_ID = '1003110165851596'
export const CONSENT_KEY = 'vue-cookie-accept-decline-myPanel1'
export const PIXEL_SRC = 'https://connect.facebook.net/en_US/fbevents.js'

export function hasConsent (storage) {
  try {
    return (storage || window.localStorage).getItem(CONSENT_KEY) === 'accept'
  } catch (e) {
    return false
  }
}

/** Meta's standard loader, without the inline script (the CSP allows only the script host). */
export function loadPixel (win = window, doc = document) {
  if (typeof win.fbq === 'function') return false
  const fbq = function () {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments)
    else fbq.queue.push(arguments)
  }
  if (!win._fbq) win._fbq = fbq
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  fbq.queue = []
  win.fbq = fbq
  const script = doc.createElement('script')
  script.async = true
  script.src = PIXEL_SRC
  doc.head.appendChild(script)
  fbq('init', PIXEL_ID)
  fbq('track', 'PageView')
  return true
}

/** Standard event (CompleteRegistration) or, with custom, a custom one (JoinChallenge). */
export function trackPixel (name, params, eventId, custom, win = window) {
  if (typeof win.fbq !== 'function') return false
  const options = eventId ? { eventID: String(eventId) } : undefined
  win.fbq(custom ? 'trackCustom' : 'track', name, params || {}, options)
  return true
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

export default ({ app }, inject) => {
  if (hasConsent()) loadPixel()
  let lastPath = window.location.pathname + window.location.search
  app.router.afterEach((to) => {
    if (to.fullPath === lastPath) return
    lastPath = to.fullPath
    trackPixel('PageView')
  })
  inject('pixel', {
    // the visitor just accepted cookies
    consent: () => loadPixel(),
    track: (name, params, eventId) => trackPixel(name, params, eventId, false),
    trackCustom: (name, params, eventId) => trackPixel(name, params, eventId, true)
  })
}
