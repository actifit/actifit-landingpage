import {
  eventSaleState,
  filterMarketProducts,
  groupEventProducts,
  eventLastDay,
  getGadgetLevelClass,
  getGadgetOwnership,
  getOwnedGadgetProducts,
  getProductMarketState,
  isProductBuyable,
  isSnowyEvent
} from '~/utils/marketCatalog'

const products = [
  { _id: 'regular', name: 'Water Bottle', type: 'ingame' },
  { _id: 'seasonal', name: "Santa's Gift", type: 'ingame', specialevent: true, event: 'Christmas' },
  { _id: 'physical', name: 'Jump Ropes', type: 'real' }
]

describe('market catalog filtering', () => {
  it('maps supported gadget levels to stable styling classes', () => {
    expect(getGadgetLevelClass(1)).toBe('gadget-level-1')
    expect(getGadgetLevelClass('2')).toBe('gadget-level-2')
    expect(getGadgetLevelClass(3)).toBe('gadget-level-3')
    expect(getGadgetLevelClass(4)).toBe('')
    expect(getGadgetLevelClass(null)).toBe('')
  })

  it('hides inactive seasonal products from the complete catalog', () => {
    expect(filterMarketProducts(products, '')).toEqual([products[0], products[2]])
  })

  it('shows an ended event gadget only to whoever owns a copy, active or not', () => {
    const activeStats = [{ _id: { gadget: 'seasonal', status: 'active' }, count: 1 }]
    const inactiveStats = [{ _id: { gadget: 'seasonal', status: 'bought' }, count: 1 }]

    expect(filterMarketProducts(products, 'ingame', '', activeStats).map(product => product._id)).toEqual([
      'regular', 'seasonal'
    ])
    expect(filterMarketProducts(products, 'ingame', '', inactiveStats).map(product => product._id)).toEqual([
      'regular', 'seasonal'
    ])
    expect(filterMarketProducts(products, 'ingame', '', []).map(product => product._id)).toEqual(['regular'])
  })

  it('shows an event gadget to everyone while it is on sale, never before or after', () => {
    const now = Date.parse('2026-12-18T12:00:00Z')
    const skis = { _id: 'skis', name: 'Skis', type: 'ingame', specialevent: true, event: 'Winter',
      sale_start: '2026-12-17T22:02:19Z', sale_end: '2027-03-01T00:00:00Z' }
    const candle = { ...skis, _id: 'candle', name: 'Countdown Candle', event: 'Christmas', sale_start: '2026-12-25T00:00:00Z' }
    const old = { ...skis, _id: 'old', sale_start: '2025-12-01T00:00:00Z', sale_end: '2026-01-06T00:00:00Z' }
    const ids = filterMarketProducts([skis, candle, old], '', '', [], '', '', {}, now).map(p => p._id)
    expect(ids).toEqual(['skis'])
    expect(eventSaleState(skis, now)).toBe('on_sale')
    expect(eventSaleState(candle, now)).toBe('upcoming')
    expect(eventSaleState(old, now)).toBe('ended')
    expect(eventSaleState({ specialevent: true }, now)).toBe('ended') // no sale_end: not sold
    expect(eventSaleState(skis, Date.parse('2027-03-01T00:00:00Z'))).toBe('ended') // end is exclusive
    expect(eventSaleState({ ...skis, reward_only: true }, now)).toBe('ended') // reward-only: never on sale
    // a reward copy's owner still finds it with a currency filter on; nobody else sees it
    const bell = { ...skis, _id: 'bell', reward_only: true }
    const owned = [{ _id: { gadget: 'bell', status: 'bought' }, count: 1 }]
    expect(filterMarketProducts([bell], '', '', owned, 'AFIT', '', {}, now).map(p => p._id)).toEqual(['bell'])
    expect(filterMarketProducts([bell], '', '', [], 'AFIT', '', {}, now)).toEqual([])
    // only reward-only copies skip the currency filter: an owned priced-out product still drops
    expect(filterMarketProducts([{ ...bell, reward_only: false }], '', '', owned, 'AFIT', '', {}, now)).toEqual([])
  })

  it('puts events on sale first, merges spellings of one event, and keys are DOM-safe', () => {
    const now = Date.parse('2026-12-18T12:00:00Z')
    const p = (id, event, end) => ({ _id: id, specialevent: true, event, sale_end: end })
    const groups = groupEventProducts([
      p('old', 'Halloween', '2026-11-01T00:00:00Z'), // ended (an owner still sees it)
      p('a', 'New Year', '2027-01-11T00:00:00Z'),
      p('b', 'new-year', '2027-01-11T00:00:00Z'),
      p('c', 'Рождество', '2027-01-08T00:00:00Z')
    ], now)
    expect(groups.map(g => [g.key, g.onSale, g.items.length])).toEqual([
      ['рождество', true, 1], ['new-year', true, 2], ['halloween', false, 1]
    ])
  })

  it('treats an unreadable sale start as not on sale, like the server', () => {
    expect(eventSaleState({ specialevent: true, sale_start: 'soon', sale_end: '2027-03-01T00:00:00Z' },
      Date.parse('2026-12-18T12:00:00Z'))).toBe('ended')
  })

  it('labels the last sale day (the end is exclusive), the same on server and browser', () => {
    expect(eventLastDay('2027-01-06T00:00:00Z')).toBe('5 Jan')
    expect(eventLastDay(Date.parse('2027-03-01T00:00:00Z'))).toBe('28 Feb')
    expect(eventLastDay(undefined)).toBe('')
  })

  it('groups event products by event, the event ending first on top', () => {
    const p = (id, event, end) => ({ _id: id, specialevent: true, event, sale_end: end })
    const groups = groupEventProducts([
      p('skis', 'Winter', '2027-03-01T00:00:00Z'),
      p('tree', 'Christmas', '2027-01-06T00:00:00Z'),
      { _id: 'water' },
      p('ranker', 'Christmas', '2027-01-06T00:00:00Z')
    ], Date.parse('2026-12-18T12:00:00Z'))
    expect(groups.map(g => [g.event, g.endsAt, g.items.map(i => i._id)])).toEqual([
      ['Christmas', Date.parse('2027-01-06T00:00:00Z'), ['tree', 'ranker']],
      ['Winter', Date.parse('2027-03-01T00:00:00Z'), ['skis']]
    ])
  })

  it('returns an empty catalog for invalid product data', () => {
    expect(filterMarketProducts(null, '')).toEqual([])
  })

  it('separates activated products from bought-but-inactive products', () => {
    const stats = [
      { _id: { gadget: 'regular', status: 'active' }, count: 1 },
      { _id: { gadget: 'regular', status: 'bought' }, count: 2 },
      { _id: { gadget: 'seasonal', status: 'bought' }, count: 1 }
    ]

    expect(filterMarketProducts(products, '', 'active', stats).map(product => product._id)).toEqual(['regular'])
    expect(filterMarketProducts(products, '', 'inactive', stats).map(product => product._id)).toEqual(['seasonal'])
  })

  it('shows only in-stock, currently unowned products as available', () => {
    const catalog = products.concat({ _id: 'sold-out', name: 'Sold Out', type: 'ingame', count: 0 })
      .map(product => ({ count: 1, ...product }))
    const stats = [{ _id: { gadget: 'regular', status: 'bought' }, count: 1 }]

    expect(filterMarketProducts(catalog, '', 'available', stats).map(product => product._id)).toEqual([
      'physical'
    ])
  })

  it('does not mark in-stock products as available when user requirements fail', () => {
    const restricted = {
      _id: 'restricted',
      type: 'ingame',
      count: 1,
      requirements: [{ item: 'User Rank', level: 10 }]
    }

    expect(isProductBuyable(restricted, { userRank: 5 })).toBe(false)
    expect(isProductBuyable(restricted, { userRank: 10 })).toBe(true)
    // a reward-only gadget is never buyable, whatever its requirements or stock
    expect(isProductBuyable({ ...restricted, reward_only: true }, { userRank: 10 })).toBe(false)
    expect(isProductBuyable({ type: 'ingame', count: 5, reward_only: true })).toBe(false)
    expect(filterMarketProducts(
      [restricted], '', 'available', [], '', '', { userRank: 5 }
    )).toEqual([])
  })

  it('an Arena Challenge requirement is met only when the buy check said so, never by gadget name', () => {
    const belt = { _id: 'belt', type: 'ingame', count: 5, requirements: [{ item: 'Arena Challenge', level: 1, count: 1 }] }
    // a gadget literally named "Arena Challenge" in the catalog must not satisfy it
    const products = [{ _id: 'fake', name: 'Arena Challenge', level: 1 }]
    const gadgetStats = [{ _id: { gadget: 'fake', status: 'consumed' }, count: 9 }]
    expect(isProductBuyable(belt, { products, gadgetStats })).toBe(false)
    expect(isProductBuyable({ ...belt, requirements: [{ item: 'Arena Challenge', met: true }] })).toBe(true)
    expect(isProductBuyable({ ...belt, requirements: [{ item: ' arena challenge ', met: false }] })).toBe(false)
  })

  it('only applies stock availability to inventory-managed products', () => {
    expect(isProductBuyable({ type: 'ingame', count: 0 })).toBe(false)
    expect(isProductBuyable({ type: 'real', count: 0 })).toBe(false)
    expect(isProductBuyable({ type: 'ebook' })).toBe(true)
    expect(isProductBuyable({ type: 'ebook', count: 0 })).toBe(true)
    expect(isProductBuyable({ type: 'service', count: 0 })).toBe(true)
  })

  it('assigns each product a single prioritized market state', () => {
    const product = { _id: 'regular', type: 'ingame', count: 1 }

    expect(getProductMarketState(product, {
      gadgetStats: [{ _id: { gadget: 'regular', status: 'active' }, count: 1 }]
    })).toBe('activated')
    expect(getProductMarketState(product, {
      gadgetStats: [{ _id: { gadget: 'regular', status: 'bought' }, count: 1 }]
    })).toBe('bought')
    expect(getProductMarketState(product)).toBe('available')
    expect(getProductMarketState({ ...product, count: 0 })).toBe('unavailable')
  })

  it('combines category and ownership-status filters', () => {
    const stats = [{ _id: { gadget: 'regular', status: 'active' }, count: 1 }]

    expect(filterMarketProducts(products, 'real', 'active', stats)).toEqual([])
  })

  it('filters by accepted purchase currency', () => {
    const catalog = [
      { _id: 'gadget', type: 'ingame', price: [{ currency: 'AFIT', price: 30 }] },
      { _id: 'ebook', type: 'ebook', price: [{ currency: 'AFIT', price: 50 }] },
      { _id: 'physical', type: 'real', price: [{ currency: 'USD', price: 10, percent_afit: 0, percent_hive: 100 }] }
    ]

    expect(filterMarketProducts(catalog, '', '', [], 'HIVE').map(product => product._id)).toEqual([
      'gadget',
      'physical'
    ])
    expect(filterMarketProducts(catalog, '', '', [], 'AFIT').map(product => product._id)).toEqual([
      'gadget',
      'ebook'
    ])
  })

  it('searches product names, descriptions, and providers case-insensitively', () => {
    const catalog = [
      { _id: 'rope', name: 'Jump Rope', description: 'Fitness equipment', provider: 'actifit' },
      { _id: 'book', name: 'Training Guide', description: 'Running tips', provider_name: 'Alice' }
    ]

    expect(filterMarketProducts(catalog, '', '', [], '', 'JUMP').map(product => product._id)).toEqual(['rope'])
    expect(filterMarketProducts(catalog, '', '', [], '', 'alice').map(product => product._id)).toEqual(['book'])
    expect(filterMarketProducts(catalog, '', '', [], '', 'running').map(product => product._id)).toEqual(['book'])
  })
})

describe('owned gadget catalog', () => {
  const gadgetStats = [
    { _id: { gadget: 'regular', status: 'active' }, count: 2 },
    { _id: { gadget: 'regular', status: 'bought' }, count: 3 },
    { _id: { gadget: 'seasonal', status: 'inactive' }, count: 1 },
    { _id: { gadget: 'physical', status: 'active' }, count: 4 }
  ]

  it('combines active and bought-but-inactive inventory into the owned count', () => {
    expect(getGadgetOwnership(gadgetStats, 'regular')).toEqual({
      active: 2,
      inactive: 3,
      total: 5
    })
  })

  it('lists each owned in-game gadget once, including seasonal gadgets', () => {
    expect(getOwnedGadgetProducts(products, gadgetStats).map(product => product._id)).toEqual([
      'regular',
      'seasonal'
    ])
  })

  it('does not treat physical products or zero-count records as owned gadgets', () => {
    const stats = [{ _id: { gadget: 'regular', status: 'active' }, count: 0 }]

    expect(getOwnedGadgetProducts(products, stats)).toEqual([])
  })

  it('does not present fully consumed gadgets as currently owned', () => {
    const stats = [{ _id: { gadget: 'regular', status: 'consumed' }, count: 2 }]

    expect(getOwnedGadgetProducts(products, stats)).toEqual([])
  })
})

describe('isSnowyEvent', () => {
  it('snows for winter-season events only', () => {
    expect(isSnowyEvent('Christmas 2026')).toBe(true)
    expect(isSnowyEvent('Winter 2026')).toBe(true)
    expect(isSnowyEvent('New Year')).toBe(true)
    expect(isSnowyEvent('Xmas Week')).toBe(true)
    expect(isSnowyEvent('Summer Games')).toBe(false)
    expect(isSnowyEvent('Summer Holiday Sale')).toBe(false)
    expect(isSnowyEvent('')).toBe(false)
    expect(isSnowyEvent(undefined)).toBe(false)
  })
})
