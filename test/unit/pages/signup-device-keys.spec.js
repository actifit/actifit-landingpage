/**
 * Signup with keys made in the browser (actifit-bot signup_with_keys.js).
 *
 * The old signup sent the new account's master password to the server (/confirmPayment),
 * which is how keys leaked in the 2026-10-21 incident. Now the page derives the keys itself
 * and sends only the four PUBLIC keys: /app/signupQuote returns the amount and a memo bound
 * to those exact details, and /app/signupWithKeys creates the account once the payment is in.
 */
import fs from 'fs'
import path from 'path'
import qs from 'qs'
import hive from '@hiveio/hive-js'
import SignupPage from '@/pages/signup.vue'

const methods = SignupPage.options ? SignupPage.options.methods : SignupPage.methods
const ROOT = path.join(__dirname, '../../..')
const PASSWORD = 'p4ssw0rdmadeinthebrowser'
const KEYS = hive.auth.getPrivateKeys('newbie', PASSWORD, ['owner', 'active', 'posting', 'memo'])
const field = (value) => ({ value })

// a page vm wired to the real methods, with fetch answering from `answers` in order
const makeVm = (over = {}) => {
  const vm = {
    signupAvailable: true,
    quoting: false,
    checkingFunds: false,
    processStarted: false,
    resultReturned: false,
    accountCreated: false,
    quote: null,
    referrer: '',
    email: '',
    promo_code_chkbx: false,
    promo_code_val: '',
    transferType: 'HIVE',
    username_exists: '',
    username_invalid: '',
    captcha_invalid: '',
    error_proceeding: false,
    error_msg: '',
    paymentWaitUntil: 0,
    pollTimer: null,
    _isDestroyed: false,
    reg: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    $t: (k) => k,
    $refs: {
      'account-username': field('newbie'),
      'account-password': field(PASSWORD),
      'account-password-confirm': field(PASSWORD),
    },
    passSignupCaptcha: jest.fn().mockResolvedValue(true),
    ...over,
  }
  for (const [name, fn] of Object.entries(methods)) {
    if (!(name in over) && name !== 'passSignupCaptcha') vm[name] = fn.bind(vm)
  }
  return vm
}
const reply = (body) => Promise.resolve({ json: () => Promise.resolve(body) })
const answers = (...bodies) => {
  const queue = bodies.slice()
  return jest.fn(() => reply(queue.length > 1 ? queue.shift() : queue[0]))
}
// how express (body-parser urlencoded, extended: true) reads what the page sends
const sentBody = (call) => qs.parse(call[1].body)
const QUOTED = { enabled: true, reason: 'quoted', memo: 'signup:0123456789abcdef01234567', amounts: { HIVE: '8.334' }, signup_account: 'actifit.signup', afit_reward: 100 }

describe('what leaves the page', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  test('the four public keys, as an object the API parses, and nothing secret', async () => {
    global.fetch = answers(QUOTED)
    const vm = makeVm({ referrer: 'mcfarhat', email: 'me@example.com' })
    await expect(vm.getQuote()).resolves.toBe(true)
    const [url, opts] = global.fetch.mock.calls[0]
    expect(url).toBe(process.env.actiAppUrl + 'app/signupQuote')
    expect(opts.method).toBe('POST')
    // a "simple" request: the browser sends it cross-site without a CORS preflight
    expect(opts.headers['Content-Type']).toBe('application/x-www-form-urlencoded')
    expect(sentBody(global.fetch.mock.calls[0])).toEqual({
      new_account: 'newbie',
      sent_cur: 'HIVE',
      referrer: 'mcfarhat',
      email: 'me@example.com',
      keys: { owner: KEYS.ownerPubkey, active: KEYS.activePubkey, posting: KEYS.postingPubkey, memo: KEYS.memoPubkey },
    })
    for (const k of Object.values(sentBody(global.fetch.mock.calls[0]).keys)) expect(k).toMatch(/^STM[1-9A-HJ-NP-Za-km-z]{50}$/)
  })

  test('the password and the private keys are never in any request', async () => {
    global.fetch = answers(QUOTED, { accountCreated: true, reason: 'created', paymentReceivedTx: 'abc' })
    const vm = makeVm()
    await vm.getQuote()
    await vm.checkFunds()
    expect(vm.accountCreated).toBe(true)
    expect(global.fetch).toHaveBeenCalledTimes(2)
    for (const [url, opts] of global.fetch.mock.calls) {
      for (const secret of [PASSWORD, KEYS.owner, KEYS.active, KEYS.posting, KEYS.memo]) {
        expect(url + opts.body).not.toContain(secret)
      }
      expect(opts.body).not.toMatch(/new_pass|password/)
    }
  })

  test('the account request repeats the quoted details plus the memo', async () => {
    global.fetch = answers(QUOTED, { accountCreated: true, reason: 'created' })
    const vm = makeVm()
    await vm.getQuote()
    await vm.checkFunds()
    const [url] = global.fetch.mock.calls[1]
    expect(url).toBe(process.env.actiAppUrl + 'app/signupWithKeys')
    expect(sentBody(global.fetch.mock.calls[1])).toEqual({ ...sentBody(global.fetch.mock.calls[0]), memo: QUOTED.memo })
  })

  test('a referral to yourself or an empty promo code is left out', () => {
    const vm = makeVm({ referrer: 'newbie', promo_code_chkbx: true, promo_code_val: '  ' })
    const f = vm.signupFields()
    expect(f).not.toHaveProperty('referrer')
    expect(f).not.toHaveProperty('promo_code')
  })
})

describe('the quote', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  test('shows the server amount, account, memo and AFIT reward', async () => {
    global.fetch = answers(QUOTED)
    const vm = makeVm()
    await vm.getQuote()
    expect(vm.quote).toMatchObject({ memo: QUOTED.memo, amount: '8.334', currency: 'HIVE', account: 'actifit.signup', afit_reward: 100 })
  })

  test('a referral link to an account that does not exist: quoted again without it', async () => {
    global.fetch = answers({ reason: 'invalid_referrer' }, QUOTED)
    const vm = makeVm({ referrer: 'nobodyhere' })
    await expect(vm.getQuote()).resolves.toBe(true)
    expect(sentBody(global.fetch.mock.calls[1])).not.toHaveProperty('referrer')
    expect(vm.quote.fields).not.toHaveProperty('referrer')
  })

  test.each([
    [{ enabled: true, reason: 'username_taken' }, 'choose_proper_username'],
    [{ enabled: false, reason: 'signup_disabled' }, 'swk_paused'],
    [{ enabled: true, reason: 'promo_invalid' }, 'swk_promo_invalid'],
    [{ reason: 'rate_limited', retry_after: 3600 }, 'swk_rate_limited'],
    [{ enabled: true, reason: 'price_unavailable', retryable: true }, 'swk_try_again'],
    // a paid quote must carry an amount and an account, or nothing can be paid
    [{ enabled: true, reason: 'quoted', memo: 'signup:0123456789abcdef01234567' }, 'swk_try_again'],
  ])('%j: no payment details, and says why', async (body, msg) => {
    global.fetch = answers(body)
    const vm = makeVm()
    await expect(vm.getQuote()).resolves.toBe(false)
    expect(vm.quote).toBe(null)
    expect(vm.error_msg).toBe(msg)
    expect(vm.quoting).toBe(false)
  })

  test('API unreachable: an error, not a stuck button', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const vm = makeVm()
    await expect(vm.getQuote()).resolves.toBe(false)
    expect(vm.error_msg).toBe('swk_try_again')
    expect(vm.quoting).toBe(false)
  })

  test('local checks run first: a password that was not confirmed sends nothing', async () => {
    global.fetch = jest.fn()
    const vm = makeVm()
    vm.$refs['account-password-confirm'] = field('typo')
    await vm.getQuote()
    expect(global.fetch).not.toHaveBeenCalled()
    expect(vm.error_msg).toBe('copy_password_confirm')
  })

  test('editing the details drops the quote, but not while a payment is being checked', () => {
    const vm = makeVm({ quote: { memo: 'm' }, checkingFunds: true })
    vm.editDetails()
    expect(vm.quote).not.toBe(null)
    vm.checkingFunds = false
    vm.editDetails()
    expect(vm.quote).toBe(null)
  })
})

describe('waiting for the payment', () => {
  const realFetch = global.fetch
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => { jest.useRealTimers(); global.fetch = realFetch })
  const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }

  test('payment_pending checks again after retry_after, then creates the account', async () => {
    global.fetch = answers(
      { accountCreated: false, reason: 'payment_pending', retryable: true, retry_after: 10 },
      { accountCreated: true, reason: 'created', paymentReceivedTx: 'abc' })
    const vm = makeVm({ quote: { fields: { new_account: 'newbie' }, memo: QUOTED.memo, amount: '8.334' } })
    await vm.checkFunds()
    expect(vm.checkingFunds).toBe(true)
    expect(global.fetch).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(10000)
    await flush()
    expect(global.fetch).toHaveBeenCalledTimes(2)
    expect(vm.accountCreated).toBe(true)
    expect(vm.checkingFunds).toBe(false)
    expect(vm.resultReturned).toBe(true)
  })

  test('after 20 minutes without a payment it stops and says to try again later', async () => {
    global.fetch = answers({ accountCreated: false, reason: 'payment_pending', retryable: true, retry_after: 10 })
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo, amount: '1' } })
    await vm.checkFunds()
    for (let i = 0; i < 130; i++) { jest.advanceTimersByTime(10000); await flush() }
    expect(vm.checkingFunds).toBe(false)
    expect(vm.error_msg).toBe('swk_not_seen_yet')
    // not a failure: no "contact support" box, and the quote stays for the next click
    expect(vm.resultReturned).toBe(false)
    expect(vm.quote).not.toBe(null)
    expect(global.fetch.mock.calls.length).toBeLessThanOrEqual(121)
  })

  test('a long retry_after (rate limit) is not polled', async () => {
    global.fetch = answers({ accountCreated: false, reason: 'rate_limited', retryable: true, retry_after: 3600 })
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo } })
    await vm.checkFunds()
    expect(vm.checkingFunds).toBe(false)
    expect(vm.error_msg).toBe('swk_rate_limited')
    expect(jest.getTimerCount()).toBe(0)
  })

  test('underpaid: stops and points to support', async () => {
    global.fetch = answers({ accountCreated: false, reason: 'payment_insufficient', retryable: false })
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo } })
    await vm.checkFunds()
    expect(vm.error_msg).toBe('swk_underpaid')
    expect(vm.resultReturned).toBe(true)
    expect(vm.accountCreated).toBe(false)
  })

  test('leaving the page stops the checks', async () => {
    global.fetch = answers({ accountCreated: false, reason: 'payment_pending', retryable: true, retry_after: 10 })
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo } })
    await vm.checkFunds()
    SignupPage.options ? SignupPage.options.beforeDestroy.call(vm) : SignupPage.beforeDestroy.call(vm)
    jest.advanceTimersByTime(60000)
    await flush()
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  test('a double click sends one account request', async () => {
    global.fetch = jest.fn(() => new Promise(() => {}))
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo } })
    vm.checkFunds()
    vm.checkFunds()
    await flush()
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  test('nothing is sent while the kill switch is off', async () => {
    global.fetch = jest.fn()
    const vm = makeVm({ signupAvailable: false, quote: { fields: {}, memo: QUOTED.memo } })
    await vm.checkFunds()
    await vm.getQuote()
    expect(global.fetch).not.toHaveBeenCalled()
  })
})

describe('promo code signup', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  test('one click: quote, then create, with the code bound into both', async () => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: true, reason: 'created' })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: ' FREE-1 ' })
    await vm.checkFunds()
    expect(sentBody(global.fetch.mock.calls[0]).promo_code).toBe('FREE-1')
    expect(sentBody(global.fetch.mock.calls[1])).toMatchObject({ promo_code: 'FREE-1', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' })
    expect(vm.accountCreated).toBe(true)
  })

  test('a wrong code: says so and lets the user change it', async () => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: false, reason: 'promo_invalid', retryable: false })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'WRONG' })
    await vm.checkFunds()
    expect(vm.error_msg).toBe('swk_promo_invalid')
    expect(vm.quote).toBe(null)
    expect(vm.resultReturned).toBe(false)
  })
})

describe('the master password', () => {
  test('comes from the secure generator, about 50 characters of a-z 0-9', () => {
    //this jsdom has no window.crypto; every browser the site supports does
    if (!window.crypto) Object.defineProperty(window, 'crypto', { value: require('crypto').webcrypto, configurable: true })
    const spy = jest.spyOn(window.crypto, 'getRandomValues')
    const pw = methods.generatePassword(4)
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
    expect(pw).toMatch(/^[a-z0-9]{40,52}$/)
    expect(methods.generatePassword(4)).not.toBe(pw)
  })
})

describe('page source', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/signup.vue'), 'utf8')
  test('the old master-password route is gone from the page and the proxy', () => {
    expect(src).not.toMatch(/new_pass|confirmPayment/)
    expect(fs.readFileSync(path.join(ROOT, 'api/proxy.js'), 'utf8')).not.toMatch(/path === '\/confirmPayment'|CONFIRM_PAYMENT_API_KEY/)
  })
  test('the details are locked once quoted, so the memo always matches what is shown', () => {
    for (const id of ['account-username', 'account-password', 'account-password-confirm', 'account-email']) {
      // also while the quote is in flight: an edit then would send keys the user does not have
      expect(src).toMatch(new RegExp('id="' + id + '"[^>]*:readonly="(simpleForm \\|\\| )?!!quote \\|\\| quoting"'))
    }
    expect(src).toMatch(/id="invested-crypto"[^>]*:disabled="!!quote \|\| quoting"/)
    expect(src).toMatch(/id="promo-code-chkbx"[^>]*:disabled="!!quote \|\| quoting"/)
    expect(src).toMatch(/id="promo-code-val"[^>]*:readonly="!!quote \|\| quoting"/)
    expect(src).toMatch(/v-on:click="setPasswordVal" :disabled="!!quote \|\| quoting"/)
  })
  test('every locale has every new message', () => {
    const keys = [...new Set(src.match(/swk_[a-z_]+/g))]
    expect(keys.length).toBeGreaterThanOrEqual(11)
    const langDir = path.join(ROOT, 'lang')
    for (const f of fs.readdirSync(langDir).filter((f) => f.endsWith('.js'))) {
      const mod = require(path.join(langDir, f))
      const strings = mod.default || mod
      for (const k of keys) expect([f, k, typeof strings[k]]).toEqual([f, k, 'string'])
      expect([f, strings.swk_send_exactly.includes('_AMOUNT_') && strings.swk_send_exactly.includes('_CUR_')]).toEqual([f, true])
    }
  })
})

describe('review round 1 fixes', () => {
  const realFetch = global.fetch
  afterEach(() => { jest.useRealTimers(); global.fetch = realFetch })

  test('promo box ticked with a blank code: stops before anything is sent', async () => {
    global.fetch = jest.fn()
    for (const code of ['', '   ']) {
      const vm = makeVm({ promo_code_chkbx: true, promo_code_val: code })
      await vm.checkFunds()
      expect(vm.error_msg).toBe('swk_promo_invalid')
      expect(vm.checkingFunds).toBe(false)
    }
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('a quote whose mode does not match the promo box is refused', async () => {
    // promo box on, but the server quoted a paid signup (amount + account)
    global.fetch = answers(QUOTED)
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'X' })
    vm.signupFields = () => ({ new_account: 'newbie', sent_cur: 'HIVE' })
    await expect(vm.getQuote()).resolves.toBe(false)
    expect(vm.quote).toBe(null)
  })

  test('the backup and the screen hold the private halves of exactly the keys sent', async () => {
    global.fetch = answers(QUOTED)
    const vm = makeVm({ privatePostKey: 'stale', privateActiveKey: 'stale', privateOwnerKey: 'stale', privateMemoKey: 'stale' })
    await vm.getQuote()
    const sent = sentBody(global.fetch.mock.calls[0]).keys
    for (const [role, priv] of [['posting', vm.privatePostKey], ['active', vm.privateActiveKey], ['owner', vm.privateOwnerKey], ['memo', vm.privateMemoKey]]) {
      expect(hive.auth.wifToPublic(priv)).toBe(sent[role])
    }
  })

  test('switched off after the user may have paid: never says "don\'t send any payment"', async () => {
    global.fetch = answers({ accountCreated: false, reason: 'signup_disabled', retryable: true, retry_after: 3600 })
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo, amount: '1' } })
    await vm.checkFunds()
    expect(vm.error_msg).toBe('swk_not_seen_yet')
  })

  test('once "I\'ve sent payment" is clicked, the details can no longer be changed from the page', async () => {
    global.fetch = answers({ accountCreated: false, reason: 'payment_insufficient', retryable: false })
    const vm = makeVm({ quote: { fields: {}, memo: QUOTED.memo, amount: '1' } })
    await vm.checkFunds()
    expect(vm.paymentSent).toBe(true)
    const src = fs.readFileSync(path.join(ROOT, 'pages/signup.vue'), 'utf8')
    expect(src).toMatch(/v-if="quote && !paymentSent && !checkingFunds && !accountCreated" @click\.prevent="editDetails"/)
  })

  test('after the account exists, the payment details and the paid button are gone', () => {
    const src = fs.readFileSync(path.join(ROOT, 'pages/signup.vue'), 'utf8')
    expect(src).toContain('<div v-if="quote && quote.amount && !accountCreated && !ageRestricted">')
    expect(src).toMatch(/v-else-if="!promo_code_chkbx && !accountCreated"/)
  })

  test('the backup file carries the memo and the payment details', () => {
    let blob
    const realBlob = global.Blob
    global.Blob = function (parts) { blob = parts.join('') }
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    try {
      const vm = makeVm({ quote: { fields: { email: 'me@example.com', referrer: 'mcfarhat' }, memo: QUOTED.memo, amount: '8.334', currency: 'HBD', account: 'actifit.signup' } })
      vm.generateAndDownloadFile()
    } finally { global.Blob = realBlob }
    expect(blob).toContain('Memo:' + QUOTED.memo)
    expect(blob).toContain('Amount:8.334 HBD')
    expect(blob).toContain('Send to:actifit.signup')
    expect(blob).toContain('Referrer:mcfarhat')
  })
})

describe('review round 2 fixes', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  test('promo daily cap: a promo user (who paid nothing) sees "paused", a paid user "not seen yet"', async () => {
    for (const [promo, msg] of [[true, 'swk_paused'], [false, 'swk_not_seen_yet']]) {
      global.fetch = answers({ accountCreated: false, reason: 'signup_disabled', retryable: true, retry_after: 3600 })
      const vm = makeVm({ promo_code_chkbx: promo, promo_code_val: 'X', quote: { fields: {}, memo: QUOTED.memo } })
      await vm.checkFunds()
      expect([promo, vm.error_msg]).toEqual([promo, msg])
    }
  })

  test('the backup names the quoted account, not whatever the input holds now', () => {
    let blob
    const realBlob = global.Blob
    global.Blob = function (parts) { blob = parts.join('') }
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    try {
      const vm = makeVm({ quote: { fields: { new_account: 'quotedname' }, memo: QUOTED.memo } })
      vm.$refs['account-username'] = field('typedlater')
      vm.generateAndDownloadFile()
    } finally { global.Blob = realBlob }
    expect(blob).toContain('Username:quotedname')
  })

  test('no create/sent button is rendered once the account exists, in either mode', () => {
    const compiler = require('vue-template-compiler')
    const src = fs.readFileSync(path.join(ROOT, 'pages/signup.vue'), 'utf8')
    const tpl = src.slice(src.indexOf('<template>') + 10, src.lastIndexOf('</template>', src.indexOf('<script>')))
    const { render, staticRenderFns } = compiler.compileToFunctions(tpl)
    const Vue = require('vue').default || require('vue')
    for (const promo of [false, true]) {
      const vm = new Vue({
        render, staticRenderFns,
        components: { NavbarBrand: { render: (h) => h('div') }, Footer: { render: (h) => h('div') } },
        data: () => ({
          signupAvailable: true, accountCreated: true, resultReturned: true, processStarted: true, checkingFunds: false,
          quoting: false, paymentSent: true, promo_code_chkbx: promo, promo_code_val: 'X', transferType: 'HIVE',
          quote: { fields: {}, memo: QUOTED.memo, amount: promo ? '' : '8.334', currency: 'HIVE', account: 'actifit.signup', afit_reward: 0 },
          username_invalid: '', username_exists: '', recaptchaUnavailable: false, captcha_invalid: '', error_proceeding: false, error_msg: '',
          email: '', privatePostKey: 'k', currentStep: 3, ageRestricted: false,
        }),
        methods: Object.fromEntries(Object.keys(methods).map((m) => [m, () => {}]).concat([['$t', (k) => k]])),
      }).$mount()
      const html = vm.$el.outerHTML
      expect([promo, html.includes('Steem_sent'), html.includes('>create_account') || /\s+create_account\s+<\/button>/.test(html), html.includes('actifit-memo')])
        .toEqual([promo, false, false, false])
      expect(html).toContain('account_created_success')
    }
  })
})

describe('review round 3 fix', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })
  test('a promo signup that fails for good (name taken meanwhile) unlocks the form', async () => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: false, reason: 'username_taken', retryable: false })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'FREE-1' })
    await vm.checkFunds()
    expect(vm.error_msg).toBe('choose_proper_username')
    expect(vm.quote).toBe(null)
    expect(vm.paymentSent).toBe(false)
  })
})

describe('Phase 1: free signups from an ad', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  test('a promo submit carries a fresh reCAPTCHA token for the server to check', async () => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: true, reason: 'created', event_id: 'evt-1' })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'hs_meta_jan', $recaptcha: jest.fn().mockResolvedValue('tok-1') })
    await vm.checkFunds()
    const body = sentBody(global.fetch.mock.calls[1])
    expect(body).toMatchObject({ promo_code: 'hs_meta_jan', captcha_token: 'tok-1' })
    // no cookie consent: the server is not told to send its Meta event
    expect(body.meta_consent).toBeUndefined()
    expect(vm.accountCreated).toBe(true)
  })

  test('with cookie consent the server may send its Meta event, matched by the browser ids', async () => {
    localStorage.setItem('vue-cookie-accept-decline-myPanel1', 'accept')
    document.cookie = '_fbp=fb.1.1700000000000.42; path=/'
    try {
      global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: true, reason: 'created' })
      const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'hs_meta_jan', $recaptcha: jest.fn().mockResolvedValue('tok') })
      await vm.checkFunds()
      expect(sentBody(global.fetch.mock.calls[1])).toMatchObject({ meta_consent: '1', fbp: 'fb.1.1700000000000.42' })
    } finally {
      localStorage.clear()
      document.cookie = '_fbp=; Max-Age=0; path=/'
    }
  })

  test('a free signup retries for a minute at most, then says so and unlocks the form', async () => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: false, reason: 'captcha_unavailable', retryable: true, retry_after: 10 })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'hs_meta_jan' })
    const before = Date.now()
    await vm.checkFunds()
    // the minute starts after the quote, however long that took: bound it by the clock on
    // both sides, never by a fixed allowance for how slow the machine is
    expect(vm.paymentWaitUntil).toBeGreaterThanOrEqual(before + 60 * 1000)
    expect(vm.paymentWaitUntil).toBeLessThanOrEqual(Date.now() + 60 * 1000)
    clearTimeout(vm.pollTimer)
    vm.paymentWaitUntil = Date.now() // the minute is over
    await vm.submitSignup()
    expect(vm.error_msg).toBe('swk_try_again')
    expect(vm.quote).toBe(null)
  })

  test('no reCAPTCHA available: an empty token (the server refuses), shown as a captcha problem', async () => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: false, reason: 'captcha_failed', retryable: false })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'hs_meta_jan' })
    await vm.checkFunds()
    expect(sentBody(global.fetch.mock.calls[1]).captcha_token).toBe('')
    expect(vm.error_msg).toBe('swk_captcha_failed')
  })

  test.each([
    ['captcha_required', 'swk_captcha_failed'],
    ['captcha_failed', 'swk_captcha_failed'],
    ['promo_ip_limit', 'swk_promo_ip_limit'],
    ['promo_daily_limit', 'swk_promo_daily_limit']
  ])('the server refusing a free signup with %s says why', async (reason, key) => {
    global.fetch = answers({ enabled: true, reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: false, reason, retryable: reason.startsWith('promo_'), retry_after: 3600 })
    const vm = makeVm({ promo_code_chkbx: true, promo_code_val: 'hs_meta_jan', paymentWaitUntil: 0 })
    await vm.checkFunds()
    expect(vm.error_msg).toBe(key)
    expect(vm.pollTimer).toBe(null) // an hour or a day away: no silent retrying
    expect(vm.quote).toBe(null) // the form unlocks (e.g. to pay instead)
  })

  test('a paid signup sends no captcha token and no Meta consent', async () => {
    global.fetch = answers(QUOTED, { accountCreated: true, reason: 'created' })
    localStorage.setItem('vue-cookie-accept-decline-myPanel1', 'accept')
    try {
      const vm = makeVm({ $recaptcha: jest.fn().mockResolvedValue('tok') })
      await vm.getQuote()
      await vm.checkFunds()
      const body = sentBody(global.fetch.mock.calls[1])
      expect(body.captcha_token).toBeUndefined()
      expect(body.meta_consent).toBeUndefined() // a paid signup is no ad campaign
    } finally {
      localStorage.clear()
    }
  })

  test('back to the challenge: logs in with the new posting key (only a signature leaves) and asks to join', async () => {
    const router = { push: jest.fn() }
    const vm = makeVm({
      returnPath: '/arena/hold-strong',
      privatePostKey: KEYS.posting,
      quote: { fields: { new_account: 'newbie' } },
      login_in_progress: false,
      $router: router,
      startPostingSession: jest.fn(),
      failLogin: jest.fn(),
      signedChallengeLogin: jest.fn(async (user, method, sign) => {
        expect(user).toBe('newbie')
        expect(method).toBe('posting')
        expect(sign('msg')).toMatch(/^[0-9a-f]{130}$/)
        return { success: true, token: 't', userdata: { name: 'newbie' } }
      })
    })
    await vm.continueToChallenge()
    expect(vm.startPostingSession).toHaveBeenCalledWith({ success: true, token: 't', userdata: { name: 'newbie' } }, KEYS.posting)
    expect(router.push).toHaveBeenCalledWith('/arena/hold-strong?join=1')
  })

  test('a brand new account not on every node yet: one more try, then "still being set up"', async () => {
    const router = { push: jest.fn() }
    const vm = makeVm({
      returnPath: '/arena/hold-strong', privatePostKey: KEYS.posting, quote: { fields: { new_account: 'newbie' } },
      login_in_progress: false, $router: router, startPostingSession: jest.fn(),
      waitBeforeRetry: jest.fn(async () => {}),
      signedChallengeLogin: jest.fn(async () => null)
    })
    vm.failLogin = (msg) => { vm.error_proceeding = true; vm.login_in_progress = false; vm.error_msg = msg }
    const pending = vm.continueToChallenge()
    await Promise.resolve()
    await pending
    expect(vm.signedChallengeLogin).toHaveBeenCalledTimes(2)
    expect(vm.waitBeforeRetry).toHaveBeenCalledTimes(1)
    expect(router.push).not.toHaveBeenCalled()
    expect(vm.startPostingSession).not.toHaveBeenCalled()
    expect(vm.error_msg).toBe('signup_account_settling')
    expect(vm.login_in_progress).toBe(false)
  })

  test('the first failure stays quiet and the button stays busy during the retry', async () => {
    let busyDuringWait, msgDuringWait
    const vm = makeVm({
      returnPath: '/arena/hold-strong', privatePostKey: KEYS.posting, quote: { fields: { new_account: 'newbie' } },
      login_in_progress: false, $router: { push: jest.fn() }, startPostingSession: jest.fn(),
      waitBeforeRetry: jest.fn(async () => { busyDuringWait = vm.login_in_progress; msgDuringWait = vm.error_msg }),
      signedChallengeLogin: jest.fn(async () => { vm.failLogin('login_error'); return null })
    })
    vm.failLogin = (msg) => { vm.error_proceeding = true; vm.login_in_progress = false; vm.error_msg = msg }
    await vm.continueToChallenge()
    expect(busyDuringWait).toBe(true)
    expect(msgDuringWait).toBe('')
    expect(vm.error_msg).toBe('signup_account_settling')
  })

  test('a connection problem keeps its own message; leaving the page stops it', async () => {
    const vm = makeVm({
      returnPath: '/arena/hold-strong', privatePostKey: KEYS.posting, quote: { fields: { new_account: 'newbie' } },
      login_in_progress: false, $router: { push: jest.fn() }, startPostingSession: jest.fn(),
      waitBeforeRetry: jest.fn(async () => {}),
      signedChallengeLogin: jest.fn(async () => { vm.failLogin('login_connection_problem'); return null })
    })
    vm.failLogin = (msg) => { vm.error_proceeding = true; vm.login_in_progress = false; vm.error_msg = msg }
    await vm.continueToChallenge()
    expect(vm.error_msg).toBe('login_connection_problem')

    const gone = makeVm({
      returnPath: '/arena/hold-strong', privatePostKey: KEYS.posting, quote: { fields: { new_account: 'newbie' } },
      login_in_progress: false, $router: { push: jest.fn() }, startPostingSession: jest.fn(), failLogin: jest.fn(),
      waitBeforeRetry: jest.fn(async () => { gone._isDestroyed = true }),
      signedChallengeLogin: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ success: true, token: 't', userdata: { name: 'newbie' } })
    })
    await gone.continueToChallenge()
    expect(gone.signedChallengeLogin).toHaveBeenCalledTimes(1)
    expect(gone.startPostingSession).not.toHaveBeenCalled()
    expect(gone.$router.push).not.toHaveBeenCalled()
  })

  test('the retry succeeds: logged in and back to the challenge', async () => {
    const router = { push: jest.fn() }
    const ok = { success: true, token: 't', userdata: { name: 'newbie' } }
    const vm = makeVm({
      returnPath: '/arena/hold-strong', privatePostKey: KEYS.posting, quote: { fields: { new_account: 'newbie' } },
      login_in_progress: false, $router: router, startPostingSession: jest.fn(), failLogin: jest.fn(),
      waitBeforeRetry: jest.fn(async () => {}),
      signedChallengeLogin: jest.fn().mockResolvedValueOnce({ success: false }).mockResolvedValueOnce(ok)
    })
    await vm.continueToChallenge()
    expect(vm.startPostingSession).toHaveBeenCalledWith(ok, KEYS.posting)
    expect(router.push).toHaveBeenCalledWith('/arena/hold-strong?join=1')
  })
})

describe('a free link (?promo=): the page only promises what the server confirms', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })
  const page = SignupPage.options || SignupPage
  const linkVm = (over) => makeVm({ linkOffer: 'checking', checkingLink: true, promo_code_chkbx: true, promo_code_val: 'hs_ad', ...over })
  // already quoted: these tests are about the answer to the submit
  const freeQuote = () => ({ fields: { new_account: 'newbie', promo_code: 'hs_ad' }, memo: 'm' })
  const offer = (body) => { global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) })) }

  test('the code is in place from the first render, so no payment choice shows for it', () => {
    const data = (query) => page.data.call({ $route: { query } })
    expect(data({ promo: 'hs_ad' })).toMatchObject({ promo_code_chkbx: true, promo_code_val: 'hs_ad', linkOffer: 'checking' })
    expect(data({ promo: '<x>' })).toMatchObject({ promo_code_chkbx: false, promo_code_val: '', linkOffer: '' })
    expect(data({})).toMatchObject({ promo_code_chkbx: false, linkOffer: '' })
    const showFee = (linkOffer) => page.computed.showFee.call({ freeSignup: linkOffer === 'open', checkingLink: linkOffer === 'checking' })
    expect(['', 'unknown', 'paused', 'open', 'checking'].map(showFee)).toEqual([true, true, true, false, false])
  })

  test('open: free, with the code kept', async () => {
    offer({ open: true, reason: 'open', code: 'hs_ad' })
    const vm = linkVm()
    await vm.checkLinkPromo()
    expect(global.fetch.mock.calls[0][0]).toMatch(/app\/signupOffer\?code=hs_ad$/)
    expect(vm).toMatchObject({ linkOffer: 'open', promo_code_chkbx: true, promo_code_val: 'hs_ad' })
  })

  test('closed: says why and goes back to the paid form', async () => {
    for (const [reason, key] of [['paused', 'swk_promo_paused'], ['closed', 'swk_promo_closed'], ['daily_limit', 'swk_promo_daily_limit'], ['network_limit', 'swk_promo_network']]) {
      offer({ open: false, reason })
      const vm = linkVm()
      await vm.checkLinkPromo()
      expect(vm).toMatchObject({ linkOffer: reason, promo_code_chkbx: false, promo_code_val: '' })
      expect(page.computed.linkClosedText.call(vm)).toBe(key)
    }
  })

  test('a code the server does not describe stays filled in, without a free promise', async () => {
    offer({ open: false, reason: 'unknown' })
    const vm = linkVm()
    await vm.checkLinkPromo()
    expect(vm).toMatchObject({ linkOffer: 'unknown', promo_code_chkbx: true, promo_code_val: 'hs_ad' })
    expect(page.computed.linkClosedText.call(vm)).toBe('')
  })

  test('refused at the last step: the free text goes, nothing asks for support, the form unlocks', async () => {
    for (const reason of ['promo_paused', 'promo_daily_limit', 'promo_ip_limit', 'promo_ip_total']) {
      global.fetch = answers({ accountCreated: false, reason, retryable: false })
      const vm = linkVm({ linkOffer: 'open', quote: freeQuote() })
      await vm.checkFunds()
      expect(vm).toMatchObject({ linkOffer: reason, promo_code_chkbx: false, quote: null, paymentSent: false, resultReturned: false, error_msg: 'swk_' + reason })
    }
  })

  test('a link used up since the page opened is closed; one never confirmed keeps its code', async () => {
    const submit = async (linkOffer) => {
      global.fetch = answers({ accountCreated: false, reason: 'promo_invalid', retryable: false })
      const vm = linkVm({ linkOffer, quote: freeQuote() })
      await vm.checkFunds()
      return vm
    }
    expect(await submit('open')).toMatchObject({ linkOffer: 'closed', promo_code_chkbx: false, promo_code_val: '', quote: null, error_msg: 'swk_promo_invalid' })
    expect(await submit('unknown')).toMatchObject({ linkOffer: 'unknown', promo_code_chkbx: true, promo_code_val: 'hs_ad', quote: null })
  })

  test('a captcha refused twice on a free link brings the choice to pay back', async () => {
    for (const reason of ['captcha_required', 'captcha_failed']) {
      global.fetch = answers({ accountCreated: false, reason, retryable: false })
      const vm = linkVm({ linkOffer: 'open', quote: freeQuote(), captchaRefusals: 0 })
      await vm.checkFunds()
      const after = { promo_code_chkbx: true, promo_code_val: 'hs_ad', quote: null, error_msg: 'swk_captcha_failed' }
      expect(vm).toMatchObject({ linkOffer: 'open', ...after })
      vm.quote = freeQuote()
      await vm.checkFunds()
      expect(vm).toMatchObject({ linkOffer: 'unknown', ...after })
    }
  })

  test('a free signup stays free when the box is unticked while it is being sent', async () => {
    const vm = linkVm({ linkOffer: 'paused', promo_code_chkbx: false, promo_code_val: '', quote: { fields: { new_account: 'newbie', promo_code: 'hs_ad' }, memo: 'm' }, paymentSent: true })
    global.fetch = answers({ accountCreated: false, reason: 'signup_disabled', retryable: false })
    await vm.submitSignup()
    expect(vm).toMatchObject({ error_msg: 'swk_paused', quote: null, paymentSent: false, resultReturned: false })
  })

  test('an answer that comes late changes nothing', async () => {
    for (const over of [{ _isDestroyed: true }, { checkingLink: false, linkOffer: 'promo_paused' }]) {
      let answer
      global.fetch = jest.fn(() => new Promise((resolve) => { answer = resolve }))
      const vm = linkVm()
      const done = vm.checkLinkPromo()
      Object.assign(vm, over)
      const before = vm.linkOffer
      answer({ ok: true, json: () => Promise.resolve({ open: true, code: 'hs_ad' }) })
      await done
      expect(vm.linkOffer).toBe(before)
    }
  })

  // the real template, data and computed values, with only the methods stubbed
  const mountPage = (query, checkLinkPromo = jest.fn()) => {
    const compiler = require('vue-template-compiler')
    const src = fs.readFileSync(path.join(ROOT, 'pages/signup.vue'), 'utf8')
    const tpl = src.slice(src.indexOf('<template>') + 10, src.lastIndexOf('</template>', src.indexOf('<script>')))
    const Vue = require('vue').default || require('vue')
    const stub = { render: (h) => h('div') }
    const mixins = [{ beforeCreate() { this.$t = (k) => k; this.$route = { query }; this.$recaptchaLoaded = () => Promise.resolve(); this.$store = { dispatch: () => {}, state: {} } } }]
    const vm = new Vue({
      ...compiler.compileToFunctions(tpl), mixins, components: { NavbarBrand: stub, Footer: stub },
      data: page.data, computed: page.computed, mounted: page.mounted,
      methods: { ...Object.fromEntries(Object.keys(methods).map((m) => [m, () => {}])), closeLink: methods.closeLink, checkLinkPromo },
    }).$mount()
    vm.create = () => Array.from(vm.$el.querySelectorAll('button')).find((b) => b.textContent.trim() === 'create_account')
    return vm
  }

  test('opening the page asks the server about a link, and only about a link', () => {
    const ask = jest.fn()
    mountPage({}, ask)
    expect(ask).not.toHaveBeenCalled()
    mountPage({ promo: 'hs_ad' }, ask)
    expect(ask).toHaveBeenCalledTimes(1)
  })

  test('what the page shows: checking, open, closed, unknown', async () => {
    const vm = mountPage({ promo: 'hs_ad' })
    const el = (s) => vm.$el.querySelector(s)
    const headline = () => el('.signup-headline').textContent
    // while checking: no promise, no fee, and nothing to press yet
    expect(headline()).toBe('create_account')
    expect(vm.create().disabled).toBe(true)
    expect(el('#promo-code-chkbx')).toBe(null)

    vm.linkOffer = 'open'
    await vm.$nextTick()
    expect(headline()).toBe('signup.free_headline')
    expect(vm.create().disabled).toBe(false)
    expect(el('#promo-code-chkbx')).toBe(null)
    expect(el('#promo-code-val').value).toBe('hs_ad')
    expect(el('#promo-code-val').parentNode.style.display).toBe('none')
    expect(el('#invested-crypto')).toBe(null)

    vm.linkOffer = 'unknown'
    await vm.$nextTick()
    expect(headline()).toBe('signup.headline')
    expect(el('#promo-code-chkbx').checked).toBe(true)
    expect(el('#promo-code-val').parentNode.style.display).toBe('')
    expect(vm.$el.textContent).not.toContain('signup.free_closed_cost')

    vm.closeLink('network_limit')
    await vm.$nextTick()
    expect(vm.$el.textContent).toContain('swk_promo_network signup.free_closed_cost')
    expect(el('#promo-code-val')).toBe(null)
    expect(el('#invested-crypto')).not.toBe(null)
  })

  test('a code typed by hand keeps its box when it is refused', async () => {
    global.fetch = answers({ reason: 'quoted', memo: 'signup:aaaaaaaaaaaaaaaaaaaaaaaa' }, { accountCreated: false, reason: 'promo_paused', retryable: false })
    const vm = makeVm({ linkOffer: '', promo_code_chkbx: true, promo_code_val: 'typed' })
    await vm.checkFunds()
    expect(vm).toMatchObject({ promo_code_chkbx: true, promo_code_val: 'typed', quote: null, linkOffer: '', error_msg: 'swk_promo_paused' })
  })
})
