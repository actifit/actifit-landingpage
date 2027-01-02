/**
 * The short signup form of a campaign link (?promo= that works right now): name, password made
 * here, optional email; the key with one save button only after the account exists.
 */
import { webcrypto } from 'crypto'
import { shallowMount } from '@vue/test-utils'
import hive from '@hiveio/hive-js'
import SignupPage from '@/pages/signup.vue'
import { countStep } from '@/utils/signupSteps'
import { saveText } from '@/utils/saveText'

jest.mock('@/utils/signupSteps', () => ({ ...jest.requireActual('@/utils/signupSteps'), countStep: jest.fn() }))
jest.mock('@/utils/saveText', () => ({ saveText: jest.fn(), downloadText: jest.fn() }))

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

  test('one click makes the account; then the key, and the way on only once it is saved', async () => {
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
    expect([leave(), unload()]).toEqual([undefined, false])
    expect(window.confirm).toHaveBeenCalledTimes(1)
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
