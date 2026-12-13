import { plainText, excerpt, readMinutes, coverImage, blogCard, blogCards, blogPageParams, mergeCards } from '~/utils/blog'

const art = (extra) => Object.assign({
  author: 'actifit.social', permlink: 'stacked-walks', title: 'Stacked Walks', created: '2026-10-16T08:00:00',
  body: '![cover](https://usermedia.actifit.io/A)\n\n## Why\n\n***Short walks add up.*** See [the WHO](https://who.int) <b>now</b>.',
  json_metadata: JSON.stringify({ image: ['https://usermedia.actifit.io/A'] }), stats: {}
}, extra)

describe('utils/blog', () => {
  it('reduces Markdown and HTML to plain text', () => {
    expect(plainText(art().body)).toBe('Why Short walks add up. See the WHO now.')
    expect(plainText('<script>alert(1)</script>Hi')).toBe('Hi')
  })

  it('cuts excerpts at a word with an ellipsis', () => {
    const body = 'word '.repeat(100)
    const e = excerpt(body, 30)
    expect(e.endsWith('…')).toBe(true)
    expect(e.length).toBeLessThanOrEqual(31)
    expect(excerpt('Short.', 30)).toBe('Short.')
    expect(excerpt('# Walk More\n\nA short body.', 180, 'Walk More')).toBe('A short body.')
  })

  it('estimates reading time, at least a minute', () => {
    expect(readMinutes('one two')).toBe(1)
    expect(readMinutes('w '.repeat(1100))).toBe(5)
  })

  it('takes the first https cover image only', () => {
    expect(coverImage(art())).toBe('https://usermedia.actifit.io/A')
    expect(coverImage(art({ json_metadata: { image: ['http://x/y', 'javascript:alert(1)', 'https://ok/img.png'] } }))).toBe('https://ok/img.png')
    expect(coverImage(art({ json_metadata: '{bad' }))).toBe('')
    expect(coverImage(art({ json_metadata: JSON.stringify({ image: ['https://a/b c"onerror=x'] }) }))).toBe('')
  })

  it('builds a card linking to the article page', () => {
    const c = blogCard(art())
    expect(c).toMatchObject({ permlink: 'stacked-walks', title: 'Stacked Walks', url: '/@actifit.social/stacked-walks', minutes: 1 })
    expect(c.created).toBe(Date.parse('2026-10-16T08:00:00Z'))
  })

  it('drops replies, reblogs, hidden, greyed-out, untitled and malformed posts', () => {
    const bad = [
      art({ author: 'someone' }), art({ parent_author: 'x' }), art({ stats: { hide: true } }), art({ stats: { gray: true } }),
      art({ title: '  ' }), art({ permlink: '../x' }), art({ created: 'nope' }), null, 'x'
    ]
    expect(blogCards(bad)).toEqual([])
    expect(blogCards([art(), ...bad])).toHaveLength(1)
    expect(blogCards(null)).toEqual([])
  })

  it('pages after the last card and never lists one twice', () => {
    expect(blogPageParams(null)).toEqual({ sort: 'posts', account: 'actifit.social', limit: 20 })
    expect(blogPageParams({ permlink: 'p' })).toMatchObject({ start_author: 'actifit.social', start_permlink: 'p' })
    const a = { permlink: 'a' }; const b = { permlink: 'b' }; const c = { permlink: 'c' }
    expect(mergeCards([a, b], [b, c, c]).map(x => x.permlink)).toEqual(['a', 'b', 'c'])
  })
})
