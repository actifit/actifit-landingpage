/**
 * Actifit is for users 18 and over. The API refuses an account it knows is younger:
 *   signup  -> 403 { accountCreated: false, reason: 'age_restricted', retryable: false }
 *   login / session routes -> 403 { error: 'age_restricted' }
 * The site never asks for an age; it shows "Actifit is for users 18 and over." and stops,
 * and a signed-in account is signed out. Every other 403 is handled as before.
 */
import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import { AGE_RESTRICTED, guardFetch, isSessionRequest } from '@/utils/ageRestriction'
import plugin from '@/plugins/age-restriction'
import signedChallengeLogin from '@/mixins/signedChallengeLogin'
import SignupPage from '@/pages/signup.vue'

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const response = (status, body) => ({
  ok: status < 400,
  status,
  json: () => Promise.resolve(body),
  clone () { return response(status, body) }
})
const SESSION = { headers: { 'x-acti-token': 'Bearer t' } }
const RESTRICTED = { error: AGE_RESTRICTED }
const ROOT = path.join(__dirname, '../../..')

// the signup page's template, rendered with these values
const renderSignup = (over = {}) => {
  const compiler = require('vue-template-compiler')
  const src = fs.readFileSync(path.join(ROOT, 'pages/signup.vue'), 'utf8')
  const tpl = src.slice(src.indexOf('<template>') + 10, src.lastIndexOf('</template>', src.indexOf('<script>')))
  const { render, staticRenderFns } = compiler.compileToFunctions(tpl)
  const methods = SignupPage.options ? SignupPage.options.methods : SignupPage.methods
  return new Vue({
    render, staticRenderFns,
    components: { NavbarBrand: { render: (h) => h('div') }, Footer: { render: (h) => h('div') } },
    data: () => ({
      signupAvailable: true, accountCreated: false, resultReturned: false, processStarted: false, checkingFunds: false,
      quoting: false, paymentSent: false, promo_code_chkbx: false, promo_code_val: '', transferType: 'HIVE', quote: null,
      username_invalid: '', username_exists: '', recaptchaUnavailable: false, captcha_invalid: '', error_proceeding: false,
      error_msg: '', email: '', privatePostKey: 'k', currentStep: 1, ageRestricted: false, ...over,
    }),
    methods: Object.fromEntries(Object.keys(methods).map((m) => [m, () => {}]).concat([['$t', (k) => k]])),
  }).$mount().$el.outerHTML
}

it('the refusal message exists in every locale', () => {
  const files = fs.readdirSync(path.join(ROOT, 'lang')).filter((f) => f.endsWith('.js'))
  expect(files).toHaveLength(14)
  for (const f of files) {
    const mod = require(path.join(ROOT, 'lang', f))
    expect([f, typeof (mod.default || mod).age_restricted_notice]).toEqual([f, 'string'])
    const support = (mod.default || mod).age_restricted_support
    expect([f, /info@actifit\.io/.test(support) && /discord\.gg/.test(support) && /t\.me\/actifit/.test(support)]).toEqual([f, true])
  }
})

describe('isSessionRequest', () => {
  const API = 'https://api.actifit.io/'
  it('a session token sent to Actifit\'s API or the site\'s /api/proxy/', () => {
    expect(isSessionRequest(API + 'tipAccount/', SESSION, API)).toBe(true)
    expect(isSessionRequest(API + 'x', { headers: { 'X-Acti-Token': 'Bearer t' } }, API)).toBe(true)
    expect(isSessionRequest(API + 'x', { headers: { has: (n) => n === 'x-acti-token' } }, API)).toBe(true)
    expect(isSessionRequest(API + 'x', { headers: [['X-Acti-Token', 'Bearer t']] }, API)).toBe(true) // [name, value] pairs
    expect(isSessionRequest({ url: API + 'x', headers: { has: (n) => n === 'x-acti-token' } }, undefined, API)).toBe(true) // a Request
    expect(isSessionRequest('/api/proxy/userSettings', SESSION, API)).toBe(true)
  })

  it('not public reads, signup, login answers (the login form has its own message) or other hosts', () => {
    expect(isSessionRequest(API + 'app/signupQuote', { headers: { 'Content-Type': 'x' } }, API)).toBe(false)
    expect(isSessionRequest(API + 'user/alice', undefined, API)).toBe(false)
    expect(isSessionRequest('/api/proxy/loginVerify', {}, API)).toBe(false)
    expect(isSessionRequest('https://elsewhere.example/x', SESSION, API)).toBe(false)
    expect(isSessionRequest('https://api.actifit.io.evil.example/x', SESSION, API)).toBe(false)
    expect(isSessionRequest('/other/path', SESSION, API)).toBe(false)
    expect(isSessionRequest(API + 'x', SESSION)).toBe(false) // no API base given: only the proxy counts
  })
})

describe('guardFetch', () => {
  const API = 'https://api.actifit.io/'
  const opts = { apiBase: API }
  it('a 403 age_restricted on a session request signs out once, and passes the response on', async () => {
    const onRestricted = jest.fn()
    const res = response(403, RESTRICTED)
    const fetchFn = jest.fn(() => Promise.resolve(res))
    const guarded = guardFetch(fetchFn, onRestricted, opts)
    expect(await guarded(API + 'tipAccount/', SESSION)).toBe(res)
    await guarded(API + 'userSettings/', SESSION)
    await flush()
    expect(onRestricted).toHaveBeenCalledTimes(1)
    expect(fetchFn).toHaveBeenCalledWith(API + 'tipAccount/', SESSION)
  })

  it('a later successful session request (signed in again) re-arms it', async () => {
    const onRestricted = jest.fn()
    const queue = [response(403, RESTRICTED), response(200, {}), response(403, RESTRICTED)]
    const guarded = guardFetch(() => Promise.resolve(queue.shift()), onRestricted, opts)
    for (let i = 0; i < 3; i++) { await guarded(API + 'x', SESSION); await flush() }
    expect(onRestricted).toHaveBeenCalledTimes(2)
  })

  it('a login refusal is left to the login form (no second message)', async () => {
    const onRestricted = jest.fn()
    await guardFetch(() => Promise.resolve(response(403, RESTRICTED)), onRestricted, opts)('/api/proxy/loginVerify', {})
    await flush()
    expect(onRestricted).not.toHaveBeenCalled()
  })

  it('an unrelated 403, another status, a public request or another host changes nothing', async () => {
    const onRestricted = jest.fn()
    const run = (res, url, init) => guardFetch(() => Promise.resolve(res), onRestricted, opts)(url, init)
    const expired = response(403, { error: 'Invalid token' })
    expect(await run(expired, API + 'tipAccount/', SESSION)).toBe(expired)
    await run(response(401, RESTRICTED), API + 'tipAccount/', SESSION)
    await run(response(403, RESTRICTED), API + 'user/alice')
    await run(response(403, RESTRICTED), 'https://elsewhere.example/x', SESSION)
    await run(response(403, 'plain text'), API + 'tipAccount/', SESSION)
    await flush()
    expect(onRestricted).not.toHaveBeenCalled()
  })

  it('a body that is not JSON is ignored', async () => {
    const onRestricted = jest.fn()
    const res = { status: 403, ok: false, clone: () => ({ json: () => Promise.reject(new SyntaxError('x')) }) }
    expect(await guardFetch(() => Promise.resolve(res), onRestricted, opts)(API + 'x', SESSION)).toBe(res)
    await flush()
    expect(onRestricted).not.toHaveBeenCalled()
  })
})

describe('the plugin', () => {
  const realFetch = window.fetch
  const realNotify = Vue.notify
  afterEach(() => { window.fetch = realFetch; Vue.notify = realNotify; localStorage.clear() })

  it('signs out with the site logout and shows the notice, on any page', async () => {
    window.fetch = jest.fn(() => Promise.resolve(response(403, RESTRICTED)))
    Vue.notify = jest.fn()
    localStorage.setItem('std_login', 'true')
    localStorage.setItem('std_login_name', 'kid')
    const store = { commit: jest.fn(), dispatch: jest.fn() }
    plugin({ app: { i18n: { t: (k) => k } }, store })
    await window.fetch('/api/proxy/userSettings/', SESSION)
    await flush()
    expect(store.commit).toHaveBeenCalledWith('setStdLoginUser', false)
    expect(store.dispatch).toHaveBeenCalledWith('steemconnect/logout')
    expect(localStorage.getItem('std_login')).toBeNull()
    expect(localStorage.getItem('std_login_name')).toBeNull()
    expect(Vue.notify).toHaveBeenCalledWith(expect.objectContaining({ group: 'age-restricted', text: 'age_restricted_notice<br>age_restricted_support' }))
  })
})

describe('login', () => {
  const makeVm = () => {
    const vm = { error_proceeding: false, error_msg: '', login_in_progress: true, keep_loggedin_val: false, $t: (k) => k }
    Object.keys(signedChallengeLogin.methods).forEach((k) => { vm[k] = signedChallengeLogin.methods[k].bind(vm) })
    return vm
  }
  afterEach(() => { delete global.fetch })

  it('/loginVerify refused as under 18 says so', async () => {
    global.fetch = jest.fn(() => Promise.resolve(response(403, RESTRICTED)))
    const vm = makeVm()
    expect(await vm.submitLoginVerify('kid', 'n', 'sig', 'posting')).toBeNull()
    expect(vm.error_msg).toBe('age_restricted_notice')
  })

  it('other 403s keep their messages', async () => {
    const vm = makeVm()
    global.fetch = jest.fn(() => Promise.resolve(response(403, { success: false, message: 'Login request expired. Please try again.' })))
    await vm.submitLoginVerify('alice', 'n', 'sig', 'posting')
    expect(vm.error_msg).toBe('login_request_expired')
    global.fetch = jest.fn(() => Promise.resolve(response(403, { error: 'Invalid signature' })))
    await vm.submitLoginVerify('alice', 'n', 'sig', 'posting')
    expect(vm.error_msg).toBe('login_error')
    global.fetch = jest.fn(() => Promise.resolve(response(403, { success: false })))
    await vm.requestLoginChallenge('alice')
    expect(vm.error_msg).toBe('login_error')
  })
})

describe('signup', () => {
  const methods = SignupPage.options ? SignupPage.options.methods : SignupPage.methods
  const PASSWORD = 'p4ssw0rdmadeinthebrowser'
  const makeVm = (over = {}) => {
    const vm = {
      signupAvailable: true, quoting: false, checkingFunds: false, processStarted: false,
      resultReturned: false, accountCreated: false, quote: null, referrer: '', email: '',
      promo_code_chkbx: false, promo_code_val: '', transferType: 'HIVE', username_exists: '',
      username_invalid: '', captcha_invalid: '', error_proceeding: false, error_msg: '',
      ageRestricted: false, paymentWaitUntil: 0, pollTimer: null, _isDestroyed: false,
      reg: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      $t: (k) => k,
      $refs: {
        'account-username': { value: 'kid' },
        'account-password': { value: PASSWORD },
        'account-password-confirm': { value: PASSWORD },
      },
      passSignupCaptcha: jest.fn().mockResolvedValue(true),
      freshCaptchaToken: jest.fn().mockResolvedValue('tok'),
      ...over,
    }
    for (const [name, fn] of Object.entries(methods)) {
      if (!(name in vm)) vm[name] = fn.bind(vm)
    }
    return vm
  }
  const REFUSED = { accountCreated: false, reason: AGE_RESTRICTED, retryable: false }
  const QUOTED = { enabled: true, reason: 'quoted', memo: 'signup:0123456789abcdef01234567', amounts: { HIVE: '8.334' }, signup_account: 'actifit.signup' }
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  it('a quote refused as under 18 shows the notice and stops', async () => {
    global.fetch = jest.fn(() => Promise.resolve(response(403, REFUSED)))
    const vm = makeVm()
    expect(await vm.getQuote()).toBe(false)
    expect(vm.error_msg).toBe('age_restricted_notice')
    expect(vm.ageRestricted).toBe(true)
    expect(vm.quote).toBeNull()
  })

  it('an account request refused as under 18 shows the notice, with no retry and no generic error box', async () => {
    jest.useFakeTimers()
    const queue = [QUOTED, REFUSED]
    global.fetch = jest.fn(() => Promise.resolve(response(200, queue.shift())))
    const vm = makeVm()
    await vm.getQuote()
    await vm.checkFunds()
    jest.runOnlyPendingTimers()
    expect(global.fetch).toHaveBeenCalledTimes(2)
    expect(vm.error_msg).toBe('age_restricted_notice')
    expect(vm.ageRestricted).toBe(true)
    expect(vm.checkingFunds).toBe(false)
    expect(vm.resultReturned).toBe(false)
    jest.useRealTimers()
  })

  it('once refused, the page offers no button to try again', () => {
    expect(renderSignup()).toContain('swk_continue')
    const html = renderSignup({ ageRestricted: true, error_proceeding: true, error_msg: 'age_restricted_notice' })
    expect(html).toContain('age_restricted_notice')
    expect(html).not.toMatch(/swk_continue|Steem_sent|create_account/)
    expect(html).toContain('age_restricted_support') // where to write, also after a payment
    expect(renderSignup()).not.toContain('age_restricted_support')
  })

  it('a refusal after a quote hides the payment details', () => {
    const quote = { amount: '8.334', currency: 'HIVE', account: 'actifit.signup', memo: 'signup:x' }
    expect(renderSignup({ quote })).toContain('swk_send_exactly')
    expect(renderSignup({ quote, ageRestricted: true, error_proceeding: true, error_msg: 'age_restricted_notice' })).not.toContain('swk_send_exactly')
  })

  it('other refusals are unchanged', async () => {
    global.fetch = jest.fn(() => Promise.resolve(response(403, { reason: 'rate_limited' })))
    const vm = makeVm()
    await vm.getQuote()
    expect(vm.error_msg).toBe('swk_rate_limited')
    expect(vm.ageRestricted).toBe(false)
  })
})
