// Moderator actions are approved one by one with Hive Keychain (utils/modActions.js).
import fs from 'fs'
import path from 'path'
import { runModAction, keychainSigner, MOD_ENABLED_ACTIONS } from '~/utils/modActions'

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
    const sign = jest.fn(async () => 'sig1')
    const out = await runModAction({ apiUrl: API, token: 'tok', fields, sign, declinedText: 'declined' })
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

  it('stops before the action when Keychain is missing or the moderator declines', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(reply({ success: true, nonce: 'n1', message: 'm' }))
    const out = await runModAction({ apiUrl: API, token: 't', fields, sign: async () => null, declinedText: 'declined' })
    expect(out).toBe('declined')
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('shows the server error from either step', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(reply({ error: 'Enter a ban reason' }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => 's', declinedText: 'd' })).toBe('Enter a ban reason')
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: 'n', message: 'm' }))
      .mockReturnValueOnce(reply({ error: 'This approval expired. Please try again.' }))
    expect(await runModAction({ apiUrl: API, token: 't', fields, sign: async () => 's', declinedText: 'd' })).toBe('This approval expired. Please try again.')
  })

  it('never sends actions that are still off (reward votes, free signup links)', async () => {
    global.fetch = jest.fn()
    for (const a of ['reward', 'freesignup', 'other']) {
      expect(await runModAction({ apiUrl: API, token: 't', fields: { targetAction: a }, sign: async () => 's', declinedText: 'd' })).toBe('This action is not available yet.')
    }
    expect(global.fetch).not.toHaveBeenCalled()
    expect(MOD_ENABLED_ACTIONS).toEqual(['ban', 'unban', 'verifynewbie'])
  })
})

describe('keychainSigner', () => {
  it('signs with the active key and returns the signature', async () => {
    window.hive_keychain = { requestSignBuffer: jest.fn((a, m, k, cb) => cb({ success: true, result: 'abc' })) }
    expect(await keychainSigner('alice')('msg')).toBe('abc')
    expect(window.hive_keychain.requestSignBuffer.mock.calls[0].slice(0, 3)).toEqual(['alice', 'msg', 'Active'])
  })
  it('returns null without Keychain or when the request is declined', async () => {
    expect(await keychainSigner('alice')('msg')).toBeNull()
    window.hive_keychain = { requestSignBuffer: jest.fn((a, m, k, cb) => cb({ success: false })) }
    expect(await keychainSigner('alice')('msg')).toBeNull()
  })
})

describe('mods-access page', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/mods-access.vue'), 'utf8')
  it('runs actions through runModAction with Keychain, never a plain POST to /modAction', () => {
    expect(src).toMatch(/runModAction\(\{/)
    expect(src).toMatch(/keychainSigner\(this\.user\.account\.name\)/)
    expect(src).not.toMatch(/actiAppUrl \+ 'modAction'/)
  })
  it('hides the reward vote and free signup forms', () => {
    expect(src).not.toMatch(/processAction\('reward'\)/)
    expect(src).not.toMatch(/processAction\('freesignup'\)/)
  })
})
