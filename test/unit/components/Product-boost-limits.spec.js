import { shallowMount, createLocalVue } from '@vue/test-utils'
import Vuex from 'vuex'
import Product from '~/components/Product.vue'

const localVue = createLocalVue()
localVue.use(Vuex)

const CAPS = { 'AFIT:percent_reward': 150 }
const gadget = extra => ({
  _id: 'candle', name: 'Countdown Candle', type: 'ingame', level: 1, active: true,
  price: [{ currency: 'AFIT', price: 10, actifit_percent_cut: 100 }],
  benefits: { time_span: 5, time_unit: 'activity reports', boosts: [{ boost_type: 'percent_reward', boost_unit: 'AFIT', boost_amount: 20, boost_beneficiary: 'self' }] },
  ...extra
})
const make = async (props, item) => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }))
  const w = shallowMount(Product, {
    localVue,
    store: new Vuex.Store({
      getters: { userTokens: () => 0, cartEntries: () => [] },
      actions: { fetchProducts () {}, fetchUserTokens () {}, fetchUserBoughtRealProducts () {} },
      modules: { steemconnect: { namespaced: true, getters: { user: () => ({ account: { name: 'alice' } }), stdLogin: () => false } } }
    }),
    propsData: { product: gadget(), pros: [], userrank: 0, gadgetStats: [], afitPrice: 0, realProducts: [], isSaved: false, ...props },
    mocks: { $t: (k, p) => 'T:' + k + (p ? JSON.stringify(p) : ''), $signsInBrowser: () => true },
    stubs: { 'client-only': { template: '<div><slot /></div>' }, notifications: true }
  })
  await new Promise(resolve => setTimeout(resolve, 0))
  if (item) await w.setData({ boughtItems: [{ _id: 'row1', status: 'active', consumed: 1, span: 5, ...item }] })
  return w
}

const full = { _id: 'full', benefits: { boosts: [{ boost_type: 'percent_reward', boost_unit: 'AFIT', boost_amount: 140, boost_beneficiary: 'self' }] } }
const limits = (own, extra) => ({ boostCaps: CAPS, products: [gadget(), full], activeGadgets: { own, benefic: [] }, ...extra })
const FULL = { _id: 'row0', gadget: 'full' }
const CANDLE = { _id: 'row1', gadget: 'candle' }
const note = w => (w.find('.boost-wait-note').exists() ? w.find('.boost-wait-note').text() : '')

describe('Product: per-report boost limit', () => {
  it('shows the limit, and nothing at all while it is unknown', async () => {
    const w = await make(limits([]))
    expect(w.text()).toContain('T:boost_limit{"limit":"+150% AFIT"}')
    expect(note(w)).toBe('')
    for (const props of [{}, limits([FULL], { boostCaps: {} })]) {
      expect((await make(props, {})).text()).not.toMatch(/boost_(limit|state|would|wait)/)
    }
  })

  it('warns before buying or activating a gadget that would wait', async () => {
    const text = 'T:boost_would_wait{"limit":"+150% AFIT"} T:boost_wait_free'
    expect(note(await make(limits([FULL])))).toBe(text)
    expect(note(await make(limits([FULL]), { status: 'bought' }))).toBe(text)
    // an older copy comes before the active one and boosts
    expect(note(await make(limits([FULL]), { _id: 'row', status: 'bought' }))).toBe('')
    expect(note(await make(limits([FULL], { product: gadget({ reward_only: true }) })))).toBe('')
  })

  it('says whether an active copy boosts or waits', async () => {
    const waiting = await make(limits([FULL, CANDLE]), {})
    expect(waiting.find('.boost-state.is-waiting').text()).toBe('T:boost_state_waiting')
    expect(note(waiting)).toBe('T:boost_waiting_note T:boost_wait_free')
    const boosting = await make(limits([CANDLE]), {})
    expect(boosting.find('.boost-state.is-boosting').text()).toBe('T:boost_state_boosting')
    expect(note(boosting)).toBe('')
  })

  it('follows a switch at once, whatever the older counts say', async () => {
    const stats = [{ _id: { gadget: 'candle', status: 'active' }, count: 1 }]
    // just switched on: no "would wait", with or without the reloaded rows
    for (const own of [[FULL], [CANDLE, { _id: 'row2', gadget: 'full' }]]) expect(note(await make(limits(own), {}))).toBe('')
    // just switched off: the counts still say active
    expect(note(await make(limits([FULL, CANDLE], { gadgetStats: stats }), { status: 'inactive' }))).toContain('T:boost_would_wait')
  })

  it('does not promise that no uses are lost when a friend\'s report uses the gadget too', async () => {
    const both = gadget()
    both.benefits.boosts.push({ boost_type: 'percent_reward', boost_unit: 'AFIT', boost_amount: 5, boost_beneficiary: 'friend' })
    const props = own => limits(own, { product: both, products: [both, full] })
    expect(note(await make(props([FULL])))).toBe('T:boost_would_wait{"limit":"+150% AFIT"}')
    expect(note(await make(props([FULL, CANDLE]), {}))).toBe('T:boost_waiting_note')
  })
})
