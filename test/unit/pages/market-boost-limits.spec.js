import MarketPage from '~/pages/market.vue'

const { methods: M, computed: C, watch } = MarketPage
const CAPS = { 'AFIT:unit': 100 }
const user = name => ({ account: { name } })
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('market page: active gadgets for the boost limits', () => {
  const rows = { own: [{ _id: 'r', gadget: 'g' }], benefic: [] }
  beforeEach(() => { global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(rows) })) })

  it('loads them once the limits are known, for a logged-in user only', async () => {
    const vm = { user: user('alice'), boostCaps: {}, activeGadgets: null }
    await M.fetchActiveGadgets.call(vm)
    await M.fetchActiveGadgets.call({ user: null, boostCaps: CAPS })
    expect(global.fetch).not.toHaveBeenCalled()
    vm.boostCaps = CAPS
    await M.fetchActiveGadgets.call(vm)
    expect(vm.activeGadgets).toEqual(rows)
  })

  it('drops the answer for a user who has left', async () => {
    const vm = { user: user('alice'), boostCaps: CAPS, activeGadgets: null }
    const p = M.fetchActiveGadgets.call(vm)
    vm.user = user('bob')
    await p
    await flush()
    expect(vm.activeGadgets).toBe(null)
  })

  it('reloads after the limits, the user\'s gadgets or the products change', () => {
    expect([watch.boostCaps, watch.gadgetStats]).toEqual(['fetchActiveGadgets', 'fetchActiveGadgets'])
    const vm = { products: [], fetchActiveGadgets: jest.fn(), reorderProducts () {} }
    M.setProducts.call(vm)
    expect(vm.fetchActiveGadgets).toHaveBeenCalled()
  })

  it('works out the states from the products list', () => {
    const products = [{ _id: 'g', benefits: { boosts: [{ boost_unit: 'AFIT', boost_type: 'unit', boost_amount: 5, boost_beneficiary: 'self' }] } }]
    expect(C.boostUse.call({ activeGadgets: rows, products, boostCaps: CAPS })).toEqual({ states: { r: 'boosting' }, used: { 'AFIT:unit': 5 } })
  })
})
