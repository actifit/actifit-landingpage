import axios from 'axios'
import BlogPage from '~/pages/blog/index.vue'

jest.mock('axios', () => ({
  post: jest.fn(),
  CancelToken: { source: () => { const token = { cancelled: false }; return { token, cancel: () => { token.cancelled = true } } } }
}))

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
    expect(await BlogPage.asyncData()).toEqual({ cards: [], cursor: null, hasMore: false, failed: true })
  })

  it('a slow first node gets only its share, so the second node still answers', async () => {
    jest.useFakeTimers()
    try {
      // the first node never answers: only the deadline ends it, and it is cancelled
      axios.post.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce({ data: { result: [article('a', 16)] } })
      const pending = BlogPage.asyncData()
      expect(axios.post.mock.calls[0][2].timeout).toBeLessThanOrEqual(3000)
      jest.advanceTimersByTime(3000)
      const data = await pending
      expect(axios.post.mock.calls[0][2].cancelToken.cancelled).toBe(true)
      expect(data.failed).toBe(false)
      expect(data.cards).toHaveLength(1)
      expect(axios.post.mock.calls[1][2].timeout).toBeGreaterThanOrEqual(2900)
    } finally {
      jest.useRealTimers()
    }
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

describe('pages/blog template (#209)', () => {
  const { shallowMount } = require('@vue/test-utils')
  it('renders titles as text and covers through the image proxy', () => {
    const cards = [
      { permlink: 'a', title: '<img src=x onerror=alert(1)>', url: '/@actifit.social/a', image: 'https://usermedia.actifit.io/A', created: Date.parse('2026-10-16T08:00:00Z'), excerpt: 'Ex', minutes: 2 },
      { permlink: 'b', title: 'Second', url: '/@actifit.social/b', image: '', created: Date.parse('2026-10-09T08:00:00Z'), excerpt: 'Ex2', minutes: 1 }
    ]
    const w = shallowMount(BlogPage, {
      data: () => ({ cards, cursor: null, hasMore: false, failed: false, loading: false }),
      mocks: { $t: (k, p) => k + (p ? JSON.stringify(p) : ''), $i18n: { locale: 'en' } },
      stubs: { NavbarBrand: true, Footer: true, 'nuxt-link': { template: '<a><slot /></a>' } }
    })
    expect(w.html()).not.toContain('<img src=x')
    expect(w.find('.blog-featured__title').text()).toBe('<img src=x onerror=alert(1)>')
    expect(w.find('.blog-featured__media img').attributes('src')).toBe('https://images.hive.blog/1200x0/https://usermedia.actifit.io/A')
    expect(w.find('.blog-featured__media img').attributes('alt')).toBe('')
    expect(w.findAll('.blog-card')).toHaveLength(1)
    expect(w.find('.blog-meta').text()).toBe('October 16, 2026 · Blog_Read_Time{"n":2}')
  })
})
