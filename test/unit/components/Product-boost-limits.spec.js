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

describe('Product: per-report boost limit', () => {
  it('shows the limit, and nothing at all while it is unknown', async () => {
    const w = await make({ boostCaps: CAPS, boostUse: { states: {}, used: {} } })
    expect(w.text()).toContain('T:boost_limit{"limit":"+150% AFIT"}')
    expect(w.find('.boost-wait-note').exists()).toBe(false)
    for (const props of [{}, { boostCaps: {}, boostUse: { states: {}, used: {} } }]) {
      expect((await make(props, {})).text()).not.toMatch(/boost_(limit|state|would|waiting)/)
    }
  })

  it('warns before buying or activating a gadget that would wait', async () => {
    const full = { boostCaps: CAPS, boostUse: { states: {}, used: { 'AFIT:percent_reward': 140 } } }
    expect((await make(full)).find('.boost-wait-note').text()).toContain('T:boost_would_wait{"limit":"+150% AFIT"}')
    expect((await make(full, { status: 'bought' })).find('.boost-wait-note').exists()).toBe(true)
    expect((await make({ ...full, product: gadget({ reward_only: true }) })).find('.boost-wait-note').exists()).toBe(false)
  })

  it('says whether an active copy boosts or waits', async () => {
    const gadgetStats = [{ _id: { gadget: 'candle', status: 'active' }, count: 1 }]
    const at = state => make({ gadgetStats, boostCaps: CAPS, boostUse: { states: { row1: state }, used: { 'AFIT:percent_reward': 150 } } }, {})
    const waiting = await at('waiting')
    expect(waiting.find('.boost-state.is-waiting').text()).toBe('T:boost_state_waiting')
    expect(waiting.find('.boost-wait-note').text()).toContain('T:boost_waiting_note')
    const boosting = await at('boosting')
    expect(boosting.find('.boost-state.is-boosting').text()).toBe('T:boost_state_boosting')
    expect(boosting.find('.boost-wait-note').exists()).toBe(false)
  })
})
