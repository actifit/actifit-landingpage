import MarketPage from '~/pages/market.vue'

const { methods: M, watch } = MarketPage
const CAPS = { 'AFIT:unit': 100 }
const user = name => ({ account: { name } })
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('market page: active gadgets for the boost limits', () => {
  const rows = { own: [{ _id: 'r', gadget: 'g' }], benefic: [] }
  beforeEach(() => { global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(rows) })) })

  it('loads them once the limits are known, for a logged-in user only', async () => {
    const vm = { user: user('alice'), boostCaps: {}, activeGadgets: null, activeGadgetsLoad: 0 }
    await M.fetchActiveGadgets.call(vm)
    await M.fetchActiveGadgets.call({ user: null, boostCaps: CAPS, activeGadgetsLoad: 0 })
    expect(global.fetch).not.toHaveBeenCalled()
    vm.boostCaps = CAPS
    await M.fetchActiveGadgets.call(vm)
    expect(vm.activeGadgets).toEqual(rows)
  })

  it('keeps only the latest load, for the same user too', async () => {
    const answers = []
    global.fetch = jest.fn(() => new Promise(resolve => answers.push(own => resolve({ ok: true, json: () => Promise.resolve({ own, benefic: [] }) }))))
    const vm = { user: user('alice'), boostCaps: CAPS, activeGadgets: null, activeGadgetsLoad: 0 }
    M.fetchActiveGadgets.call(vm)
    M.fetchActiveGadgets.call(vm)
    answers[1]([{ _id: 'new' }])
    await flush()
    answers[0]([{ _id: 'old' }])
    await flush()
    expect(vm.activeGadgets.own).toEqual([{ _id: 'new' }])
  })

  it('forgets the rows at once when the account changes, and loads the new one\'s', () => {
    expect(watch.user).toBe('fetchUserData')
    const vm = { user: null, activeGadgets: rows, fetchActiveGadgets: jest.fn() }
    M.fetchUserData.call(vm)
    expect(vm.activeGadgets).toBe(null)
    expect(vm.fetchActiveGadgets).toHaveBeenCalled()
  })

  it('reloads after the limits, the user\'s gadgets or the products change', () => {
    expect([watch.boostCaps, watch.gadgetStats]).toEqual(['fetchActiveGadgets', 'fetchActiveGadgets'])
    const vm = { products: [], fetchActiveGadgets: jest.fn(), reorderProducts () {} }
    M.setProducts.call(vm)
    expect(vm.fetchActiveGadgets).toHaveBeenCalled()
  })
})
