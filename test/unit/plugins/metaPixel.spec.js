/**
 * Meta pixel: only with cookie consent, only for a logged-out visitor, only on Arena
 * challenge pages, never Meta's automatic collection, and gone (full page load) once the
 * visitor leaves the Arena or logs in.
 */
import fs from 'fs'
import path from 'path'
import metaPixel, {
  PIXEL_ID, CONSENT_KEY, PIXEL_SRC, pixelRoute, hasConsent, hasSession, loadPixel, pixelLoaded,
  trackPageView, metaBrowserIds, clickIdFrom, keepClickId, reloadTo, SESSION_KEYS
} from '@/plugins/metaPixel'

const ROOT = path.join(__dirname, '../../..')
const calls = () => window.fbq.queue.map((a) => Array.from(a))
const setPath = (p) => window.history.replaceState({}, '', p)

// the plugin wired to a stub router and store; returns its hooks and the injected $pixel
const install = () => {
  const router = { beforeEach: jest.fn(), afterEach: jest.fn() }
  const store = { subscribe: jest.fn() }
  const inject = jest.fn()
  metaPixel({ app: { router }, store }, inject)
  return {
    before: router.beforeEach.mock.calls[0][0],
    after: router.afterEach.mock.calls[0][0],
    onMutation: store.subscribe.mock.calls[0][0],
    api: inject.mock.calls[0][1]
  }
}
// window.location stand-in for full-load checks
const withLocation = (over, fn) => {
  const real = window.location
  delete window.location
  window.location = { ...real, pathname: '/arena/hold-strong', search: '', hash: '', assign: jest.fn(), replace: jest.fn(), reload: jest.fn(), ...over }
  try { return fn(window.location) } finally { window.location = real }
}

describe('plugins/metaPixel.js', () => {
  beforeEach(() => {
    localStorage.clear()
    delete window.fbq
    delete window._fbq
    document.head.querySelectorAll('script').forEach((s) => s.remove())
    setPath('/arena/hold-strong')
    for (const name of ['_fbp', '_fbc']) document.cookie = name + '=; Max-Age=0; path=/'
  })

  it('runs only on Arena challenge pages', () => {
    for (const p of ['/arena/hold-strong', '/arena/def_hold_strong@2027-01-04', '/arena/def_x?promo=a', '/arena/def_x/']) expect(pixelRoute(p)).toBe(true)
    for (const p of ['/', '/arena', '/arena/', '/arena/create', '/arena/privacy-policy-x/y', '/auth', '/auth?access_token=abc',
      '/signup', '/wallet', '/arena/x/y', '/login', '/arena/%E0%A4%A', undefined]) expect(pixelRoute(p)).toBe(false)
  })

  it('needs the cookie banner\'s accept', () => {
    expect(hasConsent()).toBe(false)
    localStorage.setItem(CONSENT_KEY, 'decline')
    expect(hasConsent()).toBe(false)
    localStorage.setItem(CONSENT_KEY, 'accept')
    expect(hasConsent()).toBe(true)
    expect(hasConsent({ getItem: () => { throw new Error('blocked') } })).toBe(false)
  })

  it('sees any sign of a session or key, HiveAuth leftovers too (and assumes one when storage cannot be read)', () => {
    expect(hasSession()).toBe(false)
    expect(SESSION_KEYS).toEqual(expect.arrayContaining(['access_token', 'actiToken', 'std_login', 'acti_posting_key',
      'acti_blurt_posting_key', 'hiveauth_has_token', 'key', '3s_access_token']))
    for (const key of SESSION_KEYS) {
      localStorage.clear()
      localStorage.setItem(key, 'x')
      expect(hasSession()).toBe(true)
    }
    expect(hasSession({ getItem: () => { throw new Error('blocked') } })).toBe(true)
  })

  it('without consent: nothing loads and route changes send nothing', () => {
    const { after } = install()
    expect(window.fbq).toBeUndefined()
    after({ path: '/arena/def_other', fullPath: '/arena/def_other' })
    expect(window.fbq).toBeUndefined()
  })

  it('with consent, logged out, on a challenge page: Meta\'s script once, automatic collection off, then our pixel and the page', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    install()
    expect(document.querySelectorAll('script[src="' + PIXEL_SRC + '"]').length).toBe(1)
    expect(calls()).toEqual([['set', 'autoConfig', false, PIXEL_ID], ['init', PIXEL_ID], ['track', 'PageView']])
    expect(window.fbq.disablePushState).toBe(true)
    expect(loadPixel()).toBe(false) // already there
    expect(document.querySelectorAll('script[src="' + PIXEL_SRC + '"]').length).toBe(1)
  })

  it('never next to a session, even with consent on a challenge page', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    localStorage.setItem('access_token', 'jwt')
    const { api } = install()
    api.consent()
    expect(window.fbq).toBeUndefined()
  })

  it.each(['/auth?access_token=secret', '/signup?promo=x', '/wallet', '/', '/arena/create'])('with consent, never on %s', (p) => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    setPath(p)
    const { api } = install()
    api.consent()
    expect(window.fbq).toBeUndefined()
    expect(document.querySelector('script[src="' + PIXEL_SRC + '"]')).toBeNull()
  })

  it('accepting cookies on a challenge page loads it (the banner calls $pixel.consent)', () => {
    const { api } = install()
    expect(api.loaded()).toBe(false)
    api.consent()
    expect(api.loaded()).toBe(true)
  })

  it('leaving the Arena with the pixel loaded is a full load, the navigation left pending', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    withLocation({}, (loc) => {
      const { before, after } = install()
      const next = jest.fn()
      before({ path: '/wallet', fullPath: '/wallet?x=1' }, {}, next)
      expect(loc.assign).toHaveBeenCalledWith('/wallet?x=1')
      expect(next).not.toHaveBeenCalled() // next(false) would push the old URL back
      const next2 = jest.fn()
      before({ path: '/arena/def_other', fullPath: '/arena/def_other' }, {}, next2)
      expect(next2).toHaveBeenCalledWith()
      after({ path: '/arena/def_other', fullPath: '/arena/def_other' })
      expect(calls()[3]).toEqual(['track', 'PageView'])
    })
  })

  it('Back/Forward (the URL already moved): reload, so history is not rewritten, also with a #hash', () => {
    withLocation({ pathname: '/wallet', search: '', hash: '' }, (loc) => {
      reloadTo('/wallet')
      expect(loc.reload).toHaveBeenCalled()
      expect(loc.assign).not.toHaveBeenCalled()
    })
    withLocation({ pathname: '/privacy-policy', search: '', hash: '#meta' }, (loc) => {
      reloadTo('/privacy-policy#meta')
      expect(loc.reload).toHaveBeenCalled()
      expect(loc.replace).not.toHaveBeenCalled() // a same-URL replace with a hash would only scroll
    })
    withLocation({}, (loc) => {
      reloadTo('/wallet')
      expect(loc.assign).toHaveBeenCalledWith('/wallet')
    })
  })

  it('without the pixel loaded the router never forces a page load', () => {
    withLocation({}, (loc) => {
      const { before } = install()
      const next = jest.fn()
      before({ path: '/wallet', fullPath: '/wallet' }, {}, next)
      expect(loc.assign).not.toHaveBeenCalled()
      expect(next).toHaveBeenCalledWith()
    })
  })

  it('logging in on the page while it is loaded reloads without it', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    withLocation({}, (loc) => {
      const { onMutation } = install()
      onMutation({ type: 'setBchain' })
      expect(loc.reload).not.toHaveBeenCalled()
      onMutation({ type: 'steemconnect/login' })
      expect(loc.reload).toHaveBeenCalled()
    })
  })

  it('logging in from another tab while it is loaded reloads without it; the reloaded page does not load it', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    const listen = jest.spyOn(window, 'addEventListener')
    withLocation({}, (loc) => {
      install()
      // this install's own handler (earlier tests' installs registered theirs too)
      const onStorage = listen.mock.calls.filter((c) => c[0] === 'storage').pop()[1]
      onStorage()
      expect(loc.reload).not.toHaveBeenCalled() // still logged out
      localStorage.setItem('acti_posting_key', 'x')
      onStorage()
      expect(loc.reload).toHaveBeenCalledTimes(1)
      delete window.fbq
      install()
      expect(window.fbq).toBeUndefined()
    })
    listen.mockRestore()
  })

  it('consent withdrawn in another tab, or a page restored from the back/forward cache after a login, reloads without it', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    const listen = jest.spyOn(window, 'addEventListener')
    withLocation({}, (loc) => {
      install()
      const handler = (type) => listen.mock.calls.filter((c) => c[0] === type).pop()[1]
      localStorage.removeItem(CONSENT_KEY)
      handler('storage')()
      expect(loc.reload).toHaveBeenCalledTimes(1)
      localStorage.setItem(CONSENT_KEY, 'accept')
      handler('pageshow')({ persisted: false }) // a normal load: nothing to do
      expect(loc.reload).toHaveBeenCalledTimes(1)
      handler('pageshow')({ persisted: true })
      expect(loc.reload).toHaveBeenCalledTimes(1) // restored, still logged out and consented
      localStorage.setItem('access_token', 'jwt')
      handler('pageshow')({ persisted: true })
      expect(loc.reload).toHaveBeenCalledTimes(2)
    })
    listen.mockRestore()
  })

  it('never uses an fbq some other script defined', () => {
    const other = jest.fn()
    window.fbq = other
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    expect(loadPixel()).toBe(false)
    expect(trackPageView()).toBe(false)
    expect(pixelLoaded()).toBe(false)
    expect(other).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('reads only well-formed _fbp/_fbc cookies (for the server-side events)', () => {
    expect(metaBrowserIds('a=1; _fbp=fb.1.1700000000000.123456789; _fbc=fb.1.1700000000000.AbC_d-1')).toEqual({ fbp: 'fb.1.1700000000000.123456789', fbc: 'fb.1.1700000000000.AbC_d-1' })
    expect(metaBrowserIds('_fbp=<script>; _fbc=')).toEqual({})
    expect(metaBrowserIds(undefined)).toEqual({})
  })

  const AD = '/arena/hold-strong?promo=x&fbclid=IwAR0ad_click-1'
  const fbc = () => metaBrowserIds(document.cookie).fbc

  it('an ad visitor who accepts cookies only on the signup page still has the ad\'s click id, and no pixel there', () => {
    setPath(AD)
    const { api } = install()
    setPath('/signup?promo=x') // the Join button: same page load
    expect(document.cookie).not.toContain('IwAR0')
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('IwAR0')
    api.consent()
    expect(fbc()).toMatch(/^fb\.1\.\d{13}\.IwAR0ad_click-1$/)
    expect(window.fbq).toBeUndefined()
  })

  it('cookies accepted earlier: the click id is kept at once; never next to a session', () => {
    setPath(AD)
    localStorage.setItem(CONSENT_KEY, 'accept')
    localStorage.setItem('access_token', 'jwt')
    install().api.consent()
    expect(fbc()).toBeUndefined()
    localStorage.removeItem('access_token')
    install()
    expect(fbc()).toContain('.IwAR0ad_click-1')
  })

  it('declined or not answered: nothing is kept', () => {
    setPath(AD)
    install()
    expect(fbc()).toBeUndefined()
    localStorage.setItem(CONSENT_KEY, 'decline')
    install()
    expect(fbc()).toBeUndefined()
  })

  it('the same click keeps its time, a new click replaces it, a visit without one changes nothing', () => {
    document.cookie = '_fbc=fb.1.1700000000000.first; path=/'
    expect(keepClickId('first', true)).toBe(false)
    expect(keepClickId(null, true)).toBe(false)
    expect(fbc()).toBe('fb.1.1700000000000.first')
    expect(keepClickId('second', true)).toBe(true)
    expect(fbc()).toMatch(/\.second$/)
  })

  it('is set for the whole site, as Meta does, so withdrawing consent clears it', () => {
    const set = jest.spyOn(document, 'cookie', 'set')
    keepClickId('abc', true, 'www.actifit.io')
    expect(set).toHaveBeenCalledWith(expect.stringMatching(/^_fbc=fb\.1\.\d{13}\.abc; Max-Age=7776000; path=\/; SameSite=Lax; domain=\.actifit\.io$/))
    set.mockRestore()
  })

  it('takes only a well-formed click id, up to 500 characters', () => {
    expect(clickIdFrom('?a=1&fbclid=Ab_-9')).toBe('Ab_-9')
    for (const bad of ['', undefined, '?fbclid=', '?fbclid=a;b', '?fbclid=%3Cscript%3E', '?fbclid=a.b', '?fbclid=' + 'a'.repeat(501)]) expect(clickIdFrom(bad)).toBeNull()
    const long = 'a'.repeat(500)
    expect(clickIdFrom('?fbclid=' + long)).toBe(long)
    expect(metaBrowserIds('_fbc=fb.1.1700000000000.' + long).fbc).toBe('fb.1.1700000000000.' + long)
  })

  it('the banner\'s accept loads it, its privacy link is absolute, and the CSP allows only Meta\'s script paths', () => {
    const footer = fs.readFileSync(path.join(ROOT, 'components/Footer.vue'), 'utf8')
    expect(footer).toMatch(/handleCookieAccepted\(\) \{\s*\/\/[^\n]*\n\s*if \(this\.\$pixel\) this\.\$pixel\.consent\(\);/)
    expect(footer).toContain('<router-link to="/privacy-policy">')
    const conf = fs.readFileSync(path.join(ROOT, 'nuxt.config.js'), 'utf8')
    expect(conf).toContain("'https://connect.facebook.net/en_US/fbevents.js'")
    expect(conf).toContain("'https://connect.facebook.net/signals/'")
    expect(conf).not.toMatch(/'https:\/\/connect\.facebook\.net\/?'/)
    expect(conf).toContain("{ src: '~plugins/metaPixel.js', ssr: false }")
  })

  it('a login modal opened while it is loaded sends the visitor to the login page instead', () => {
    const src = fs.readFileSync(path.join(ROOT, 'components/LoginModal.vue'), 'utf8')
    expect(src).toMatch(/async mounted \(\) \{[\s\S]{0,300}if \(this\.\$pixel && this\.\$pixel\.loaded\(\)\) \{\s*window\.location\.assign\('\/login\?redirect='/)
    // the invite and join context (?promo, ?join, ?ref) survives the trip
    expect(src).toContain("encodeURIComponent(window.location.pathname + window.location.search)")
  })

  it('the privacy policy says where and when it runs, and offers withdrawing consent', () => {
    const page = fs.readFileSync(path.join(ROOT, 'pages/privacy-policy.vue'), 'utf8')
    expect(page).toContain('<strong>Meta Pixel</strong>')
    expect(page).toContain('Only after you accept cookies, only while you are not logged in, and only on Arena challenge pages')
    expect(page).toContain('@click="withdrawCookieConsent"')
    expect(page).toContain('our server may still report a challenge you join within 30 days')
    expect(page).toContain('about five weeks after the account was created')
  })
})

describe('pages/privacy-policy: withdrawing cookie consent', () => {
  it('clears the banner\'s choice and Meta\'s cookies, then reloads', () => {
    jest.useFakeTimers()
    const Page = require('@/pages/privacy-policy.vue').default
    const methods = Page.options ? Page.options.methods : Page.methods
    localStorage.setItem(CONSENT_KEY, 'accept')
    document.cookie = '_fbp=fb.1.1.1; path=/'
    const vm = { consentWithdrawn: false }
    try {
      withLocation({ hostname: 'actifit.io' }, (loc) => {
        methods.withdrawCookieConsent.call(vm)
        expect(localStorage.getItem(CONSENT_KEY)).toBeNull()
        expect(document.cookie).not.toContain('_fbp=')
        expect(vm.consentWithdrawn).toBe(true)
        jest.advanceTimersByTime(1500)
        expect(loc.reload).toHaveBeenCalled()
      })
    } finally {
      jest.useRealTimers()
    }
  })
})
