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
