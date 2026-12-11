/**
 * Moderator actions, each approved with Hive Keychain (actifit-bot mod_actions.js).
 *
 * 1. POST /modActionChallenge with the action's fields (login session). The server checks
 *    them and answers with a single-use message that spells the action out.
 * 2. The moderator signs that message in Keychain with their ACTIVE key (posting keys are
 *    shared with many Hive apps, so they are not enough for moderator actions).
 * 3. POST /modAction with { nonce, signature } only. The server runs the action it stored.
 *
 * Reward votes and free signup links stay off server side until they get their own limits.
 */
export const MOD_ENABLED_ACTIONS = ['ban', 'unban', 'verifynewbie']

/*
 * NEVER sign text just because the server sent it. Keychain signs RAW BYTES when the text
 * parses as {"type":"Buffer","data":[...]}, so a hostile or compromised API could get an
 * active-key signature on a real Hive transaction (a transfer, a power-down). The page
 * therefore builds the message itself from what the moderator typed, exactly as the bot
 * does (actifit-bot mod_actions.js normalizeAction + actionMessage), and signs only if the
 * server's message is that same text.
 */
const cleanAccount = (v) => String(v || '').trim().replace(/^@/, '').toLowerCase()
const SIGNED_FIELDS = {
  ban: (f) => ({ user: cleanAccount(f.banuser), ban_length: String(f.ban_length || '').trim(), ban_reason: String(f.ban_reason || '').trim().replace(/\s+/gu, ' ') }),
  unban: (f) => ({ user: cleanAccount(f.unbanuser) }),
  verifynewbie: (f) => ({ user: cleanAccount(f.account), verif_link: String(f.verif_link || '').trim() })
}

// The exact text the moderator approves, or null if the action/nonce is not one we sign.
const ONE_LINE = (v) => !/[\p{C}\p{Zl}\p{Zp}]/u.test(v)
export function expectedMessage (moderator, nonce, fields) {
  const action = fields && fields.targetAction
  if (typeof action !== 'string' || !Object.prototype.hasOwnProperty.call(SIGNED_FIELDS, action)) return null
  if (typeof nonce !== 'string' || !/^[0-9a-f]{64}$/.test(nonce)) return null
  const params = SIGNED_FIELDS[action](fields)
  // the same limits as the bot: never build a message from values it would refuse
  if (!/^[a-z][a-z0-9.-]{2,15}$/.test(params.user)) return null
  if (!Object.values(params).every((v) => ONE_LINE(v))) return null
  const lines = ['Moderator action on actifit.io', 'moderator: ' + moderator, 'action: ' + fields.targetAction]
  for (const key of Object.keys(params).sort()) lines.push(key + ': ' + params[key])
  lines.push('nonce: ' + nonce)
  return lines.join('\n')
}

export const KEYCHAIN_MISSING = 'Hive Keychain with your active key is required for moderator actions.'
// the server's approval expires after 3 minutes, so there is no point waiting longer
const SIGN_TIMEOUT_MS = 3 * 60 * 1000

export const keychainAvailable = () => typeof window !== 'undefined' && !!window.hive_keychain

// Asks Keychain to sign `message` with `account`'s active key. Resolves to
// { signature } or { error } (Keychain's own message when it gives one).
export function keychainSigner (account, timeoutMs = SIGN_TIMEOUT_MS) {
  return (message) => new Promise((resolve) => {
    if (!keychainAvailable()) { resolve({ error: KEYCHAIN_MISSING }); return }
    const timer = setTimeout(() => resolve({ error: 'Hive Keychain did not answer. Please try again.' }), timeoutMs)
    window.hive_keychain.requestSignBuffer(account, message, 'Active', (response) => {
      clearTimeout(timer)
      if (response && response.success === true && response.result) resolve({ signature: response.result })
      else resolve({ error: (response && response.message) || 'The action was not approved in Hive Keychain.' })
    })
  })
}

async function postJson (url, token, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-acti-token': 'Bearer ' + token },
    body: JSON.stringify(body)
  })
  if (res.status === 429) return { error: 'Too many moderator actions from this connection. Please wait a few minutes.' }
  const json = await res.json().catch(() => null)
  return json || { error: 'Please try again shortly.' }
}

/**
 * Runs one moderator action. Returns the text to show under its form.
 * @param {object} o
 * @param {string} o.apiUrl     the bot API base, ending in '/'
 * @param {string} o.token      the login session token
 * @param {string} o.moderator  the logged-in moderator (the account that signs)
 * @param {object} o.fields     targetAction plus the action's fields
 * @param {(message) => Promise<{signature}|{error}>} o.sign
 * @param {() => boolean} [o.canSign]  checked before asking the server for a challenge
 */
export async function runModAction ({ apiUrl, token, moderator, fields, sign, canSign = keychainAvailable }) {
  if (!MOD_ENABLED_ACTIONS.includes(fields && fields.targetAction)) return 'This action is not available yet.'
  if (!canSign()) return KEYCHAIN_MISSING
  const challenge = await postJson(apiUrl + 'modActionChallenge', token, fields)
  if (challenge.error || !challenge.nonce || !challenge.message) return String(challenge.error || challenge.message || 'Please try again shortly.')
  const expected = expectedMessage(moderator, challenge.nonce, fields)
  if (!expected || challenge.message !== expected) return 'The server asked to approve something other than this action, so nothing was signed.'
  const signed = (await sign(expected)) || {}
  if (!signed.signature) return String(signed.error || 'The action was not approved in Hive Keychain.')
  const outcome = await postJson(apiUrl + 'modAction', token, { nonce: challenge.nonce, signature: signed.signature })
  // only a { status } reply means the action ran: an expired login answers
  // { success: false, message } without an error field
  if (outcome.error || !outcome.status) return String(outcome.error || outcome.message || 'Please try again shortly.')
  return String(outcome.status)
}
