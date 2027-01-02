/**
 * The short signup form of a campaign link (?promo= that works right now): name, password made
 * here, optional email; the key with one save button only after the account exists.
 */
import { webcrypto } from 'crypto'
import { shallowMount } from '@vue/test-utils'
import hive from '@hiveio/hive-js'
import SignupPage from '@/pages/signup.vue'
import { countStep } from '@/utils/signupSteps'
import { saveText, copyText } from '@/utils/saveText'

jest.mock('@/utils/signupSteps', () => ({ ...jest.requireActual('@/utils/signupSteps'), countStep: jest.fn() }))
jest.mock('@/utils/saveText', () => ({ saveText: jest.fn(), downloadText: jest.fn(), copyText: jest.fn() }))

// real key derivation, several times per test
jest.setTimeout(20000)

const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(resolve => setTimeout(resolve)) }
const has = (w, sel) => w.find(sel).exists()
const steps = () => countStep.mock.calls.filter(([code]) => code).map(c => c.join(' '))

describe('campaign signup form', () => {
  const real = { fetch: global.fetch, confirm: window.confirm }
  let answers, wrapper, names
  // jsdom has no secure generator
  beforeAll(() => Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true }))
  afterAll(() => { delete window.crypto })
  const mountPage = async (query = { promo: 'hs_ads', redirect: '/arena/hold-strong' }) => {
    wrapper = shallowMount(SignupPage, {
      mocks: {
        $t: k => k,
        $route: { query },
        $router: { push: jest.fn() },
        $store: { dispatch: jest.fn().mockResolvedValue(), state: {}, commit: jest.fn() },
        $recaptchaLoaded: () => Promise.resolve(),
        $recaptcha: () => Promise.resolve('tok')
      },
      stubs: { 'nuxt-link': true }
    })
    await flush()
    return wrapper
  }
  const fill = async (name = 'newbie') => {
    wrapper.vm.$refs['account-username'].value = name
    await wrapper.vm.checkUserNameAv(name)
  }
  beforeEach(() => {
    jest.clearAllMocks()
    saveText.mockResolvedValue('file')
    names = jest.spyOn(hive.api, 'getAccountsAsync').mockResolvedValue([])
    answers = {
      signupOffer: { open: true, reason: 'open', code: 'hs_ads' },
      verifyLoginCaptcha: { success: true },
      signupQuote: { reason: 'quoted', memo: 'signup:abc' },
      signupWithKeys: { accountCreated: true, reason: 'created' }
    }
    global.fetch = jest.fn((url) => {
      const key = Object.keys(answers).find(k => url.includes(k))
      return Promise.resolve({ ok: true, json: () => Promise.resolve(answers[key]) })
    })
  })
  afterEach(() => {
    wrapper.destroy()
    names.mockRestore()
    global.fetch = real.fetch
    window.confirm = real.confirm
  })

  test('asks only for a name and an optional email, next to a password made here', async () => {
    await mountPage()
    for (const sel of ['#account-username', '#account-password', '#account-email']) expect(has(wrapper, sel)).toBe(true)
    for (const sel of ['#account-password-confirm', '#posting-key', '#promo-code-chkbx', '#invested-crypto', '#save-key']) expect(has(wrapper, sel)).toBe(false)
    expect(wrapper.find('#account-password').element.readOnly).toBe(true)
    expect(wrapper.find('#account-password').element.value.length).toBeGreaterThan(40)
    expect(wrapper.findAll('.signup-step').length).toBe(2)
  })

  test('one click makes the account; then the key, and the way on only once the visitor has it', async () => {
    await mountPage()
    await fill()
    const password = wrapper.find('#account-password').element.value
    await wrapper.vm.checkFunds()
    await flush()
    const key = hive.auth.getPrivateKeys('newbie', password, ['posting']).posting
    expect(wrapper.find('#new-account-key').text()).toBe(key)
    expect(has(wrapper, '#signup-continue')).toBe(false)
    await wrapper.find('#save-key').trigger('click')
    await flush()
    const [text, file] = saveText.mock.calls[0]
    expect(file).toBe('actifitkeys.txt')
    for (const part of ['Username:newbie', key, 'Master Password:' + password]) expect(text).toContain(part)
    expect(text).not.toContain('Signup payment')
    // a download can vanish without a word, so it alone is not taken as saved
    expect(has(wrapper, '#signup-continue')).toBe(false)
    expect(steps()).not.toContain('hs_ads saved')
    expect(wrapper.find('#keys-text').element.value).toContain('Master Password:' + password)
    await wrapper.find('#have-key').trigger('click')
    expect(has(wrapper, '#signup-continue')).toBe(true)
    expect(has(wrapper, '#keys-text')).toBe(false)
    expect(steps()).toEqual(['hs_ads form', 'hs_ads name', 'hs_ads submit', 'hs_ads created', 'hs_ads saved'])
    // nothing secret was sent anywhere
    const sent = global.fetch.mock.calls.map(c => c[0] + ((c[1] && c[1].body) || '')).join()
    for (const secret of [key, password]) expect(sent).not.toContain(secret)
  })

  test('a browser that can neither save nor copy shows the whole text', async () => {
    saveText.mockResolvedValue('manual')
    await mountPage()
    await fill()
    await wrapper.vm.checkFunds()
    await wrapper.vm.saveKeys()
    await flush()
    expect(wrapper.find('#keys-text').element.value).toContain('Master Password:')
  })

  test('leaving with an unsaved key asks first, in the app and in the browser', async () => {
    await mountPage()
    await fill()
    const leave = () => {
      const next = jest.fn()
      const guards = SignupPage.options ? SignupPage.options.beforeRouteLeave : SignupPage.beforeRouteLeave
      ;[].concat(guards)[0].call(wrapper.vm, {}, {}, next)
      return next.mock.calls[0][0]
    }
    const unload = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
    window.confirm = jest.fn(() => false)
    expect([leave(), unload()]).toEqual([undefined, false])
    await wrapper.vm.checkFunds()
    await flush()
    expect([leave(), unload()]).toEqual([false, true])
    await wrapper.vm.saveKeys()
    expect([leave(), unload()]).toEqual([false, true])
    await wrapper.vm.markKeysSafe()
    await flush()
    expect([leave(), unload()]).toEqual([undefined, false])
    expect(window.confirm).toHaveBeenCalledTimes(2)
  })

  test('the next button is brought into view', async () => {
    await mountPage()
    document.body.appendChild(wrapper.element)
    const shown = []
    Element.prototype.scrollIntoView = function () { shown.push(this.id) }
    try {
      await fill()
      await wrapper.vm.checkFunds()
      await wrapper.vm.saveKeys()
      await flush()
      wrapper.vm.markKeysSafe()
      await flush()
      expect(shown).toEqual(['have-key', 'signup-continue'])
    } finally {
      delete Element.prototype.scrollIntoView
    }
  })

  test('no file arrived: copying instead is enough', async () => {
    copyText.mockResolvedValue(true)
    await mountPage()
    await fill()
    await wrapper.vm.checkFunds()
    await wrapper.vm.saveKeys()
    await flush()
    await wrapper.find('#copy-key').trigger('click')
    await flush()
    expect(copyText.mock.calls[0][0]).toContain('Master Password:')
    expect(has(wrapper, '#signup-continue')).toBe(true)
    expect(has(wrapper, '#have-key')).toBe(false)
  })

  test('leaving while the account is being made asks first', async () => {
    let answer
    const reply = global.fetch
    global.fetch = jest.fn((url) => url.includes('signupWithKeys')
      ? new Promise(resolve => { answer = () => resolve({ json: () => Promise.resolve({ accountCreated: false, reason: 'promo_daily_limit', retryable: true, retry_after: 3600 }) }) })
      : reply(url))
    await mountPage()
    await fill()
    const going = wrapper.vm.checkFunds()
    await flush()
    expect(wrapper.vm.keysAtRisk).toBe(true)
    expect(wrapper.text()).toContain('send_process_promo_verf')
    answer()
    await going
    // a clear refusal: no account, nothing to lose
    expect(wrapper.vm.keysAtRisk).toBe(false)
  })

  test('a name check that answers late says nothing about the account being made', async () => {
    await mountPage()
    await fill()
    names.mockResolvedValue([{ name: 'newbie' }])
    await wrapper.vm.checkUserNameAv('oldname')
    expect(wrapper.vm.username_exists).toBe('')
    wrapper.vm.quote = { fields: { new_account: 'newbie', promo_code: 'hs_ads' }, memo: 'm' }
    await wrapper.vm.checkUserNameAv('newbie')
    expect(wrapper.vm.username_exists).toBe('')
    wrapper.vm.quote = null
    await wrapper.vm.checkUserNameAv('newbie')
    expect(wrapper.vm.username_exists).toBe('signup.name_taken')
  })

  test('the answer got lost: the keys can be saved, and the next click asks about the same account', async () => {
    answers.signupWithKeys = { reason: 'server_error', retryable: true, retry_after: 60 }
    await mountPage()
    await fill()
    await wrapper.vm.checkFunds()
    await flush()
    const sent = () => global.fetch.mock.calls.filter(c => c[0].includes('signupWithKeys')).map(c => c[1].body)
    const key = wrapper.find('#new-account-key').text()
    expect(wrapper.vm.error_msg).toBe('signup.create_unclear')
    expect(wrapper.vm.keysAtRisk).toBe(true)
    expect(wrapper.find('#account-username').element.readOnly).toBe(true)
    await wrapper.vm.saveKeys()
    wrapper.vm.markKeysSafe()
    await flush()
    expect(has(wrapper, '#signup-continue')).toBe(false) // no account known yet
    answers.signupWithKeys = { accountCreated: true, reason: 'already_created' }
    await wrapper.vm.checkFunds()
    await flush()
    expect(sent()[1]).toBe(sent()[0])
    expect(global.fetch.mock.calls.filter(c => c[0].includes('signupQuote')).length).toBe(1)
    expect(wrapper.find('#new-account-key').text()).toBe(key)
    expect(has(wrapper, '#signup-continue')).toBe(true)
  })

  // the account was made, the reply got lost, and a check that runs before the lookup refuses the retry
  test.each(['promo_invalid', 'captcha_failed', 'promo_paused', 'username_taken'])('the answer got lost, then a refusal (%s): the keys stay until the visitor has them', async (reason) => {
    answers.signupWithKeys = { reason: 'server_error', retryable: true, retry_after: 5 }
    await mountPage()
    await fill()
    await wrapper.vm.checkFunds()
    await flush()
    // the page is still asking by itself
    expect(wrapper.vm.createUnclear).toBe(false)
    clearTimeout(wrapper.vm.pollTimer)
    answers.signupWithKeys = { accountCreated: false, reason }
    for (let i = 0; i < 2; i++) {
      await wrapper.vm.submitSignup()
      await flush()
      expect(wrapper.vm.quote).not.toBe(null)
      expect(wrapper.vm.keysAtRisk).toBe(true)
      expect(wrapper.vm.error_msg).toBe('signup.create_unclear')
      expect(has(wrapper, '#save-key')).toBe(true)
      expect(wrapper.vm.checkingFunds).toBe(false)
    }
    wrapper.vm.markKeysSafe()
    await wrapper.vm.submitSignup()
    await flush()
    expect([wrapper.vm.quote, wrapper.vm.keysSafe, wrapper.vm.maybeCreated]).toEqual([null, false, false])
    expect(wrapper.vm.error_msg).not.toBe('signup.create_unclear')
  })

  test('a clear refusal after saving: other details get other keys, so nothing counts as saved', async () => {
    answers.signupWithKeys = { reason: 'server_error', retryable: true, retry_after: 60 }
    await mountPage()
    await fill()
    await wrapper.vm.checkFunds()
    wrapper.vm.markKeysSafe()
    answers.signupWithKeys = { accountCreated: false, reason: 'username_taken' }
    await wrapper.vm.checkFunds()
    await flush()
    expect(wrapper.vm.quote).toBe(null)
    expect([wrapper.vm.keysSaved, wrapper.vm.keysSafe, wrapper.vm.createUnclear]).toEqual(['', false, false])
    expect(has(wrapper, '#keys-block')).toBe(false)
  })

  test('one captcha refusal keeps the short form, a second one opens the paid way', async () => {
    answers.signupWithKeys = { accountCreated: false, reason: 'captcha_failed' }
    await mountPage()
    await fill()
    await wrapper.vm.checkFunds()
    expect(wrapper.vm.simpleForm).toBe(true)
    expect(wrapper.vm.error_msg).toBe('swk_captcha_failed')
    await wrapper.vm.checkFunds()
    await flush()
    expect(wrapper.vm.simpleForm).toBe(false)
    expect(has(wrapper, '#account-password-confirm')).toBe(true)
    // what was typed is still there
    expect(wrapper.find('#account-username').element.value).toBe('newbie')
    expect(steps()).toContain('hs_ads stop_captcha')
  })

  test('a closed link counts as stopped and opens the normal form, whose steps are not the campaign\'s', async () => {
    answers.signupOffer = { open: false, reason: 'daily_limit' }
    await mountPage()
    await fill()
    expect(has(wrapper, '#account-password-confirm')).toBe(true)
    expect(wrapper.findAll('.signup-step').length).toBe(3)
    expect(steps()).toEqual(['hs_ads stop_limit'])
  })

  test('without a link the normal form is unchanged and counts nothing', async () => {
    await mountPage({})
    await fill()
    for (const sel of ['#account-password-confirm', '#posting-key', '#promo-code-chkbx', '#invested-crypto']) expect(has(wrapper, sel)).toBe(true)
    expect(wrapper.find('#account-password').element.readOnly).toBe(false)
    expect(steps()).toEqual([])
  })
})
