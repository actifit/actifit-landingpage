// A cart the AFIT buy route refuses as a whole: buyGadgets() checks the purchase rules
// (sale window, stock, max_per_user, requirements) for every item and answers
// {error, reason, product_id} for the first refused one, before verifying or debiting.
// The cart used to sign the transaction first and then show only the generic error. It now
// runs the same /productBuyCheck as the HIVE path before signing, lists every refused item
// and offers to take them out, so the rest can be bought. Driven through the REAL
// CartModal.vue methods.
jest.mock('hive-auth-wrapper', () => ({ broadcast: jest.fn(), authenticate: jest.fn() }))
jest.mock('@hiveio/hive-js', () => ({ broadcast: { send: jest.fn() }, memo: { decode: jest.fn() } }))
jest.mock('@/utils/keyPrompt', () => ({ requestKey: jest.fn() }))

import Vue from 'vue'
import '@/plugins/vue-custom'
import CartModal from '~/components/CartModal.vue'

const P = Vue.prototype
const M = CartModal.methods
const TX = { id: 'tx123', ref_block_num: 7 }

const gadget = (id, name, extra) => Object.assign({ _id: id, type: 'ingame', name, price: [{ price: '10' }] }, extra)
const fine1 = gadget('a1', 'Shoe')
const once = gadget('b2', 'Cap <i>', { max_per_user: 1 })
const fine2 = gadget('c3', 'Bag')
const twice = gadget('d4', '<img src=x onerror=alert(1)>', { max_per_user: 2 })

// /productBuyCheck refuses the ids in `blocked` with max_per_user; any other call is the buy route
const serve = (blocked, buyReply = { status: 'Success' }) => {
  global.fetch = jest.fn(async (url) => {
    const m = String(url).match(/productBuyCheck\/[^/]+\/([^/?]+)$/)
    if (m) return { json: async () => (blocked.includes(m[1]) ? { ok: false, reason: 'max_per_user', error: 'You already own the maximum of this item' } : { ok: true }) }
    return { json: async () => buyReply }
  })
}
const buyCalls = () => global.fetch.mock.calls.filter(([u]) => !/productBuyCheck/.test(String(u)))
const checkCalls = () => global.fetch.mock.calls.filter(([u]) => /productBuyCheck/.test(String(u)))

function cartCtx (entries) {
  const ctx = {
    user: { account: { name: 'alice' } },
    cartEntries: entries.slice(),
    // the computed total: 10 AFIT a gadget
    get product_price_afit () { return 10 * this.cartEntries.length },
    get blockedItems () { return CartModal.computed.blockedItems.call(this) },
    userTokens: 1000,
    afitPrice: { afitHiveLastPrice: 0.1 },
    userActvKey: 'typed-active-wif',
    paymentInFlight: false,
    errorProceed: '',
    buyAttempt: false,
    buyInProgress: false,
    checkingBuy: false,
    refusals: [],
    $t: (k) => k,
    $notify: jest.fn(),
    $emit: jest.fn(),
    $confirmFailed: P.$confirmFailed,
    $signsInBrowser: P.$signsInBrowser,
    $signingErrorText: P.$signingErrorText,
    $gateMessage: P.$gateMessage,
    $notifyPaymentNotConfirmed: P.$notifyPaymentNotConfirmed,
    $broadcastWithKey: jest.fn(async () => ({ success: true, trx: { tx: TX } })),
    processTrxFunc: jest.fn(async () => ({ success: true, trx: TX }))
  }
  // the store's removeCartEntry, on this cart
  ctx.$store = {
    dispatch: jest.fn(async () => {}),
    commit: jest.fn((name, v) => {
      if (name === 'removeCartEntry') ctx.cartEntries = ctx.cartEntries.filter((e) => e._id !== v._id)
    })
  }
  for (const k of ['cartBuyCheck', 'removeBlocked', 'removeProduct', 'buyNow', 'afitBuy', 'proceedBuyNowHive', 'confirmCompletion', 'errorCompletion']) ctx[k] = M[k].bind(ctx)
  return ctx
}

beforeEach(() => {
  process.env.actiAppUrl = 'https://api.test/'
  localStorage.clear()
  localStorage.setItem('std_login', 'true')
})
afterEach(() => { delete global.fetch; localStorage.clear() })

describe('CartModal AFIT buy: purchase rules before signing', () => {
  it('lists every refused item (names escaped) and signs nothing', async () => {
    serve(['b2', 'd4'])
    const c = cartCtx([fine1, once, fine2, twice])
    await c.buyNow()

    expect(checkCalls()).toHaveLength(4) // every item checked, not only up to the first refusal
    expect(c.processTrxFunc).not.toHaveBeenCalled()
    expect(buyCalls()).toHaveLength(0)
    expect(c.errorProceed).toBe('Cap &lt;i&gt;: gadget_buy_max_per_user<br/>' +
      '&lt;img src=x onerror=alert(1)&gt;: gadget_buy_max_per_user')
    expect(c.errorProceed).not.toMatch(/<img|<i>/)
    expect(c.blockedItems).toEqual(['b2', 'd4'])
    expect(c.buyInProgress).toBe(false)
  })

  it('"remove these items" takes out both, and the rest then buys', async () => {
    serve(['b2', 'd4'])
    const c = cartCtx([fine1, once, fine2, twice])
    await c.buyNow()
    c.removeBlocked()
    expect(c.cartEntries.map((e) => e._id)).toEqual(['a1', 'c3'])
    expect(c.blockedItems).toEqual([])
    expect(c.errorProceed).toBe('')

    await c.buyNow()
    expect(c.processTrxFunc).toHaveBeenCalledTimes(1)
    expect(new URL(String(buyCalls()[0][0])).pathname).toBe('/buyMultiGadgetKeychain/alice/a1-c3/tx123/HIVE')
    expect(c.errorProceed).toBe('purchase_success_ingame_multi')
  })

  it('removing one refused item by hand drops it from the offer', async () => {
    serve(['b2', 'd4'])
    const c = cartCtx([fine1, once, fine2, twice])
    await c.buyNow()
    c.removeProduct(once)
    expect(c.blockedItems).toEqual(['d4'])
    // its line leaves the message too
    expect(c.errorProceed).toBe('&lt;img src=x onerror=alert(1)&gt;: gadget_buy_max_per_user')
    c.removeProduct(twice)
    expect(c.errorProceed).toBe('')
  })

  it('offers removal only for refused items still in the cart', () => {
    const c = cartCtx([fine1])
    c.refusals = [{ id: 'gone', text: 'x', removable: true }, { id: 'a1', text: 'y', removable: true }, { id: 'a1', text: 'z', removable: false }]
    expect(c.blockedItems).toEqual(['a1'])
  })

  it('checks before the balance: a refused item is not a reason to buy AFIT', async () => {
    serve(['b2'])
    const c = cartCtx([once])
    c.userTokens = 0
    await c.buyNow()
    expect(c.errorProceed).toBe('Cap &lt;i&gt;: gadget_buy_max_per_user')
  })

  it('a new Buy clears the last refusals, even when it stops early', async () => {
    const c = cartCtx([fine1, once])
    c.refusals = [{ id: 'b2', text: 'old', removable: true }]
    c.user = null
    await c.buyNow()
    expect(c.blockedItems).toEqual([])
    expect(c.errorProceed).toBe('need_login_signup_notice_vote')
  })

  it('runs the checks in parallel, at most 4 at a time, and keeps the cart order in the message', async () => {
    const items = [1, 2, 3, 4, 5, 6].map((n) => gadget('g' + n, 'G' + n))
    let inFlight = 0
    let most = 0
    const pending = []
    global.fetch = jest.fn((url) => {
      inFlight++
      most = Math.max(most, inFlight)
      const id = String(url).split('/').pop()
      return new Promise((resolve) => pending.push({ id, resolve }))
    })
    const c = cartCtx(items)
    const done = c.cartBuyCheck(false)
    // answer the latest first, until all six have been asked
    while (global.fetch.mock.calls.length < 6 || pending.length > 0) {
      await new Promise((r) => setTimeout(r, 0))
      const p = pending.pop()
      if (!p) continue
      inFlight--
      p.resolve({ json: async () => (['g2', 'g5'].includes(p.id) ? { ok: false, reason: 'sold_out' } : { ok: true }) })
    }
    expect(await done).toBe(false)
    expect(most).toBe(4)
    expect(c.errorProceed).toBe('G2: cannot_buy_none_available<br/>G5: cannot_buy_none_available')
  })
})

describe('CartModal: what is checked is what is signed', () => {
  // /productBuyCheck answers only when released, so the test can act during the check
  const holdChecks = () => {
    let release
    const gate = new Promise((r) => { release = r })
    global.fetch = jest.fn(async (url) => {
      if (/productBuyCheck/.test(String(url))) { await gate; return { json: async () => ({ ok: true }) } }
      return { json: async () => ({ status: 'Success' }) }
    })
    return () => release()
  }
  const tick = () => new Promise((r) => setTimeout(r, 0))

  it.each([
    ['an item is added', (c) => { c.cartEntries = c.cartEntries.concat([fine2]) }, 'cart_changed_try_again'],
    ['the cart is emptied', (c) => { c.cartEntries = [] }, 'cart_changed_try_again'],
    ['another account logs in', (c) => { c.user = { account: { name: 'bob' } } }, 'cart_changed_try_again'],
    ['the user logs out', (c) => { c.user = null }, 'need_login_signup_notice_vote']
  ])('AFIT: nothing is signed when %s during the check', async (_, change, msg) => {
    const release = holdChecks()
    const c = cartCtx([fine1])
    const done = c.buyNow()
    await tick()
    change(c)
    release()
    await done
    expect(c.processTrxFunc).not.toHaveBeenCalled()
    expect(c.errorProceed).toBe(msg)
    expect(c.buyInProgress).toBe(false)
    expect(c.checkingBuy).toBe(false)
  })

  it('HIVE: nothing is paid when the cart changes during the check', async () => {
    localStorage.setItem('acti_login_method', '') // typed key
    const release = holdChecks()
    const c = cartCtx([fine1])
    const done = c.proceedBuyNowHive()
    await tick()
    c.cartEntries = c.cartEntries.concat([fine2])
    release()
    await done
    expect(c.$broadcastWithKey).not.toHaveBeenCalled()
    expect(c.errorProceed).toBe('cart_changed_try_again')
    expect(c.checkingBuy).toBe(false)
  })

  it('an empty cart signs nothing', async () => {
    serve([])
    const c = cartCtx([])
    await c.buyNow()
    expect(c.processTrxFunc).not.toHaveBeenCalled()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('HIVE (strict): a check that cannot run sends no payment', async () => {
    localStorage.setItem('acti_login_method', '')
    global.fetch = jest.fn(async () => { throw new Error('offline') })
    const c = cartCtx([fine1])
    await c.proceedBuyNowHive()
    expect(c.$broadcastWithKey).not.toHaveBeenCalled()
    expect(c.errorProceed).toBe('Shoe: gadget_buy_check_failed')
  })

  it('HIVE: the confirmation names the paid items, not the cart as it is now', async () => {
    localStorage.setItem('acti_login_method', '')
    serve([])
    const c = cartCtx([fine1, fine2])
    c.$broadcastWithKey.mockImplementation(async () => {
      c.cartEntries = [fine1] // changed while the payment is being signed
      return { success: true, trx: { tx: TX } }
    })
    await c.proceedBuyNowHive()
    expect(new URL(String(buyCalls()[0][0])).pathname).toBe('/buyMultiGadgetHiveKeychain/alice/a1-c3/tx123/HIVE')
    const op = JSON.parse(new URL(String(buyCalls()[0][0])).searchParams.get('operation'))
    expect(op[0][1].memo).toBe('buy-gadget:a1-c3')
  })

  it('one lock from click to answer: a second click, or AFIT plus HIVE, signs one purchase', async () => {
    localStorage.setItem('acti_login_method', '')
    serve([])
    const c = cartCtx([fine1])
    let finish
    c.processTrxFunc.mockImplementation(() => new Promise((r) => { finish = r }))
    const first = c.buyNow()
    await tick()
    expect(c.processTrxFunc).toHaveBeenCalledTimes(1) // waiting on the signature
    await c.buyNow()              // second AFIT click
    await c.proceedBuyNowHive()   // HIVE click
    expect(c.processTrxFunc).toHaveBeenCalledTimes(1)
    expect(c.$broadcastWithKey).not.toHaveBeenCalled()
    finish({ success: true, trx: TX })
    await first
    expect(c.checkingBuy).toBe(false)
    // released: the next click goes through
    c.processTrxFunc.mockImplementation(async () => ({ success: true, trx: TX }))
    await c.buyNow()
    expect(c.processTrxFunc).toHaveBeenCalledTimes(2)
  })

  it('checks before signing, then signs when every item is allowed', async () => {
    serve([])
    const c = cartCtx([fine1, fine2])
    const order = []
    const check = c.cartBuyCheck
    c.cartBuyCheck = jest.fn(async (strict) => { order.push('check:' + strict); return check(strict) })
    c.processTrxFunc.mockImplementation(async () => { order.push('sign'); return { success: true, trx: TX } })
    await c.buyNow()
    expect(order).toEqual(['check:false', 'sign'])
    expect(c.errorProceed).toBe('purchase_success_ingame_multi')
  })

  it('a check that cannot run does not block the AFIT buy (the server checks before taking AFIT)', async () => {
    global.fetch = jest.fn(async (url) => {
      if (/productBuyCheck/.test(String(url))) throw new Error('offline')
      return { json: async () => ({ status: 'Success' }) }
    })
    const c = cartCtx([fine1])
    await c.buyNow()
    expect(c.processTrxFunc).toHaveBeenCalledTimes(1)
  })

  it('a refusal the server still sends (e.g. a race) names the item and offers to remove it', async () => {
    serve([], { error: 'You already own the maximum of this item', reason: 'max_per_user', product_id: 'd4' })
    const c = cartCtx([fine1, twice])
    await c.buyNow()
    expect(c.errorProceed).toBe('&lt;img src=x onerror=alert(1)&gt;: gadget_buy_max_per_user')
    expect(c.blockedItems).toEqual(['d4'])
  })

  it('an unrelated server error still shows the generic text, with nothing to remove', async () => {
    serve([], { error: 'error verifying trx' })
    const c = cartCtx([fine1])
    await c.buyNow()
    expect(c.errorProceed).toBe('error_performing_operation')
    expect(c.blockedItems).toEqual([])
  })
})

describe('CartModal template', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../../components/CartModal.vue'), 'utf8')
  it('offers the removal under the message, only while items are refused', () => {
    expect(src).toContain(`<div v-if="blockedItems.length > 0" class="pt-2">`)
    expect(src).toContain(`@click.prevent="removeBlocked()">{{ $t('cart_remove_blocked') }}</button>`)
  })
})

describe('Product.vue single AFIT buy', () => {
  const Product = require('~/components/Product.vue').default
  afterEach(() => { delete global.confirm })

  it('a purchase-rule refusal names the product (escaped) and says why', async () => {
    serve([], { error: 'You already own the maximum of this item', reason: 'max_per_user', product_id: 'd4' })
    global.confirm = jest.fn(() => true)
    const ctx = {
      user: { account: { name: 'alice' } },
      product: Object.assign({}, twice, { count: 5, level: 1 }),
      allReqtsFilled: true,
      userTokens: 1000,
      item_price: 10,
      item_currency: 'AFIT',
      errorProceed: '',
      $t: (k) => k,
      $confirmFailed: P.$confirmFailed,
      $signsInBrowser: P.$signsInBrowser,
      $gateMessage: P.$gateMessage,
      $store: { dispatch: jest.fn() },
      serverBuyCheck: jest.fn(async () => true),
      numberFormat: (n) => String(n),
      processTrxFunc: jest.fn(async () => ({ success: true, trx: TX }))
    }
    await Product.methods.buyNow.call(ctx)
    expect(ctx.errorProceed).toBe('&lt;img src=x onerror=alert(1)&gt;: gadget_buy_max_per_user')
  })
})
