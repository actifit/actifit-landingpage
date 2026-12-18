// Gadget / product buy failures: actifit-bot's specific reasons map to our own
// translated text; unknown text falls back to the generic error (utils/gadgetErrors.js).
import { gadgetBuyErrorText, AFIT_BUSY_ERROR, cartAfterPartialDelivery, gadgetCheckText, fetchBuyCheck } from '~/utils/gadgetErrors'

const t = (k) => '[' + k + ']'
const gate = (o) => (o && ['KEY_ROTATION_REQUIRED', 'KEY_ROTATION_HOLD', 'TRY_AGAIN'].includes(o.code) ? o.message : null)
const text = (outcome) => gadgetBuyErrorText(outcome, t, gate)

describe('gadgetBuyErrorText', () => {
  it('maps not-enough-AFIT replies (buy, multi-buy, wallet-minimum variant)', () => {
    expect(text({ error: 'Account does not have enough AFIT funds' })).toBe('[gadget_buy_insufficient_afit]')
    expect(text({ error: 'Account does not have enough AFIT funds in wallet. Minimum required is 10' })).toBe('[gadget_buy_insufficient_afit]')
  })

  it('maps the shared AFIT-lock busy reply', () => {
    expect(text({ error: AFIT_BUSY_ERROR })).toBe('[gadget_buy_busy]')
  })

  it('maps products that cannot be bought (refused before any AFIT is taken)', () => {
    for (const e of ['Product not found', 'Product is not an in-game gadget',
      'Product cannot be bought: it has no valid benefits', 'Product price is not valid']) {
      expect(text({ error: e })).toBe('[gadget_buy_unavailable]')
    }
  })

  it('a partial multi-buy says "not charged" only when the server confirms the refund', () => {
    expect(text({ error: 'Error performing buy action. DB storing issue', delivered: ['a', 'b'], refunded: true }))
      .toBe('[gadget_buy_partial_delivery]')
    // today's server sends no `refunded`; a failed give-back is silent, so tell the user to check
    expect(text({ error: 'Error performing buy action. DB storing issue', delivered: ['a', 'b'] }))
      .toBe('[gadget_buy_partial_check_balance]')
    expect(text({ error: 'x', delivered: ['a'], refunded: false })).toBe('[gadget_buy_partial_check_balance]')
  })

  it('a delivery failure with nothing delivered is the generic error', () => {
    expect(text({ error: 'Error performing buy action. DB storing issue', delivered: [] }))
      .toBe('[error_performing_operation]')
  })

  it('shows the key-rotation gate message, HTML-escaped (errorProceed is v-html)', () => {
    expect(text({ code: 'KEY_ROTATION_REQUIRED', message: 'Rotate <b>now</b>' })).toBe('Rotate &lt;b&gt;now&lt;/b&gt;')
    expect(text({ code: 'KEY_ROTATION_HOLD', message: 'Briefly unavailable' })).toBe('Briefly unavailable')
  })

  it('never echoes unknown server text; falls back to the generic error', () => {
    expect(text({ error: '<img src=x onerror=alert(1)>' })).toBe('[error_performing_operation]')
    expect(text({ error: 'error verifying trx' })).toBe('[error_performing_operation]')
    expect(text({ status: 'error' })).toBe('[error_performing_operation]')
    expect(text({ error: true })).toBe('[error_performing_operation]')
    expect(text(null)).toBe('[error_performing_operation]')
    expect(text(undefined)).toBe('[error_performing_operation]')
  })

  it('works without a gate function', () => {
    expect(gadgetBuyErrorText({ code: 'KEY_ROTATION_REQUIRED', message: 'x' }, t)).toBe('[error_performing_operation]')
  })
})

describe('cartAfterPartialDelivery', () => {
  const e = (id, n) => ({ _id: id, n })
  it('drops the delivered items (the first N, in cart order) and keeps the rest', () => {
    expect(cartAfterPartialDelivery([e('a'), e('b'), e('c')], ['a', 'b'])).toEqual([e('c')])
  })
  it('removes ONE entry per delivered id, so undelivered duplicates stay in the cart', () => {
    const cart = [e('a', 1), e('a', 2), e('b', 3)]
    expect(cartAfterPartialDelivery(cart, ['a'])).toEqual([e('a', 2), e('b', 3)])
    expect(cart).toHaveLength(3) // not mutated
  })
  it('matches ids as strings and ignores ids not in the cart', () => {
    expect(cartAfterPartialDelivery([e(5), e('x')], ['5', 'zz'])).toEqual([e('x')])
  })
  it('tolerates missing inputs', () => {
    expect(cartAfterPartialDelivery(undefined, ['a'])).toEqual([])
    expect(cartAfterPartialDelivery([e('a')], undefined)).toEqual([e('a')])
  })
})

describe('gadgetCheckText', () => {
  it('maps every /productBuyCheck reason to our own text, never the server text', () => {
    expect(gadgetCheckText({ ok: false, reason: 'not_started', error: '<b>x</b>' }, t)).toBe('[gadget_buy_not_started]')
    expect(gadgetCheckText({ ok: false, reason: 'sold_out' }, t)).toBe('[cannot_buy_none_available]')
    expect(gadgetCheckText({ ok: false, reason: 'max_per_user' }, t)).toBe('[gadget_buy_max_per_user]')
    expect(gadgetCheckText({ ok: false, reason: 'requirements' }, t)).toBe('[cannot_buy_reqts_not_filled]')
    expect(gadgetCheckText({ ok: false, reason: 'requirements_unavailable' }, t)).toBe('[gadget_buy_check_failed]')
    for (const r of ['inactive', 'ended', 'no_sale_window', 'not_found', 'invalid']) {
      expect(gadgetCheckText({ ok: false, reason: r }, t)).toBe('[gadget_buy_unavailable]')
    }
  })

  it('falls back to the generic error for an unknown or missing reason', () => {
    expect(gadgetCheckText({ ok: false, reason: 'toString' }, t)).toBe('[error_performing_operation]')
    expect(gadgetCheckText(null, t)).toBe('[error_performing_operation]')
  })
})

describe('fetchBuyCheck', () => {
  afterEach(() => { delete global.fetch; jest.useRealTimers() })

  it('asks /productBuyCheck for the user and product, encoded, and returns the verdict', async () => {
    global.fetch = jest.fn(async () => ({ json: async () => ({ ok: false, reason: 'sold_out' }) }))
    await expect(fetchBuyCheck('https://api/', 'al/ice', 'p 1')).resolves.toEqual({ ok: false, reason: 'sold_out' })
    expect(global.fetch.mock.calls[0][0]).toBe('https://api/productBuyCheck/al%2Fice/p%201')
  })

  it('throws on a reply that is not a verdict', async () => {
    global.fetch = jest.fn(async () => ({ json: async () => ({ error: 'Too many requests' }) }))
    await expect(fetchBuyCheck('https://api/', 'alice', 'p1')).rejects.toThrow()
  })

  it('gives up (aborts) after the timeout', async () => {
    jest.useFakeTimers()
    global.fetch = jest.fn((url, opts) => new Promise((resolve, reject) => {
      opts.signal.addEventListener('abort', () => reject(new Error('aborted')))
    }))
    const p = fetchBuyCheck('https://api/', 'alice', 'p1', 8000)
    jest.advanceTimersByTime(8000)
    await expect(p).rejects.toThrow('aborted')
  })
})
