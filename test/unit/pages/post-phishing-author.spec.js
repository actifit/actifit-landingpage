// A post by an account on @hiveio's phishing blacklist: the server render leaves out its
// text (the bait, before the page's own warning loads) and its description and image
// (which would show in share previews). Other posts render as before.
jest.mock('dsteem', () => ({ Client: jest.fn() }))
jest.mock('@hiveio/dhive', () => ({ Client: jest.fn() }))

import PostPage from '~/pages/_username/_permlink/index.vue'
import hive from '@hiveio/hive-js'

const POST = (author) => ({
  author, permlink: 'p', title: 'Free HIVE', parent_author: '',
  body: 'Claim now at [the claim page](https://phish.example/claim)',
  json_metadata: JSON.stringify({ image: ['https://img.example/banner.png'] }),
})

const render = async (author, flagged) => {
  jest.spyOn(hive.api, 'setOptions').mockImplementation(() => {})
  jest.spyOn(hive.api, 'getContentAsync').mockResolvedValue(POST(author))
  globalThis.__actifitIsPhishingAccount = jest.fn(async (name) => flagged.includes(name))
  const ssrContext = {}
  const prev = process.server
  process.server = true
  try {
    const result = await PostPage.asyncData({ params: { username: '@' + author, permlink: 'p' }, app: {}, error: jest.fn(), ssrContext })
    return { result, ssrContext }
  } finally { process.server = prev }
}

afterEach(() => { jest.restoreAllMocks(); delete globalThis.__actifitIsPhishingAccount })

describe('post page server render and phishing authors', () => {
  it('leaves out a listed author\'s text, description and image', async () => {
    const { result, ssrContext } = await render('hive.airdrop', ['hive.airdrop'])
    expect(globalThis.__actifitIsPhishingAccount).toHaveBeenCalledWith('hive.airdrop')
    expect(ssrContext.actifitPostHtml).toBeUndefined()
    expect(result.ssrArticle).toBeUndefined()
    expect(result.desc).toBe('')
    expect(result.postImg).toBeUndefined()
    expect(result.pageTitle).toBe('Post by @hive.airdrop')
  })
  it('renders other authors as before', async () => {
    const { result, ssrContext } = await render('actifit', ['hive.airdrop'])
    expect(ssrContext.actifitPostHtml).toContain('Claim now')
    expect(result.ssrArticle).toEqual({ title: 'Free HIVE', author: 'actifit' })
    expect(result.desc).toContain('Claim now')
    expect(result.postImg).toBe('https://img.example/banner.png')
  })
  it('renders as before when the check is not available (fail open)', async () => {
    jest.spyOn(hive.api, 'setOptions').mockImplementation(() => {})
    jest.spyOn(hive.api, 'getContentAsync').mockResolvedValue(POST('hive.airdrop'))
    const ssrContext = {}
    process.server = true
    try {
      await PostPage.asyncData({ params: { username: '@hive.airdrop', permlink: 'p' }, app: {}, error: jest.fn(), ssrContext })
    } finally { process.server = false }
    expect(ssrContext.actifitPostHtml).toContain('Claim now')
  })
})
