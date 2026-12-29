// Search boxes and the login name: a key or password pasted there is not sent anywhere.
import axios from 'axios'
import UserMenu from '@/components/UserMenu.vue'
import SearchPage from '@/pages/search.vue'
import signedChallengeLogin from '@/mixins/signedChallengeLogin'

jest.mock('axios')

const WIF = '5J' + 'x'.repeat(49)
const KEYS = [WIF, 'P' + WIF, 'ab'.repeat(32)]

describe('site search', () => {
  const search = (searchQuery, searchMode = 'keyword') => {
    const vm = { searchMode, searchQuery, $t: (k) => k, $notify: jest.fn(), $router: { push: jest.fn() }, localePath: (p) => p }
    UserMenu.methods.performSearch.call(vm)
    return vm
  }
  it.each(KEYS)('%s is cleared, not searched', (key) => {
    const vm = search(` ${key} `, 'ai')
    expect(vm.$router.push).not.toHaveBeenCalled()
    expect(vm.searchQuery).toBe('')
    expect(vm.$notify).toHaveBeenCalledWith(expect.objectContaining({ group: 'key-text', text: 'key_in_text' }))
  })
  it('a normal search goes on', () => {
    expect(search(' morning run ').$router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'morning run', mode: 'keyword' } })
  })
})

describe('search page opened with a query', () => {
  const page = (q) => {
    const vm = { $route: { query: { q } }, posts: ['old'], searchQuery: '' }
    for (const [name, fn] of Object.entries(SearchPage.methods)) vm[name] = fn.bind(vm)
    return vm
  }
  beforeEach(() => axios.get.mockReset().mockResolvedValue({ data: [] }))

  it.each([...KEYS, undefined])('%s is not sent', async (q) => {
    const vm = page(q)
    await SearchPage.created.call(vm)
    SearchPage.watch['$route.query.q'].call(vm, q)
    expect(axios.get).not.toHaveBeenCalled()
    expect(vm.posts).toEqual([])
  })
  it('the title (which Google Analytics reads) does not hold the words', () => {
    expect(SearchPage.head.call({ searchQuery: 'my words' }).title).toBe('Search Results - Actifit.io')
  })
  it('a normal one is', async () => {
    const vm = page('run')
    await SearchPage.created.call(vm)
    expect(axios.get.mock.calls[0][1]).toEqual({ params: { q: 'run' } })
  })
})

describe('login name', () => {
  const vm = () => {
    const v = { error_proceeding: false, error_msg: '', login_in_progress: true, $t: (k) => k }
    for (const [name, fn] of Object.entries(signedChallengeLogin.methods)) v[name] = fn.bind(v)
    return v
  }
  afterEach(() => { delete global.fetch })

  it.each([...KEYS, ...KEYS.map((k) => k.toLowerCase()), 'two words', ''])('%s never leaves the browser', async (name) => {
    global.fetch = jest.fn()
    for (const call of [(v) => v.requestLoginChallenge(name), (v) => v.assertPostingOnlyKey(name, WIF)]) {
      const v = vm()
      expect(await call(v)).toBeFalsy()
      expect([v.error_proceeding, v.error_msg, v.login_in_progress]).toEqual([true, 'invalid_account_name', false])
    }
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it('an account name is asked for', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }))
    await vm().requestLoginChallenge('my-name.two')
    expect(global.fetch).toHaveBeenCalled()
  })
})
