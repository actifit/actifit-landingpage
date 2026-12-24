import { shallowMount, createLocalVue } from '@vue/test-utils'
import Vuex from 'vuex'
import Product from '~/components/Product.vue'

const t = (k) => 'T:' + k

describe('Product reward-only gadgets and boost conditions', () => {
  it('marks only reward_only === true as reward-only (no buy buttons)', () => {
    expect(Product.computed.isRewardOnly.call({ product: { reward_only: true } })).toBe(true)
    expect(Product.computed.isRewardOnly.call({ product: { reward_only: 'true' } })).toBe(false)
    expect(Product.computed.isRewardOnly.call({ product: {} })).toBe(false)
  })

  it('words a known condition, gives a generic line for an unknown one, never the raw value', () => {
    const ctx = { $t: t }
    const text = (boost) => Product.methods.boostConditionText.call(ctx, boost)
    expect(text({ boost_condition: 'arena_checkin_day' })).toBe('T:boost_condition_arena_checkin_day')
    expect(text({ boost_condition: 'moon_phase' })).toBe('T:boost_condition_other')
    expect(text({ boost_type: 'percent_reward' })).toBe('')
    expect(text({ boost_condition: '' })).toBe('')
    expect(text(null)).toBe('')
  })

  it('every locale has the new strings', () => {
    const fs = require('fs')
    const path = require('path')
    const dir = path.join(__dirname, '../../../lang')
    const keys = ['gadget_reward_only_note', 'gadget_reward_only_buy', 'boost_condition_arena_checkin_day', 'boost_condition_other']
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8')
      for (const k of keys) expect([f, new RegExp('\\n  ' + k + ": '").test(src)]).toEqual([f, true])
    }
  })
})

describe('Product reward-only gadgets, mounted', () => {
  const localVue = createLocalVue()
  localVue.use(Vuex)

  const product = (extra) => Object.assign({
    _id: 'sleigh', name: 'Sleigh Bell', type: 'ingame', level: 1, active: true,
    price: [{ currency: 'AFIT', price: 0, actifit_percent_cut: 100 }],
    benefits: { time_span: 5, time_unit: 'activity reports', boosts: [{ boost_type: 'percent_reward', boost_unit: 'AFIT', boost_amount: 20, boost_beneficiary: 'self' }] }
  }, extra)

  const make = (p) => shallowMount(Product, {
    localVue,
    store: new Vuex.Store({
      getters: { userTokens: () => 0, cartEntries: () => [] },
      actions: { fetchProducts () {}, fetchUserTokens () {}, fetchUserBoughtRealProducts () {} },
      modules: { steemconnect: { namespaced: true, getters: { user: () => null, stdLogin: () => false } } }
    }),
    propsData: { product: p, pros: [], userrank: 0, gadgetStats: [], afitPrice: 0, realProducts: [], isSaved: false },
    mocks: { $t: (k) => 'T:' + k },
    stubs: { 'client-only': { template: '<div><slot /></div>' }, notifications: true }
  })

  it('shows the reward-only note and line instead of a buy button', () => {
    const w = make(product({ reward_only: true }))
    expect(w.find('.reward-only-buy').exists()).toBe(true)
    expect(w.text()).toContain('T:gadget_reward_only_note')
    expect(w.find('.buy-cta').exists()).toBe(false)
    expect(w.findAll('.purchase-currency-badge').length).toBe(0)
    expect(w.text()).not.toContain('T:Available')
  })

  it('keeps the buy button for an ordinary gadget', () => {
    const w = make(product({}))
    expect(w.find('.reward-only-buy').exists()).toBe(false)
    expect(w.text()).not.toContain('T:gadget_reward_only_note')
    expect(w.find('.buy-cta').exists()).toBe(true)
    expect(w.findAll('.purchase-currency-badge').length).toBeGreaterThan(0)
    expect(w.text()).toContain('T:Available')
  })

  it('words a boost condition next to the boost, never the raw value', () => {
    const p = product({})
    p.benefits.boosts[0].boost_condition = 'arena_checkin_day'
    const w = make(p)
    expect(w.find('.boost-condition').text()).toBe('T:boost_condition_arena_checkin_day')
    expect(w.text()).not.toContain('arena_checkin_day\n')
    expect(w.html()).not.toMatch(/>\s*arena_checkin_day\s*</)
  })
})
