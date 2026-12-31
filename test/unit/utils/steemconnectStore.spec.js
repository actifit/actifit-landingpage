// The login state every page reads ('steemconnect/...'): restored on page load, refreshed, and ended,
// for each way to log in.
import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import Vuex from 'vuex'
import steemconnectStore from '~/utils/steemconnectStore'
import { hiveSignerLink } from '~/utils/hiveSignerLink'

Vue.use(Vuex)
const ROOT = path.resolve(__dirname, '../../..')
const SESSION = ['access_token', 'std_login', 'std_login_name', 'acti_login_method', '3s_access_token']
const ACCOUNT = { name: 'alice' }
const create = () => new Vuex.Store({ modules: { steemconnect: steemconnectStore } })
const session = (method) => {
  const values = { access_token: 'jwt', std_login: 'true', std_login_name: 'alice', acti_login_method: method, '3s_access_token': 'v' }
  for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value)
}
const answer = (body, status = 200) => { global.fetch = jest.fn(async () => ({ status, json: async () => body })) }
const settled = (promise) => Promise.race([promise.then(() => 'done', () => 'rejected'), new Promise((resolve) => setTimeout(resolve, 20, 'pending'))])
const shown = (store) => ['user', 'stdLogin', 'accessToken'].map((name) => store.getters['steemconnect/' + name])
const kept = () => SESSION.filter((key) => localStorage.getItem(key) !== null)

beforeEach(() => {
  localStorage.clear()
  process.env.actiAppUrl = 'https://api.test/'
  jest.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => { delete global.fetch; jest.restoreAllMocks() })

describe.each([
  ['Keychain', 'keychain', 'getAccountData', { HIVE: ACCOUNT }],
  ['HiveAuth', 'hiveauth', 'fetchUserData', { success: true, userdata: ACCOUNT }],
  ['posting key', '', 'fetchUserData', { success: true, userdata: ACCOUNT }]
])('%s', (_name, method, route, body) => {
  it.each(['login', 'refreshUser'])('%s loads the account', async (action) => {
    session(method)
    localStorage.setItem('cur_bchain', 'HIVE')
    answer(body)
    const store = create()
    expect(await settled(store.dispatch('steemconnect/' + action))).toBe('done')
    expect(shown(store)).toEqual([{ account: ACCOUNT }, true, action === 'login' ? 'jwt' : null])
    const [url, options] = global.fetch.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/${route}/?user=alice&bchain=HIVE`)
    // only fetchUserData is given the token
    expect(options ? options.headers.get('x-acti-token') : null).toBe(method === 'keychain' ? null : 'Bearer jwt')
  })

  it('a second login asks nothing: the account is already there', async () => {
    session(method)
    answer(body)
    const store = create()
    store.commit('steemconnect/login', { account: ACCOUNT })
    expect(await settled(store.dispatch('steemconnect/login'))).toBe('done')
    expect(global.fetch).not.toHaveBeenCalled()
    expect(store.getters['steemconnect/stdLogin']).toBe('true')
  })

  it('logout clears the account and the browser', async () => {
    session(method)
    answer(body)
    const store = create()
    await store.dispatch('steemconnect/login')
    await store.dispatch('steemconnect/logout')
    expect(shown(store)).toEqual([null, false, null])
    expect(kept()).toEqual([])
  })

  it('a failed request keeps the session', async () => {
    session(method)
    global.fetch = jest.fn(async () => { throw new Error('offline') })
    const store = create()
    expect(await settled(store.dispatch('steemconnect/login'))).toBe('pending')
    expect(shown(store)).toEqual([null, false, null])
    expect(kept()).toEqual(SESSION)
  })
})

describe.each(['hiveauth', ''])('a session the server refuses (%j)', (method) => {
  it.each([['login', 'rejected'], ['refreshUser', 'done']])('%s ends it', async (action, outcome) => {
    session(method)
    answer({ success: false, error: 'Token is not valid' })
    const store = create()
    store.commit('steemconnect/setAccessToken', 'jwt')
    expect(await settled(store.dispatch('steemconnect/' + action))).toBe(outcome)
    expect(shown(store)).toEqual([null, false, null])
    expect(kept()).toEqual([])
  })

  it('a server error (5xx) on page load keeps it', async () => {
    session(method)
    answer({ success: false }, 503)
    expect(await settled(create().dispatch('steemconnect/login'))).toBe('rejected')
    expect(kept()).toEqual(SESSION)
  })
})

it('Keychain: no account data is no reason to log out', async () => {
  session('keychain')
  answer({})
  const store = create()
  expect(await settled(store.dispatch('steemconnect/login'))).toBe('done')
  await store.dispatch('steemconnect/refreshUser')
  expect(shown(store)).toEqual([null, false, null])
  expect(kept()).toEqual(SESSION)
})

it('without a session nothing is asked; a token on its own is dropped', async () => {
  global.fetch = jest.fn()
  for (const token of [null, 'left over']) {
    if (token) localStorage.setItem('access_token', token)
    const store = create()
    expect(await settled(store.dispatch('steemconnect/login'))).toBe('pending')
    await store.dispatch('steemconnect/refreshUser')
    expect(shown(store)).toEqual([null, false, null])
    expect(kept()).toEqual([])
  }
  expect(global.fetch).not.toHaveBeenCalled()
})

it('hiveSignerLink: the address of one operation to sign', () => {
  expect(hiveSignerLink('transfer', { from: 'alice', amount: '1.000 HIVE', memo: 'a&b=c', auto_return: true }, 'https://site.test/@alice/wallet?op=power%20up&status=success'))
    .toBe('https://hivesigner.com/sign/transfer?from=alice&amount=1.000%20HIVE&memo=a%26b%3Dc&auto_return=true&redirect_uri=https%3A%2F%2Fsite.test%2F%40alice%2Fwallet%3Fop%3Dpower%2520up%26status%3Dsuccess')
  expect(hiveSignerLink('transfer', { from: 'alice' })).toBe('https://hivesigner.com/sign/transfer?from=alice')
})

it('no page uses the old client, and the packages are gone', () => {
  const files = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const name = `${dir}/${e.name}`
    return e.isDirectory() ? files(name) : /\.(vue|js)$/.test(name) ? [name] : []
  })
  const sources = ['components', 'layouts', 'middleware', 'mixins', 'pages', 'plugins', 'store', 'utils'].filter((d) => fs.existsSync(path.join(ROOT, d))).flatMap(files)
  expect(sources.length).toBeGreaterThan(100)
  const old = /\$steemconnect|SteemConnect\(|SteemConnectStore|vue-steemconnect|scRedirectUrl/
  expect(sources.concat('nuxt.config.js').filter((f) => old.test(fs.readFileSync(path.join(ROOT, f), 'utf8')))).toEqual([])
  for (const f of ['package.json', 'package-lock.json']) expect(fs.readFileSync(path.join(ROOT, f), 'utf8')).not.toMatch(/steemconnect|sc2-sdk/)
  expect(fs.readdirSync(path.join(ROOT, 'patches')).join()).not.toMatch(/steemconnect/)
})
