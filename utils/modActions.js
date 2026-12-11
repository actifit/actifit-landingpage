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

// Asks Keychain to sign `message` with `account`'s active key: the signature, or null.
export function keychainSigner (account) {
  return (message) => new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.hive_keychain) { resolve(null); return }
    window.hive_keychain.requestSignBuffer(account, message, 'Active', (response) => {
      resolve(response && response.success === true ? response.result : null)
    })
  })
}

async function postJson (url, token, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-acti-token': 'Bearer ' + token },
    body: JSON.stringify(body)
  })
  const json = await res.json().catch(() => null)
  return json || { error: 'Please try again shortly.' }
}

/**
 * Runs one moderator action. Returns the text to show under its form.
 * @param {object} o
 * @param {string} o.apiUrl     the bot API base, ending in '/'
 * @param {string} o.token      the login session token
 * @param {object} o.fields     targetAction plus the action's fields
 * @param {(message) => Promise<string|null>} o.sign
 * @param {string} o.declinedText   shown when Keychain is missing or the moderator declines
 */
export async function runModAction ({ apiUrl, token, fields, sign, declinedText }) {
  if (!MOD_ENABLED_ACTIONS.includes(fields && fields.targetAction)) return 'This action is not available yet.'
  const challenge = await postJson(apiUrl + 'modActionChallenge', token, fields)
  if (challenge.error || !challenge.nonce || !challenge.message) return String(challenge.error || challenge.message || 'Please try again shortly.')
  const signature = await sign(challenge.message)
  if (!signature) return declinedText
  const outcome = await postJson(apiUrl + 'modAction', token, { nonce: challenge.nonce, signature })
  if (outcome.error) return String(outcome.error)
  return String(outcome.status || 'success')
}
