// Google Analytics is given the path and campaign tags, never the rest of the query, and is not
// loaded on the page that receives a sign-in answer.
import fs from 'fs'
import path from 'path'
import ga, { TRACKING_ID, isSignInReturn, pageLocation, pageReferrer } from '~/plugins/ga'

const WIF = '5J' + 'x'.repeat(49)
const ORIGIN = window.location.origin
const sent = () => window.dataLayer.map((a) => Array.from(a))
const scripts = () => [...document.head.querySelectorAll('script')].map((s) => s.src)
const setReferrer = (value) => Object.defineProperty(document, 'referrer', { value, configurable: true })

const install = () => {
  let go, ready
  window.onNuxtReady = (fn) => { ready = fn }
  ga({ app: { router: { afterEach: (fn) => { go = fn } } } })
  return { go, ready: () => ready() }
}

beforeEach(() => {
  delete window.dataLayer
  document.head.innerHTML = ''
  setReferrer('')
})

it('the landing page loads Google once, with the clean address', () => {
  const { go, ready } = install()
  expect(scripts()).toEqual([])
  go({ path: '/search', query: { q: 'my secret search', utm_source: 'x' } })
  go({ path: '/market', query: {} })
  ready()
  expect(scripts()).toEqual([`https://www.googletagmanager.com/gtag/js?id=${TRACKING_ID}`])
  const first = { page_path: '/search', page_location: `${ORIGIN}/search?utm_source=x` }
  const second = { page_path: '/market', page_location: `${ORIGIN}/market` }
  expect(sent()).toEqual([
    ['js', expect.any(Date)], ['set', { ...first, page_referrer: '' }], ['config', TRACKING_ID, first],
    ['set', second], ['config', TRACKING_ID, second]
  ])
  expect(JSON.stringify(sent())).not.toContain('secret')
})

it('nothing is loaded or sent on /auth; the next page loads it, without the address before', () => {
  setReferrer(`${ORIGIN}/auth?access_token=abc`)
  const { go, ready } = install()
  go({ path: '/auth', query: { access_token: 'abc' } })
  expect(scripts()).toEqual([])
  expect(sent()).toEqual([])
  go({ path: '/activity', query: {} })
  ready()
  expect(scripts()).toHaveLength(1)
  expect(JSON.stringify(sent())).not.toContain('abc')
  expect(sent()[1][1].page_referrer).toBe(`${ORIGIN}/auth`)
})

it('a page address that holds a key is not reported', () => {
  const { go } = install()
  go({ path: '/@' + WIF, query: {} })
  expect([scripts(), sent()]).toEqual([[], []])
  go({ path: '/market', query: {} })
  go({ path: '/@' + WIF, query: {} })
  expect(sent()).toHaveLength(3)
  expect(JSON.stringify(sent())).not.toContain(WIF)
})

it('an address no page matches is counted once the app is ready, by its path only', () => {
  window.history.replaceState({}, '', '/no-such-page?x=secret')
  install().ready()
  window.history.replaceState({}, '', '/')
  expect(sent()[2]).toEqual(['config', TRACKING_ID, { page_path: '/no-such-page', page_location: `${ORIGIN}/no-such-page` }])
})

it('isSignInReturn: /auth in any language, nothing else', () => {
  for (const p of ['/auth', '/auth/', '/fr/auth', '/AUTH', '/Auth/']) expect(isSignInReturn(p)).toBe(true)
  for (const p of ['/', '/author', '/@auth', '/authors/x', undefined]) expect(isSignInReturn(p)).toBe(false)
})

it('pageLocation keeps campaign tags only, and none that holds a key', () => {
  expect(pageLocation('/a', { utm_source: 's', utm_medium: 'm', gclid: '1', ref: 'x', access_token: 't', q: 'z', utm_other: 'o' }, 'https://s.io'))
    .toBe('https://s.io/a?utm_source=s&utm_medium=m&gclid=1')
  expect(pageLocation('/a', { utm_source: WIF, utm_medium: ['a', 'b'], utm_term: '' }, 'https://s.io')).toBe('https://s.io/a')
  expect(pageLocation('/a', undefined, 'https://s.io')).toBe('https://s.io/a')
})

it('pageReferrer: our own pages without their query, other sites as given', () => {
  expect(pageReferrer('https://s.io/auth?access_token=t', 'https://s.io')).toBe('https://s.io/auth')
  expect(pageReferrer('https://google.com/x?y=1', 'https://s.io')).toBe('https://google.com/x?y=1')
  expect(pageReferrer('', 'https://s.io')).toBe('')
  expect(pageReferrer(`https://s.io/${WIF}/x`, 'https://s.io')).toBe('https://s.io')
  expect(pageReferrer(`https://other.io/?q=${WIF}`, 'https://s.io')).toBe('https://other.io')
  expect(pageReferrer(`https://other.io/?q=a%20${WIF}%0A`, 'https://s.io')).toBe('https://other.io')
  expect(pageReferrer(`https://other.io/?q=${'k3'.repeat(24)}`, 'https://s.io')).toBe('https://other.io')
  expect(pageReferrer('https://other.io/?q=%E0%A4%A', 'https://s.io')).toBe('https://other.io/?q=%E0%A4%A')
})

it('nothing else in the configuration loads Google\'s script', () => {
  const cfg = fs.readFileSync(path.resolve(__dirname, '../../../nuxt.config.js'), 'utf8')
  expect(cfg).toContain("{ src: '~plugins/ga.js', ssr: false }")
  expect(cfg).not.toMatch(/nuxtjs\/gtm|gtm\.js|^ {2}gtm:/m)
  expect(cfg).toContain("'https://www.googletagmanager.com/gtag/'")
})
