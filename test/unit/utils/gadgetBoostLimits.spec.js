import { fetchBoostCaps, fetchActiveGadgets, capLabel, boostStates, wouldWaitFor } from '~/utils/gadgetBoostLimits'

const CAPS = { 'AFIT:percent_reward': 150, 'AFIT:unit': 100, 'User Rank:unit': 20 }
const boost = (unit, type, amount, over) => ({ boost_unit: unit, boost_type: type, boost_amount: amount, boost_beneficiary: 'self', ...over })
const prod = (id, ...boosts) => ({ _id: id, benefits: { boosts } })
const own = (...ids) => ({ own: ids.map((g, i) => ({ _id: 'r' + i, gadget: g })), benefic: [] })

describe('utils/gadgetBoostLimits', () => {
  it('a boost past the limit waits; a smaller later one still fits', () => {
    const products = [prod('big', boost('AFIT', 'unit', 80)), prod('mid', boost('AFIT', 'unit', '30')), prod('small', boost('AFIT', 'unit', 20))]
    const { states, used } = boostStates(own('big', 'mid', 'small'), products, CAPS)
    expect(states).toEqual({ r0: 'boosting', r1: 'waiting', r2: 'boosting' })
    expect(used).toEqual({ 'AFIT:unit': 100 })
  })

  it('a gadget with two kinds boosts when either fits', () => {
    const products = [prod('full', boost('AFIT', 'unit', 100)), prod('two', boost('AFIT', 'unit', 5), boost('User Rank', 'unit', 5))]
    expect(boostStates(own('full', 'two'), products, CAPS).states).toEqual({ r0: 'boosting', r1: 'boosting' })
  })

  it('counts friend boosts for the friend, after their own gadgets, and each row once', () => {
    const friend = prod('f', boost('AFIT', 'unit', 60, { boost_beneficiary: 'friend' }))
    const products = [friend, prod('own', boost('AFIT', 'unit', 60))]
    // the owner of a friend gadget gets no state for it, and it uses none of their limit
    expect(boostStates(own('f'), products, CAPS)).toEqual({ states: {}, used: {} })
    const active = { own: [{ _id: 'a', gadget: 'own' }], benefic: [{ _id: 'b', gadget: 'f' }, { _id: 'b', gadget: 'f' }] }
    expect(boostStates(active, products, CAPS)).toEqual({ states: { a: 'boosting', b: 'waiting' }, used: { 'AFIT:unit': 60 } })
  })

  it('after an unknown or conditional gadget only "waiting" is still certain', () => {
    const products = [prod('cond', boost('AFIT', 'unit', 50, { boost_condition: 'arena_checkin_day' })), prod('x', boost('AFIT', 'unit', 90)), prod('y', boost('AFIT', 'unit', 20))]
    for (const first of ['cond', 'retired']) {
      expect(boostStates(own(first, 'x', 'y'), products, CAPS).states).toEqual({ r2: 'waiting' })
    }
  })

  it('a kind without a limit never waits, and a range counts its midpoint', () => {
    const products = [prod('apx', boost('APX', 'percent', 900)), prod('range', { boost_unit: 'AFIT', boost_type: 'unit', boost_min_amount: 10, boost_max_amount: 100, boost_beneficiary: 'self' })]
    const r = boostStates(own('apx', 'apx', 'range', 'range'), products, CAPS)
    expect(r.states).toEqual({ r0: 'boosting', r1: 'boosting', r2: 'boosting', r3: 'waiting' })
    expect(r.used['AFIT:unit']).toBe(55)
  })

  it('without limits or gadgets it says nothing', () => {
    expect(boostStates(own('a'), [prod('a', boost('AFIT', 'unit', 500))], {})).toEqual({ states: {}, used: {} })
    expect(boostStates(null, [], CAPS)).toEqual({ states: {}, used: {} })
    expect(capLabel(boost('AFIT', 'unit', 1), {})).toBe('')
    expect(capLabel(boost('constructor', 'x', 1), undefined)).toBe('')
  })

  it('wouldWaitFor names the full boost only when nothing of the gadget fits', () => {
    const p = prod('p', boost('AFIT', 'percent_reward', 20))
    expect(wouldWaitFor(p, { 'AFIT:percent_reward': 130 }, CAPS)).toBe(null)
    const full = wouldWaitFor(p, { 'AFIT:percent_reward': 131 }, CAPS)
    expect(capLabel(full, CAPS)).toBe('+150% AFIT')
    expect(wouldWaitFor(prod('q', boost('AFIT', 'unit', 200, { boost_beneficiary: 'friend' })), {}, CAPS)).toBe(null)
    expect(wouldWaitFor(prod('q'), {}, CAPS)).toBe(null)
    expect(wouldWaitFor(undefined, {}, CAPS)).toBe(null)
  })

  it('reads the API, and any failure means unknown', async () => {
    const reply = (ok, body) => { global.fetch = jest.fn(() => Promise.resolve({ ok, json: () => Promise.resolve(body) })) }
    reply(true, { caps: CAPS, until: null })
    expect(await fetchBoostCaps('https://api/')).toEqual(CAPS)
    expect(global.fetch).toHaveBeenCalledWith('https://api/gadgetBoostCaps')
    for (const [ok, body] of [[false, { caps: CAPS }], [true, null], [true, { caps: 'x' }]]) {
      reply(ok, body)
      expect(await fetchBoostCaps('https://api/')).toEqual({})
    }
    reply(true, { own: [], benefic: [] })
    expect(await fetchActiveGadgets('https://api/', 'a b')).toEqual({ own: [], benefic: [] })
    expect(global.fetch).toHaveBeenCalledWith('https://api/activeGadgetsByUser/a%20b')
    reply(true, { own: [] })
    expect(await fetchActiveGadgets('https://api/', 'x')).toBe(null)
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')))
    expect(await fetchBoostCaps('https://api/')).toEqual({})
    expect(await fetchActiveGadgets('https://api/', 'x')).toBe(null)
  })
})
