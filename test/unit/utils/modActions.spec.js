// Moderator actions are approved one by one with Hive Keychain (utils/modActions.js).
import fs from 'fs'
import path from 'path'
import { runModAction, keychainSigner, expectedMessage, fetchFreeSignups, MOD_ENABLED_ACTIONS, KEYCHAIN_MISSING } from '~/utils/modActions'

const ROOT = path.join(__dirname, '../../..')
const API = 'https://api.example/'
const reply = (body) => Promise.resolve({ json: () => Promise.resolve(body) })
afterEach(() => { delete global.fetch; delete window.hive_keychain })

const NONCE = 'ab'.repeat(32)
// what the bot sends for `fields` (actifit-bot mod_actions.js actionMessage)
const BAN_MSG = 'Moderator action on actifit.io\nmoderator: alice\naction: ban\nban_length: 10\nban_reason: spam\nuser: bob\nnonce: ' + NONCE

describe('runModAction', () => {
  const fields = { targetAction: 'ban', banuser: 'bob', ban_length: '10', ban_reason: 'spam' }
  const run = (sign, extra = {}) => runModAction(Object.assign({ apiUrl: API, token: 't', moderator: 'alice', fields, sign, canSign: () => true }, extra))

  it('a refusal as under 18 is said in words, at the challenge and at the action', async () => {
    const AGE = 'Actifit is for users 18 and over.'
    global.fetch = jest.fn(() => reply({ error: 'age_restricted' }))
    expect(await run(async () => ({ signature: 's' }))).toBe(AGE)
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: BAN_MSG }))
      .mockReturnValueOnce(reply({ error: 'age_restricted' }))
    expect(await run(async () => ({ signature: 's' }))).toBe(AGE)
  })

  it('asks for a challenge, signs its message, then sends only the nonce and signature', async () => {
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: BAN_MSG }))
      .mockReturnValueOnce(reply({ status: 'success' }))
    const sign = jest.fn(async () => ({ signature: 'sig1' }))
    const out = await run(sign, { token: 'tok' })
    expect(out).toBe('success')
    expect(sign).toHaveBeenCalledWith(BAN_MSG)
    const [u1, o1] = global.fetch.mock.calls[0]
    expect(u1).toBe(API + 'modActionChallenge')
    expect(JSON.parse(o1.body)).toEqual(fields)
    expect(o1.headers['x-acti-token']).toBe('Bearer tok')
    const [u2, o2] = global.fetch.mock.calls[1]
    expect(u2).toBe(API + 'modAction')
    expect(JSON.parse(o2.body)).toEqual({ nonce: NONCE, signature: 'sig1' })
  })

  it('never signs a message the page did not build itself (hostile or compromised API)', async () => {
    // Keychain signs RAW BYTES for {"type":"Buffer",...}: this would sign a Hive transaction
    const hostile = [
      { nonce: NONCE, message: '{"type":"Buffer","data":[190,234,176,222]}' },
      { nonce: NONCE, message: BAN_MSG.replace('user: bob', 'user: carol') },
      { nonce: NONCE, message: BAN_MSG.replace('action: ban', 'action: unban') },
      { nonce: NONCE, message: BAN_MSG.replace('moderator: alice', 'moderator: mallory') },
      { nonce: 'cd'.repeat(32), message: BAN_MSG },
      { nonce: 'not-hex', message: BAN_MSG.replace(NONCE, 'not-hex') },
      { nonce: NONCE, message: BAN_MSG + '\nextra: line' },
      { nonce: NONCE, message: 'Log in to example.com\nnonce: ' + NONCE }
    ]
    for (const c of hostile) {
      global.fetch = jest.fn().mockReturnValueOnce(reply(Object.assign({ success: true }, c)))
      const sign = jest.fn(async () => ({ signature: 's' }))
      expect(await run(sign)).toMatch(/nothing was signed/)
      expect(sign).not.toHaveBeenCalled()
      expect(global.fetch).toHaveBeenCalledTimes(1)
    }
  })

  it('builds the same text as the bot for typed input (@, case, spaces)', () => {
    expect(expectedMessage('alice', NONCE, { targetAction: 'ban', banuser: ' @Bob ', ban_length: ' 10 ', ban_reason: ' spam   bot ' }))
      .toBe(BAN_MSG.replace('ban_reason: spam', 'ban_reason: spam bot'))
    expect(expectedMessage('alice', NONCE, { targetAction: 'verifynewbie', account: 'New1', verif_link: ' https://x.com/p ' }))
      .toBe('Moderator action on actifit.io\nmoderator: alice\naction: verifynewbie\nuser: new1\nverif_link: https://x.com/p\nnonce: ' + NONCE)
    expect(expectedMessage('alice', NONCE, { targetAction: 'ban', banuser: 'bob', ban_length: '10', ban_reason: 'spam\u3000\u00a0bot' }))
      .toBe(BAN_MSG.replace('ban_reason: spam', 'ban_reason: spam bot'))
    expect(expectedMessage('alice', NONCE, { targetAction: 'reward' })).toBeNull()
    for (const a of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) expect(expectedMessage('alice', NONCE, { targetAction: a, banuser: 'bob' })).toBeNull()
    expect(expectedMessage('alice', NONCE, { targetAction: 'unban', unbanuser: 'bob\nuser: carol' })).toBeNull()
    expect(expectedMessage('alice', NONCE, { targetAction: 'verifynewbie', account: 'new1', verif_link: 'https://x\u2028y' })).toBeNull()
  })

  it('stops before the action when the moderator declines, showing Keychain\'s reason', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: BAN_MSG }))
    const out = await run(async () => ({ error: 'Key not found' }))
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
    expect(await run(async () => ({ signature: 's' }))).toBe('Enter a ban reason')
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: BAN_MSG }))
      .mockReturnValueOnce(reply({ error: 'This approval expired. Please try again.' }))
    expect(await run(async () => ({ signature: 's' }))).toBe('This approval expired. Please try again.')
  })

  it('an expired login reply ({ success: false, message }) is not shown as success', async () => {
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: BAN_MSG }))
      .mockReturnValueOnce(reply({ success: false, message: 'Token is not valid' }))
    expect(await run(async () => ({ signature: 's' }))).toBe('Token is not valid')
  })

  it('a non-JSON or rate-limited reply gives a clear message', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(Promise.resolve({ status: 404, json: () => Promise.reject(new Error('not json')) }))
    expect(await run(async () => ({ signature: 's' }))).toBe('Please try again shortly.')
    global.fetch = jest.fn().mockReturnValueOnce(Promise.resolve({ status: 429, json: () => Promise.reject(new Error('text')) }))
    expect(await run(async () => ({ signature: 's' }))).toMatch(/Too many moderator actions/)
    // the bot's own limit says which one was reached
    global.fetch = jest.fn().mockReturnValueOnce(Promise.resolve({ status: 429, json: () => Promise.resolve({ error: 'You can make up to 3 free signup links a day. Please try again later.' }) }))
    expect(await run(async () => ({ signature: 's' }))).toMatch(/3 free signup links a day/)
  })

  it('never sends actions that are still off (reward votes)', async () => {
    global.fetch = jest.fn()
    for (const a of ['reward', 'other']) {
      expect(await runModAction({ apiUrl: API, token: 't', fields: { targetAction: a }, sign: async () => ({ signature: 's' }), canSign: () => true })).toBe('This action is not available yet.')
    }
    expect(global.fetch).not.toHaveBeenCalled()
    expect(MOD_ENABLED_ACTIONS).toEqual(['ban', 'unban', 'verifynewbie', 'freesignup'])
  })
})

describe('free signup links', () => {
  const fields = { targetAction: 'freesignup', signusername: '@NewGuy', txlink: ' https://x.com/r/1 ' }
  const MSG = 'Moderator action on actifit.io\nmoderator: alice\naction: freesignup\ntxlink: https://x.com/r/1\nuser: newguy\nnonce: ' + NONCE
  const run = () => runModAction({ apiUrl: API, token: 't', moderator: 'alice', fields, sign: async () => ({ signature: 's' }), canSign: () => true })

  it('signs the same text as the bot', () => {
    expect(expectedMessage('alice', NONCE, fields)).toBe(MSG)
    expect(expectedMessage('alice', NONCE, Object.assign({}, fields, { txlink: 'https://x.com/a\nnonce: 1' }))).toBeNull()
  })

  it('shows the new link with its expiry', async () => {
    global.fetch = jest.fn()
      .mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: MSG }))
      .mockReturnValueOnce(reply({ status: 'success', link: 'https://actifit.io/signup?promo=Ab-_12', expires_at: '2026-12-19T10:00:00.000Z' }))
    expect(await run()).toBe('Free signup link (copy it now, it is shown only once; works once, until 2026-12-19 10:00 UTC): https://actifit.io/signup?promo=Ab-_12')
  })

  it('never shows a link to anywhere but the actifit.io signup page', async () => {
    for (const link of ['https://evil.example/signup?promo=x', 'https://actifit.io.evil.example/signup?promo=x', 'javascript:alert(1)', 'https://actifit.io/signup?promo=x&next=//evil']) {
      global.fetch = jest.fn()
        .mockReturnValueOnce(reply({ success: true, nonce: NONCE, message: MSG }))
        .mockReturnValueOnce(reply({ status: 'success', link }))
      const out = await run()
      expect(out).not.toContain(link)
      expect(out).toMatch(/unexpected form/)
    }
  })

  it('lists the moderator\'s own links by the first characters of their codes only', async () => {
    global.fetch = jest.fn().mockReturnValueOnce(reply({ links: [
      { for_user: 'newguy', code_start: 'Ab12', state: 'unused', expires_at: '2026-12-19T10:00:00.000Z' },
      { for_user: 'x', link: 'https://evil.example/', state: 'unused' },
      { for_user: 'y', code_start: '<b>x', state: 'used' },
      { for_user: 'claim it at evil.example', code_start: 'Ef56', state: '<b>', expires_at: 'nope' }
    ] }))
    const out = await fetchFreeSignups({ apiUrl: API, token: 't' })
    expect(global.fetch.mock.calls[0][0]).toBe(API + 'modFreeSignups')
    expect(global.fetch.mock.calls[0][1].headers['x-acti-token']).toBe('Bearer t')
    expect(out).toEqual({ links: [
      { for_user: 'newguy', code_start: 'Ab12', state: 'unused', expires: '2026-12-19 10:00 UTC' },
      { for_user: '', code_start: 'Ef56', state: '', expires: '' }
    ] })
    global.fetch = jest.fn().mockReturnValueOnce(reply({ error: 'Account does not have proper privileges' }))
    expect(await fetchFreeSignups({ apiUrl: API, token: 't' })).toEqual({ error: 'Account does not have proper privileges' })
    global.fetch = jest.fn().mockReturnValueOnce(reply({ error: { html: '<b>x</b>' } }))
    expect(await fetchFreeSignups({ apiUrl: API, token: 't' })).toEqual({ error: 'Please try again shortly.' })
    global.fetch = jest.fn().mockReturnValueOnce(Promise.reject(new Error('offline')))
    expect((await fetchFreeSignups({ apiUrl: API, token: 't' })).error).toBeTruthy()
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
    expect(src.match(/:disabled="actionInProgress" v-on:click="processAction\(/g)).toHaveLength(4)
  })
  it('hides the reward vote form and shows the free signup form', () => {
    expect(src).not.toMatch(/processAction\('reward'\)/)
    expect(src).toMatch(/processAction\('freesignup'\)/)
  })
})
