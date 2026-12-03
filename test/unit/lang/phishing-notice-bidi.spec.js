// "@" is direction-neutral, so in a right-to-left sentence an @handle can render as
// "hiveio@". A left-to-right mark (U+200E) before each prose "@" keeps it readable.
const ar = require('../../../lang/ar_AE')

const LRM = '‎'
const strings = ar.default || ar

describe('Arabic @handles', () => {
  it('marks both handles in the phishing notice and keeps the placeholder', () => {
    const text = strings.phishing_hidden_notice
    expect(text).toContain(LRM + '@hiveio')
    expect(text).toContain(LRM + '@{0}')
  })

  it.each([
    'wallet_no_account_on_chain',
    'wallet_account_stale',
    'Rank_delegation_score'
  ])('marks the @handle in %s', (key) => {
    expect(strings[key]).toBeDefined()
    expect(strings[key]).toContain(LRM + '@')
  })
})
