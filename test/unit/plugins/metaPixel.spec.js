/**
 * Meta pixel: only with cookie consent, only on Arena challenge pages, never Meta's
 * automatic collection, and gone (full page load) once the visitor leaves the Arena.
 */
import fs from 'fs'
import path from 'path'
import metaPixel, {
  PIXEL_ID, CONSENT_KEY, PIXEL_SRC, PENDING_KEY, pixelRoute, hasConsent, loadPixel, pixelLoaded,
  trackPixel, queueRegistration, flushRegistration, metaBrowserIds
} from '@/plugins/metaPixel'

const ROOT = path.join(__dirname, '../../..')
const calls = () => window.fbq.queue.map((a) => Array.from(a))
const setPath = (p) => window.history.replaceState({}, '', p)

// the plugin wired to a stub router; returns its hooks and the injected $pixel
const install = () => {
  const router = { beforeEach: jest.fn(), afterEach: jest.fn() }
  const inject = jest.fn()
  metaPixel({ app: { router } }, inject)
  return {
    before: router.beforeEach.mock.calls[0][0],
    after: router.afterEach.mock.calls[0][0],
    api: inject.mock.calls[0][1]
  }
}

describe('plugins/metaPixel.js', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    delete window.fbq
    delete window._fbq
    document.head.querySelectorAll('script').forEach((s) => s.remove())
    setPath('/arena/hold-strong')
  })

  it('runs only on Arena challenge pages', () => {
    for (const p of ['/arena/hold-strong', '/arena/def_hold_strong@2027-01-04', '/arena/x?promo=a', '/arena/x/']) expect(pixelRoute(p)).toBe(true)
    for (const p of ['/', '/arena', '/arena/', '/auth', '/auth?access_token=abc', '/signup', '/wallet', '/arena/x/y', '/login', undefined]) expect(pixelRoute(p)).toBe(false)
  })

  it('needs the cookie banner\'s accept', () => {
    expect(hasConsent()).toBe(false)
    localStorage.setItem(CONSENT_KEY, 'decline')
    expect(hasConsent()).toBe(false)
    localStorage.setItem(CONSENT_KEY, 'accept')
    expect(hasConsent()).toBe(true)
    expect(hasConsent({ getItem: () => { throw new Error('blocked') } })).toBe(false)
  })

  it('without consent: nothing loads, events and route changes send nothing', () => {
    const { after, api } = install()
    expect(window.fbq).toBeUndefined()
    expect(api.track('CompleteRegistration', {}, 'e1')).toBe(false)
    after({ path: '/arena/other', fullPath: '/arena/other' })
    expect(window.fbq).toBeUndefined()
  })

  it('with consent, on a challenge page: Meta\'s script once, automatic collection off, then our pixel and the page', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    install()
    expect(document.querySelectorAll('script[src="' + PIXEL_SRC + '"]').length).toBe(1)
    expect(calls()).toEqual([['set', 'autoConfig', false, PIXEL_ID], ['init', PIXEL_ID], ['track', 'PageView']])
    expect(window.fbq.disablePushState).toBe(true)
    expect(loadPixel()).toBe(false) // already there
    expect(document.querySelectorAll('script[src="' + PIXEL_SRC + '"]').length).toBe(1)
  })

  it.each(['/auth?access_token=secret', '/signup?promo=x', '/wallet', '/'])('with consent, never on %s (not even a PageView)', (p) => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    setPath(p)
    const { api } = install()
    expect(window.fbq).toBeUndefined()
    api.consent()
    expect(window.fbq).toBeUndefined()
    expect(document.querySelector('script[src="' + PIXEL_SRC + '"]')).toBeNull()
  })

  it('accepting cookies on a challenge page loads it (the banner calls $pixel.consent)', () => {
    const { api } = install()
    expect(window.fbq).toBeUndefined()
    api.consent()
    expect(pixelLoaded()).toBe(true)
    expect(api.trackCustom('JoinChallenge', { challenge_id: 'hold-strong' }, 'trx1')).toBe(true)
    expect(calls()[3]).toEqual(['trackCustom', 'JoinChallenge', { challenge_id: 'hold-strong' }, { eventID: 'trx1' }])
  })

  it('leaving the Arena with the pixel loaded is a full page load; inside the Arena it counts the page', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    const assign = jest.fn()
    const realLocation = window.location
    delete window.location
    window.location = { ...realLocation, pathname: '/arena/hold-strong', assign }
    try {
      const { before, after } = install()
      const next = jest.fn()
      before({ path: '/wallet', fullPath: '/wallet?x=1' }, {}, next)
      expect(assign).toHaveBeenCalledWith('/wallet?x=1')
      expect(next).toHaveBeenCalledWith(false)
      const next2 = jest.fn()
      before({ path: '/arena/other', fullPath: '/arena/other' }, {}, next2)
      expect(next2).toHaveBeenCalledWith()
      after({ path: '/arena/other', fullPath: '/arena/other' })
      expect(calls()[3]).toEqual(['track', 'PageView', {}, undefined])
    } finally {
      window.location = realLocation
    }
  })

  it('a router without the pixel loaded never forces a page load', () => {
    const assign = jest.fn()
    const realLocation = window.location
    delete window.location
    window.location = { ...realLocation, pathname: '/arena/hold-strong', assign }
    try {
      const { before } = install()
      const next = jest.fn()
      before({ path: '/wallet', fullPath: '/wallet' }, {}, next)
      expect(assign).not.toHaveBeenCalled()
      expect(next).toHaveBeenCalledWith()
    } finally {
      window.location = realLocation
    }
  })

  it('signup queues CompleteRegistration; the challenge page sends it once, with the server\'s event id', () => {
    queueRegistration({ content_name: 'promo_signup', promo_code: 'hs' }, 'signup:abc')
    expect(flushRegistration()).toBe(false) // no pixel: kept for later
    expect(sessionStorage.getItem(PENDING_KEY)).not.toBeNull()
    localStorage.setItem(CONSENT_KEY, 'accept')
    install()
    expect(calls()[3]).toEqual(['track', 'CompleteRegistration', { content_name: 'promo_signup', promo_code: 'hs' }, { eventID: 'signup:abc' }])
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull()
    expect(flushRegistration()).toBe(false)
  })

  it('never uses an fbq some other script defined', () => {
    const other = jest.fn()
    window.fbq = other
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    expect(loadPixel()).toBe(false)
    expect(trackPixel('PageView')).toBe(false)
    expect(other).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('reads only well-formed _fbp/_fbc cookies (for the server-side event)', () => {
    expect(metaBrowserIds('a=1; _fbp=fb.1.1700000000000.123456789; _fbc=fb.1.1700000000000.AbC_d-1')).toEqual({ fbp: 'fb.1.1700000000000.123456789', fbc: 'fb.1.1700000000000.AbC_d-1' })
    expect(metaBrowserIds('_fbp=<script>; _fbc=')).toEqual({})
    expect(metaBrowserIds(undefined)).toEqual({})
  })

  it('the cookie banner\'s accept loads the pixel, and the CSP allows only Meta\'s script paths', () => {
    expect(fs.readFileSync(path.join(ROOT, 'components/Footer.vue'), 'utf8')).toMatch(/handleCookieAccepted\(\) \{\s*\/\/[^\n]*\n\s*if \(this\.\$pixel\) this\.\$pixel\.consent\(\);/)
    const conf = fs.readFileSync(path.join(ROOT, 'nuxt.config.js'), 'utf8')
    expect(conf).toContain("'https://connect.facebook.net/en_US/fbevents.js'")
    expect(conf).toContain("'https://connect.facebook.net/signals/'")
    expect(conf).not.toMatch(/'https:\/\/connect\.facebook\.net\/?'/)
    expect(conf).toContain("{ src: '~plugins/metaPixel.js', ssr: false }")
  })

  it('the privacy policy names the pixel, where it runs, and offers withdrawing consent', () => {
    const page = fs.readFileSync(path.join(ROOT, 'pages/privacy-policy.vue'), 'utf8')
    expect(page).toContain('<strong>Meta Pixel</strong>')
    expect(page).toContain('Only after you accept cookies, and only on Arena challenge pages')
    expect(page).toContain('@click="withdrawCookieConsent"')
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
    const realLocation = window.location
    delete window.location
    window.location = { ...realLocation, hostname: 'actifit.io', reload: jest.fn() }
    try {
      methods.withdrawCookieConsent.call(vm)
      expect(localStorage.getItem(CONSENT_KEY)).toBeNull()
      expect(document.cookie).not.toContain('_fbp=')
      expect(vm.consentWithdrawn).toBe(true)
      jest.advanceTimersByTime(1500)
      expect(window.location.reload).toHaveBeenCalled()
    } finally {
      window.location = realLocation
      jest.useRealTimers()
    }
  })
})
