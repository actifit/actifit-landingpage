// "@" is direction-neutral, so in a right-to-left sentence "@hiveio" and "@{0}" can render
// as "hiveio@". A left-to-right mark (U+200E) before each "@" keeps the handle readable.
const ar = require('../../../lang/ar_AE')

describe('Arabic phishing notice', () => {
  const text = (ar.default || ar).phishing_hidden_notice

  it('puts a left-to-right mark before every @handle', () => {
    const ats = text.match(/@/g) || []
    const marked = text.match(/‎@/g) || []
    expect(ats.length).toBe(2)
    expect(marked.length).toBe(ats.length)
  })
})
