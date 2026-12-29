// Nothing that holds a private key or a generated password is signed, whichever way the user logged
// in: Keychain, HiveAuth, a typed key (hive-js, blurtjs) or HiveSigner.
import Vue from 'vue'
import hive from '@hiveio/hive-js'
import blurt from '@blurtfoundation/blurtjs'
import { guardKeyText } from '~/utils/hiveSignerGuard'
import plugin from '~/plugins/hive-signer-guard'

const WIF = '5J' + 'x'.repeat(49)
const badOps = [['comment', { author: 'alice', body: `hello\n${WIF}` }]]
const goodOps = [['comment', { author: 'alice', body: 'hello' }]]
const tick = () => new Promise((r) => setTimeout(r, 0))

const has = jest.fn(async () => ({ cmd: 'sign_ack' }))
const signer = jest.fn(async () => ({ result: { id: 't' } }))
const sends = {}
const keychain = {}
for (const m of ['requestPost', 'requestCustomJson', 'requestTransfer', 'requestBroadcast', 'requestSignBuffer']) keychain[m] = jest.fn()
const originals = { ...keychain }

beforeAll(() => {
  Vue.prototype.$HAS = { broadcast: has }
  Vue.prototype.$steemconnect = { broadcast: signer }
  window.hive_keychain = keychain
  for (const [name, chain] of [['hive', hive], ['blurt', blurt]]) {
    sends[name] = jest.fn((tx, keys, cb) => cb && cb(null, { id: 't' }))
    chain.broadcast.send = sends[name]
  }
  Vue.notify = jest.fn()
  plugin({ app: { i18n: { t: (k) => k } } })
})
beforeEach(() => { jest.clearAllMocks(); localStorage.removeItem('cur_bchain') })
const toldOnce = () => expect(Vue.notify.mock.calls).toEqual([[{ group: 'key-text', text: 'key_in_text', duration: 10000 }]])

describe.each([['hive', hive], ['blurt', blurt]])('typed key, %s', (name, chain) => {
  // the site calls the library's own helpers, which go through `send`
  const calls = {
    commentAsync: (body) => chain.broadcast.commentAsync(WIF, '', 'tag', 'alice', 'p', 'title', body, '{}'),
    customJsonAsync: (body) => chain.broadcast.customJsonAsync(WIF, [], ['alice'], 'x', JSON.stringify({ body })),
    transferAsync: (body) => chain.broadcast.transferAsync(WIF, 'alice', 'bob', '1.000 HIVE', body),
    sendAsync: (body) => chain.broadcast.sendAsync({ operations: [['comment', { body }]], extensions: [] }, { posting: WIF })
  }
  it.each(Object.keys(calls))('%s', async (call) => {
    await expect(calls[call](`a ${WIF}`)).rejects.toThrow('key_in_text')
    expect(sends[name]).not.toHaveBeenCalled()
    toldOnce()
    // the signing key itself is an argument, not part of what is published
    await expect(calls[call]('hello')).resolves.toEqual({ id: 't' })
    expect(sends[name]).toHaveBeenCalledTimes(1)
  })
  it('a call with a callback is answered with the error', async () => {
    const cb = jest.fn()
    chain.broadcast.send({ operations: badOps }, { posting: WIF }, cb)
    await tick()
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ message: 'key_in_text' }), null)
    expect(sends[name]).not.toHaveBeenCalled()
  })
})

it.each([['hive', hive], ['blurt', blurt]])('%s: a password change goes out although the profile already holds a key; other text does not', async (name, chain) => {
  const auth = { weight_threshold: 1, account_auths: [], key_auths: [] }
  await chain.broadcast.accountUpdateAsync(WIF, 'alice', auth, auth, auth, 'STM1', JSON.stringify({ about: WIF }), ...(name === 'blurt' ? ['', null] : []))
  const update = ['account_update', { account: 'alice', json_metadata: WIF }]
  chain.broadcast.send({ operations: [update] }, { owner: WIF }, () => {})
  expect(sends[name].mock.calls.map(([tx]) => tx.operations[0][0])).toEqual(['account_update', 'account_update'])
  expect(Vue.notify).not.toHaveBeenCalled()
  for (const ops of [[update, badOps[0]], [['account_update2', { posting_json_metadata: WIF }]]]) {
    chain.broadcast.send({ operations: ops }, { owner: WIF }, () => {})
  }
  expect(sends[name]).toHaveBeenCalledTimes(2)
})

it('the layout shows the message on every page', () => {
  const layout = require('fs').readFileSync(require('path').join(__dirname, '../../../layouts/default.vue'), 'utf8')
  expect(layout).toMatch(/<notifications group="key-text"/)
})

it('HiveSigner', async () => {
  await expect(Vue.prototype.$steemconnect.broadcast(badOps)).rejects.toThrow('key_in_text')
  expect(signer).not.toHaveBeenCalled()
  await Vue.prototype.$steemconnect.broadcast(goodOps)
  expect(signer).toHaveBeenCalledWith(goodOps)
})

it('HiveAuth', async () => {
  expect(await Vue.prototype.$HAS.broadcast({}, 'posting', badOps, () => {})).toEqual({ cmd: 'sign_nack', error: 'key_in_text', message: 'key_in_text' })
  expect(has).not.toHaveBeenCalled()
  expect(await Vue.prototype.$HAS.broadcast({}, 'posting', goodOps, () => {})).toEqual({ cmd: 'sign_ack' })
})

it.each([
  ['requestPost', (t) => ['alice', 'title', t, 'tag', '', '{}', 'p', '']],
  ['requestCustomJson', (t) => ['alice', 'x', 'Posting', JSON.stringify({ t }), 'text']],
  ['requestTransfer', (t) => ['alice', 'bob', '1.000', t, 'HIVE']],
  ['requestBroadcast', (t) => ['alice', [['comment', { body: t }]], 'Posting']]
])('Keychain %s', async (method, args) => {
  const cb = jest.fn()
  window.hive_keychain[method](...args(`a ${WIF}`), cb)
  await tick()
  expect(originals[method]).not.toHaveBeenCalled()
  expect(cb).toHaveBeenCalledWith({ success: false, error: 'key_in_text', message: 'key_in_text', result: {} })
  toldOnce()
  window.hive_keychain[method](...args('hello'), cb)
  expect(originals[method]).toHaveBeenCalledTimes(1)
})

it('Keychain message signing (login) is not looked at', () => {
  window.hive_keychain.requestSignBuffer('alice', WIF, 'Posting', () => {})
  expect(originals.requestSignBuffer).toHaveBeenCalledTimes(1)
})

it('guardKeyText wraps once, and only what exists', () => {
  const target = { send: jest.fn() }
  expect(guardKeyText(target, 'send', (a) => a, () => '')).toBe(true)
  expect(guardKeyText(target, 'send', (a) => a, () => '')).toBe(false)
  expect(guardKeyText(undefined, 'send', (a) => a, () => '')).toBe(false)
  expect(guardKeyText({}, 'send', (a) => a, () => '')).toBe(false)
})
