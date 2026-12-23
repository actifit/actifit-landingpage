import Product from '~/components/Product.vue'

// Hold Strong Belt (Trello #204): 'Arena Challenge' was looked up as a gadget name, so the
// Buy button stayed blocked even for finishers. It is decided by the bot's buy check now.
describe('Product Arena Challenge requirement', () => {
  const ctx = (over = {}) => ({
    user: { account: { name: 'alice' } },
    product: { _id: 'belt-1', type: 'ingame' },
    arenaReqtMet: Product.methods.arenaReqtMet,
    ...over
  })
  const reply = (body) => { global.fetch = jest.fn().mockResolvedValue({ json: async () => body }) }
  afterEach(() => { delete global.fetch })

  it('is met when the buy check passes', async () => {
    reply({ ok: true })
    const c = ctx()
    expect(await Product.methods.reqtMet.call(c, { item: 'Arena Challenge', level: 1, count: 1 })).toBe(true)
    expect(global.fetch.mock.calls[0][0]).toMatch(/productBuyCheck\/alice\/belt-1$/)
  })

  it('is not met when the buy check refuses on requirements, or cannot tell', async () => {
    for (const reason of ['requirements', 'requirements_unavailable']) {
      reply({ ok: false, reason })
      expect(await Product.methods.reqtMet.call(ctx(), { item: 'Arena Challenge' })).toBe(false)
    }
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'))
    expect(await Product.methods.reqtMet.call(ctx(), { item: 'Arena Challenge' })).toBe(false)
  })

  it('any other refusal (sold out, off sale, limit, unknown) is not shown as met', async () => {
    for (const reason of ['sold_out', 'inactive', 'no_sale_window', 'not_started', 'ended', 'max_per_user', 'not_found', undefined]) {
      reply({ ok: false, reason })
      expect(await Product.methods.reqtMet.call(ctx(), { item: 'arena challenge' })).toBe(false)
    }
  })

  // Guards fetchBuyCheck, which already rejects a non-boolean ok as an unexpected reply.
  it('only ok === true counts, not a truthy look-alike', async () => {
    reply({ ok: 'true' })
    expect(await Product.methods.reqtMet.call(ctx(), { item: 'Arena Challenge' })).toBe(false)
  })

  it('never asks the gadget-name endpoint', async () => {
    reply({ ok: true })
    await Product.methods.reqtMet.call(ctx(), { item: 'Arena Challenge', level: 1 })
    expect(global.fetch.mock.calls.some((c) => /gadgetBoughtName/.test(c[0]))).toBe(false)
  })

  it('without a logged-in user it is not met and nothing is fetched', async () => {
    reply({ ok: true })
    expect(await Product.methods.reqtMet.call(ctx({ user: null }), { item: 'Arena Challenge' })).toBe(false)
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
