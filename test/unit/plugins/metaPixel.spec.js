/**
 * Meta pixel: nothing loads, and nothing is sent, before the visitor accepts cookies.
 */
import fs from 'fs'
import path from 'path'
import metaPixel, { PIXEL_ID, CONSENT_KEY, PIXEL_SRC, hasConsent, loadPixel, trackPixel, metaBrowserIds } from '@/plugins/metaPixel'

const ROOT = path.join(__dirname, '../../..')

describe('plugins/metaPixel.js', () => {
  beforeEach(() => {
    localStorage.clear()
    delete window.fbq
    delete window._fbq
    document.head.querySelectorAll('script').forEach((s) => s.remove())
  })

  it('needs the cookie banner\'s accept', () => {
    expect(hasConsent()).toBe(false)
    localStorage.setItem(CONSENT_KEY, 'decline')
    expect(hasConsent()).toBe(false)
    localStorage.setItem(CONSENT_KEY, 'accept')
    expect(hasConsent()).toBe(true)
    expect(hasConsent({ getItem: () => { throw new Error('blocked') } })).toBe(false)
  })

  it('without consent the plugin loads nothing and drops events', () => {
    const app = { router: { afterEach: jest.fn() } }
    const inject = jest.fn()
    metaPixel({ app }, inject)
    expect(window.fbq).toBeUndefined()
    expect(document.querySelector('script[src="' + PIXEL_SRC + '"]')).toBeNull()
    const api = inject.mock.calls[0][1]
    expect(api.track('CompleteRegistration', {}, 'e1')).toBe(false)
    // a route change sends nothing either
    app.router.afterEach.mock.calls[0][0]({ fullPath: '/other' })
    expect(window.fbq).toBeUndefined()
  })

  it('with consent: loads Meta\'s script once, inits our pixel and counts the page', () => {
    localStorage.setItem(CONSENT_KEY, 'accept')
    metaPixel({ app: { router: { afterEach: jest.fn() } } }, jest.fn())
    expect(document.querySelectorAll('script[src="' + PIXEL_SRC + '"]').length).toBe(1)
    expect(window.fbq.queue.map((a) => Array.from(a))).toEqual([['init', PIXEL_ID], ['track', 'PageView']])
    expect(loadPixel()).toBe(false) // already there
    expect(document.querySelectorAll('script[src="' + PIXEL_SRC + '"]').length).toBe(1)
  })

  it('accepting cookies later loads it (the banner calls $pixel.consent)', () => {
    const inject = jest.fn()
    metaPixel({ app: { router: { afterEach: jest.fn() } } }, inject)
    const api = inject.mock.calls[0][1]
    expect(window.fbq).toBeUndefined()
    api.consent()
    expect(typeof window.fbq).toBe('function')
    expect(api.trackCustom('JoinChallenge', { challenge_id: 'hold-strong' }, 'trx1')).toBe(true)
    expect(Array.from(window.fbq.queue[2])).toEqual(['trackCustom', 'JoinChallenge', { challenge_id: 'hold-strong' }, { eventID: 'trx1' }])
  })

  it('events carry the event id for deduplication, and none when there is none', () => {
    loadPixel()
    trackPixel('CompleteRegistration', { promo_code: 'x' }, 'evt')
    trackPixel('PageView')
    expect(Array.from(window.fbq.queue[2])).toEqual(['track', 'CompleteRegistration', { promo_code: 'x' }, { eventID: 'evt' }])
    expect(Array.from(window.fbq.queue[3])).toEqual(['track', 'PageView', {}, undefined])
  })

  it('the cookie banner\'s accept loads the pixel, and the CSP allows only Meta\'s script paths', () => {
    expect(fs.readFileSync(path.join(ROOT, 'components/Footer.vue'), 'utf8')).toMatch(/handleCookieAccepted\(\) \{\s*\/\/[^\n]*\n\s*if \(this\.\$pixel\) this\.\$pixel\.consent\(\);/)
    const conf = fs.readFileSync(path.join(ROOT, 'nuxt.config.js'), 'utf8')
    expect(conf).toContain("'https://connect.facebook.net/en_US/fbevents.js'")
    expect(conf).toContain("'https://connect.facebook.net/signals/'")
    expect(conf).not.toMatch(/'https:\/\/connect\.facebook\.net\/?'/)
    expect(conf).toContain("{ src: '~plugins/metaPixel.js', ssr: false }")
  })

  it('the privacy policy names the Meta Pixel and that it needs cookie consent', () => {
    const page = fs.readFileSync(path.join(ROOT, 'pages/privacy-policy.vue'), 'utf8')
    expect(page).toContain('<strong>Meta Pixel</strong>')
    expect(page).toContain('Only after you accept cookies')
  })

  it('reads only well-formed _fbp/_fbc cookies (for the server-side event)', () => {
    expect(metaBrowserIds('a=1; _fbp=fb.1.1700000000000.123456789; _fbc=fb.1.1700000000000.AbC_d-1')).toEqual({ fbp: 'fb.1.1700000000000.123456789', fbc: 'fb.1.1700000000000.AbC_d-1' })
    expect(metaBrowserIds('_fbp=<script>; _fbc=')).toEqual({})
    expect(metaBrowserIds('')).toEqual({})
    expect(metaBrowserIds(undefined)).toEqual({})
  })
})
