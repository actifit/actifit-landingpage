// Search boxes and the login name: a key or password pasted there is not sent anywhere.
import axios from 'axios'
import UserMenu from '@/components/UserMenu.vue'
import SearchPage from '@/pages/search.vue'
import CustomTextEditor from '@/components/CustomTextEditor.vue'
import AuthPage from '@/pages/auth.vue'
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

describe('names after an @ in the editor', () => {
  const lookup = async (searchQuery) => {
    axios.get.mockReset().mockResolvedValue({ data: { input_type: 'invalid_input' } })
    const vm = { latestFetchId: 0, searchQuery, mentionList: ['old'] }
    await CustomTextEditor.methods.fetchMentions.call(vm)
    return vm
  }
  it.each([...KEYS, 'k3x9'.repeat(12)])('%s is not looked up', async (key) => {
    expect((await lookup(key)).mentionList).toEqual([])
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('a name is', async () => {
    await lookup('alice')
    expect(axios.get.mock.calls[0][0]).toContain('/hafbe-api/input-type/alice%25')
  })
})

describe('the sign-in return page', () => {
  const open = async (query, me) => {
    const vm = { $route: { query }, $router: { push: jest.fn(), replace: jest.fn() }, $store: { dispatch: jest.fn() }, $steemconnect: { setAccessToken: jest.fn(), me } }
    await AuthPage.mounted.call(vm)
    expect(vm.$router.push).not.toHaveBeenCalled()
    return vm.$router.replace.mock.calls
  }
  it('leaves without keeping its address in the history', async () => {
    expect(await open({}, jest.fn())).toEqual([['/login']])
    expect(await open({ access_token: 't' }, (cb) => cb(new Error('no')))).toEqual([['/login']])
    expect(await open({ access_token: 't' }, (cb) => cb(null, {}))).toEqual([['/']])
    localStorage.removeItem('access_token')
  })
  it('the token goes to HiveSigner only', () => {
    const Vue = require('vue')
    require('~/plugins/vue-steemconnect')
    expect((Vue.default || Vue).SteemConnect().options.baseURL).toBe('https://hivesigner.com')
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
