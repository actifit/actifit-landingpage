import axios from 'axios'
import BlogPage from '~/pages/blog/index.vue'

jest.mock('axios', () => ({ post: jest.fn() }))

const article = (permlink, day) => ({
  author: 'actifit.social', permlink, title: 'T ' + permlink, created: `2026-10-${String(day).padStart(2, '0')}T08:00:00`, body: 'Body text here.',
  json_metadata: '{"image":["https://usermedia.actifit.io/' + permlink + '"]}', stats: {}
})

describe('pages/blog (#209)', () => {
  beforeEach(() => axios.post.mockReset())

  it('renders the articles on the server', async () => {
    axios.post.mockResolvedValue({ data: { result: [article('a', 16), article('b', 9)] } })
    const data = await BlogPage.asyncData()
    expect(data.failed).toBe(false)
    expect(data.hasMore).toBe(false)
    expect(data.cards.map(c => c.url)).toEqual(['/@actifit.social/a', '/@actifit.social/b'])
  })

  it('falls back to the second node, and never rejects when Hive is down', async () => {
    axios.post.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ data: { result: [article('a', 16)] } })
    expect((await BlogPage.asyncData()).cards).toHaveLength(1)
    expect(axios.post.mock.calls.map(c => c[0])).toEqual(['https://hiveapi.actifit.io', 'https://api.hive.blog'])
    axios.post.mockReset()
    axios.post.mockRejectedValue(new Error('down'))
    expect(await BlogPage.asyncData()).toEqual({ cards: [], hasMore: false, failed: true })
  })

  it('loads more after the last article without repeating it', async () => {
    const full = []
    for (let i = 0; i < 20; i++) full.push(article('p' + i, 10 + (i % 9)))
    axios.post.mockResolvedValue({ data: { result: full } })
    const ctx = { ...(await BlogPage.asyncData()), loading: false }
    expect(ctx.hasMore).toBe(true)
    axios.post.mockResolvedValue({ data: { result: [article('p19', 10), article('q', 9)] } })
    await BlogPage.methods.loadMore.call(ctx)
    expect(axios.post.mock.calls[1][1].params.start_permlink).toBe('p19')
    expect(ctx.cards.map(c => c.permlink).slice(-2)).toEqual(['p19', 'q'])
    expect(ctx.hasMore).toBe(false)
  })
})
