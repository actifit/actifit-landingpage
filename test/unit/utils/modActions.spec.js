// Moderator actions are approved one by one with Hive Keychain (utils/modActions.js).
import fs from 'fs'
import path from 'path'
import { runModAction, keychainSigner, MOD_ENABLED_ACTIONS, KEYCHAIN_MISSING } from '~/utils/modActions'

const ROOT = path.join(__dirname, '../../..')
const API = 'https://api.example/'
const reply = (body) => Promise.resolve({ json: () => Promise.resolve(body) })
afterEach(() => { delete global.fetch; delete window.hive_keychain })

describe('runModAction', () => {
  const fields = { targetAction: 'ban', banuser: 'bob', ban_length: '10', ban_reason: 'spam' }

  it('asks for a challenge, signs its message, then sends only the nonce and signature', async () => {
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: 'n1', message: 'Moderator action on actifit.io\n...' }))
      .mockReturnValueOnce(reply({ status: 'success' }))
    const sign = jest.fn(async () => ({ signature: 'sig1' }))
    const out = await runModAction({ apiUrl: API, token: 'tok', fields, sign, canSign: () => true })
    expect(out).toBe('success')
    expect(sign).toHaveBeenCalledWith('Moderator action on actifit.io\n...')
    const [u1, o1] = global.fetch.mock.calls[0]
    expect(u1).toBe(API + 'modActionChallenge')
    expect(JSON.parse(o1.body)).toEqual(fields)
    expect(o1.headers['x-acti-token']).toBe('Bearer tok')
    const [u2, o2] = global.fetch.mock.calls[1]
    expect(u2).toBe(API + 'modAction')
    expect(JSON.parse(o2.body)).toEqual({ nonce: 'n1', signature: 'sig1' })
  })

  it('stops before the action when the moderator declines, showing Keychain\'s reason', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(reply({ success: true, nonce: 'n1', message: 'm' }))
    const out = await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ error: 'Key not found' }), canSign: () => true })
    expect(out).toBe('Key not found')
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('without Keychain, asks the server nothing', async () => {
    global.fetch = jest.fn()
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ signature: 's' }) })).toBe(KEYCHAIN_MISSING)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('shows the server error from either step', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(reply({ error: 'Enter a ban reason' }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ signature: 's' }), canSign: () => true })).toBe('Enter a ban reason')
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: 'n', message: 'm' }))
      .mockReturnValueOnce(reply({ error: 'This approval expired. Please try again.' }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ signature: 's' }), canSign: () => true })).toBe('This approval expired. Please try again.')
  })

  it('an expired login reply ({ success: false, message }) is not shown as success', async () => {
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: 'n', message: 'm' }))
      .mockReturnValueOnce(reply({ success: false, message: 'Token is not valid' }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ signature: 's' }), canSign: () => true })).toBe('Token is not valid')
  })

  it('a non-JSON or rate-limited reply gives a clear message', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(Promise.resolve({ status: 404, json: () => Promise.reject(new Error('not json')) }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ signature: 's' }), canSign: () => true })).toBe('Please try again shortly.')
    global.fetch = jest.fn().mockReturnValueOnce(Promise.resolve({ status: 429, json: () => Promise.reject(new Error('text')) }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => ({ signature: 's' }), canSign: () => true })).toMatch(/Too many moderator actions/)
  })

  it('never sends actions that are still off (reward votes, free signup links)', async () => {
    global.fetch = jest.fn()
    for (const a of ['reward', 'freesignup', 'other']) {
      expect(await runModAction({ apiUrl: API, token: 't', fields: { targetAction: a }, sign: async () => ({ signature: 's' }), canSign: () => true })).toBe('This action is not available yet.')
    }
    expect(global.fetch).not.toHaveBeenCalled()
    expect(MOD_ENABLED_ACTIONS).toEqual(['ban', 'unban', 'verifynewbie'])
  })
})

describe('keychainSigner', () => {
  it('signs with the active key and returns the signature', async () => {
    window.hive_keychain = { requestSignBuffer: jest.fn((a, m, k, cb) => cb({ success: true, result: 'abc' })) }
    expect(await keychainSigner('alice')('msg')).toEqual({ signature: 'abc' })
    expect(window.hive_keychain.requestSignBuffer.mock.calls[0].slice(0, 3)).toEqual(['alice', 'msg', 'Active'])
  })
  it('returns an error without Keychain, when declined, or when Keychain never answers', async () => {
    expect(await keychainSigner('alice')('msg')).toEqual({ error: KEYCHAIN_MISSING })
    window.hive_keychain = { requestSignBuffer: jest.fn((a, m, k, cb) => cb({ success: false, message: 'Request was canceled by the user.' })) }
    expect(await keychainSigner('alice')('msg')).toEqual({ error: 'Request was canceled by the user.' })
    window.hive_keychain = { requestSignBuffer: jest.fn() }
    expect((await keychainSigner('alice', 10)('msg')).error).toMatch(/did not answer/)
  })
})

describe('mods-access page', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/mods-access.vue'), 'utf8')
  it('runs actions through runModAction with Keychain, never a plain POST to /modAction', () => {
    expect(src).toMatch(/runModAction\(\{/)
    expect(src).toMatch(/keychainSigner\(this\.user\.account\.name\)/)
    expect(src).not.toMatch(/actiAppUrl \+ 'modAction'/)
  })
  it('disables the action buttons while an approval is pending', () => {
    expect(src.match(/:disabled="actionInProgress" v-on:click="processAction\(/g)).toHaveLength(3)
  })
  it('hides the reward vote and free signup forms', () => {
    expect(src).not.toMatch(/processAction\('reward'\)/)
    expect(src).not.toMatch(/processAction\('freesignup'\)/)
  })
})
