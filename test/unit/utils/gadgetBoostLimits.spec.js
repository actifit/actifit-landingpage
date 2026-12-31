import { fetchBoostCaps, fetchActiveGadgets, capLabel, boostStates, wouldWaitFor, waitsForFree } from '~/utils/gadgetBoostLimits'

const CAPS = { 'AFIT:percent_reward': 150, 'AFIT:unit': 100, 'User Rank:unit': 20 }
const boost = (unit, type, amount, over) => ({ boost_unit: unit, boost_type: type, boost_amount: amount, boost_beneficiary: 'self', ...over })
const prod = (id, ...boosts) => ({ _id: id, benefits: { boosts } })
const own = (...ids) => ({ own: ids.map((g, i) => ({ _id: 'r' + i, gadget: g })), benefic: [] })

describe('utils/gadgetBoostLimits', () => {
  it('a boost past the limit waits; a smaller later one still fits', () => {
    const products = [prod('big', boost('AFIT', 'unit', 80)), prod('mid', boost('AFIT', 'unit', '30')), prod('small', boost('AFIT', 'unit', 20))]
    expect(boostStates(own('big', 'mid', 'small'), products, CAPS)).toEqual({ r0: 'boosting', r1: 'waiting', r2: 'boosting' })
  })

  it('a gadget with two kinds boosts when either fits', () => {
    const products = [prod('full', boost('AFIT', 'unit', 100)), prod('two', boost('AFIT', 'unit', 5), boost('User Rank', 'unit', 5))]
    expect(boostStates(own('full', 'two'), products, CAPS)).toEqual({ r0: 'boosting', r1: 'boosting' })
  })

  it('counts friend boosts for the friend, after their own gadgets, and each row once', () => {
    const friend = prod('f', boost('AFIT', 'unit', 60, { boost_beneficiary: 'friend' }))
    const products = [friend, prod('own', boost('AFIT', 'unit', 60))]
    // the owner of a friend gadget gets no state for it, and it uses none of their limit
    expect(boostStates(own('f'), products, CAPS)).toEqual({})
    const active = { own: [{ _id: 'a', gadget: 'own' }], benefic: [{ _id: 'b', gadget: 'f' }, { _id: 'b', gadget: 'f' }] }
    expect(boostStates(active, products, CAPS)).toEqual({ a: 'boosting', b: 'waiting' })
  })

  it('says nothing about the rows after an unknown or conditional gadget', () => {
    // Ember 60 with its condition met leaves no room for x, so y does boost: 'waiting' would be wrong
    const products = [prod('cond', boost('AFIT', 'unit', 60, { boost_condition: 'arena_checkin_day' })), prod('x', boost('AFIT', 'unit', 80)), prod('y', boost('AFIT', 'unit', 40))]
    for (const first of ['cond', 'retired']) {
      expect(boostStates(own(first, 'x', 'y'), products, CAPS)).toEqual({})
      expect(boostStates(own('x', first, 'y'), products, CAPS)).toEqual({ r0: 'boosting' })
      expect(wouldWaitFor(products[1], null, own('x', first), products, CAPS)).toBe(null)
    }
    expect(wouldWaitFor(products[0], null, own('x'), products, CAPS)).toBe(null)
  })

  it('a kind without a limit never waits, and a range counts its midpoint', () => {
    const products = [prod('apx', boost('APX', 'percent', 900)), prod('range', { boost_unit: 'AFIT', boost_type: 'unit', boost_min_amount: 10, boost_max_amount: 100, boost_beneficiary: 'self' })]
    expect(boostStates(own('apx', 'apx', 'range', 'range'), products, CAPS)).toEqual({ r0: 'boosting', r1: 'boosting', r2: 'boosting', r3: 'waiting' })
  })

  it('without limits or gadgets it says nothing', () => {
    expect(boostStates(own('a'), [prod('a', boost('AFIT', 'unit', 500))], {})).toEqual({})
    expect(boostStates(null, [], CAPS)).toEqual({})
    expect(capLabel(boost('AFIT', 'unit', 1), {})).toBe('')
    expect(capLabel(boost('constructor', 'x', 1), undefined)).toBe('')
  })

  it('a new copy waits when the room left is too small, and names the limit', () => {
    const p = prod('p', boost('AFIT', 'unit', 40))
    const products = [p, prod('sixty', boost('AFIT', 'unit', 60)), prod('more', boost('AFIT', 'unit', 61))]
    expect(wouldWaitFor(p, null, own('sixty'), products, CAPS)).toBe(null)
    expect(capLabel(wouldWaitFor(p, null, own('more'), products, CAPS), CAPS)).toBe('+100 AFIT')
    // before a friend's boost, which then waits instead
    const f = prod('f', boost('AFIT', 'unit', 90, { boost_beneficiary: 'friend' }))
    expect(wouldWaitFor(p, null, { own: [], benefic: [{ _id: 'z', gadget: 'f' }] }, [p, f], CAPS)).toBe(null)
    expect(wouldWaitFor(f, null, own('more'), products.concat(f), CAPS)).toBe(null)
    expect(wouldWaitFor(undefined, null, own('more'), products, CAPS)).toBe(null)
    expect(wouldWaitFor(p, null, null, products, CAPS)).toBe(null)
  })

  it('an owned copy takes its own place: before newer active rows it boosts', () => {
    const p = prod('p', boost('AFIT', 'unit', 40))
    const products = [p, prod('big', boost('AFIT', 'unit', 90))]
    const active = { own: [{ _id: '5', gadget: 'big' }], benefic: [] }
    expect(wouldWaitFor(p, { _id: '3' }, active, products, CAPS)).toBe(null)
    expect(wouldWaitFor(p, { _id: '7' }, active, products, CAPS)).not.toBe(null)
    // a list loaded before the copy was switched off still holds it: counted once
    active.own.unshift({ _id: '3', gadget: 'p' })
    expect(wouldWaitFor(p, { _id: '3' }, active, products, CAPS)).toBe(null)
  })

  it('waits for free only when no friend\'s report can use it up', () => {
    expect(waitsForFree(prod('p', boost('AFIT', 'unit', 40)))).toBe(true)
    expect(waitsForFree(prod('p', boost('AFIT', 'unit', 40), boost('AFIT', 'unit', 10, { boost_beneficiary: 'friend' })))).toBe(false)
  })

  it('skips empty entries', () => {
    const products = [null, prod('p', null, boost('AFIT', 'unit', 40))]
    expect(boostStates({ own: [null, { _id: 'a', gadget: 'p' }], benefic: [null] }, products, CAPS)).toEqual({ a: 'boosting' })
    expect(wouldWaitFor(products[1], { _id: 'b' }, { own: [null], benefic: [] }, products, CAPS)).toBe(null)
    expect(capLabel(null, CAPS)).toBe('')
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
