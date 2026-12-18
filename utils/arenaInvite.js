/**
 * "Join me in this challenge" invites (Arena). A logged-in athlete shares a link
 * to a challenge that carries their account as the referrer:
 *
 *   https://actifit.io/arena/<id>?referrer=<user>&utm_source=<channel>
 *     &utm_medium=social&utm_campaign=arena_invite&utm_content=<id>
 *
 * A visitor without an account who opens it is offered signup with that referrer
 * and, once the account exists, a button back to the challenge. The Android and
 * iOS apps build the same link (utm_source=android / ios).
 *
 * Everything here is pure so it is unit-tested without a DOM.
 */

export const INVITE_BASE = 'https://actifit.io/arena/'
export const INVITE_CAMPAIGN = 'arena_invite'

// Where an invite can be sent from the page; `url` builds the channel's share link.
export const INVITE_CHANNELS = [
  { key: 'x', label: 'X', icon: 'fab fa-x-twitter', url: (link, text) => 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(link) },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'fab fa-whatsapp', url: (link, text) => 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + link) },
  { key: 'telegram', label: 'Telegram', icon: 'fab fa-telegram-plane', url: (link, text) => 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text) },
  { key: 'facebook', label: 'Facebook', icon: 'fab fa-facebook-f', url: link => 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link) }
]

// Challenge ids are slugs, optionally a round: "hold-strong@2026-01-04".
const CHALLENGE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}(@[0-9]{4}-[0-9]{2}-[0-9]{2})?$/
// Hive account names: 3-16 chars in all; each dot-separated part at least 3 chars,
// starting with a letter, ending with a letter or digit, no '--' (Hive's own rules).
const HIVE_PART_RE = /^[a-z][a-z0-9-]+[a-z0-9]$/
function isHiveName (name) {
  return name.length >= 3 && name.length <= 16 &&
    name.split('.').every(p => HIVE_PART_RE.test(p) && !p.includes('--'))
}
const CHANNEL_RE = /^[a-z0-9_]{1,24}$/

export function isChallengeId (id) {
  return typeof id === 'string' && CHALLENGE_ID_RE.test(id)
}

/** A referrer from a link, or '' when it is not a well-formed Hive account name. */
export function cleanReferrer (raw) {
  const name = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return isHiveName(name) ? name : ''
}

// a signup promo code as the bot accepts it (signup_with_keys.js PROMO_RE), else ''
export function cleanPromo (raw) {
  const code = typeof raw === 'string' ? raw.trim() : ''
  return /^[A-Za-z0-9_-]{1,64}$/.test(code) ? code : ''
}

/**
 * The invite link for a challenge, shared by `sharer` over `channel` (copy, x,
 * whatsapp, telegram, facebook, native, android, ios). '' when either the id or
 * the sharer is not valid, so the page never offers a broken link.
 */
export function buildInviteUrl (challengeId, sharer, channel) {
  const ref = cleanReferrer(sharer)
  if (!isChallengeId(challengeId) || !ref) return ''
  const source = CHANNEL_RE.test(channel || '') ? channel : 'copy'
  return INVITE_BASE + encodeURIComponent(challengeId) +
    '?referrer=' + ref +
    '&utm_source=' + source +
    '&utm_medium=social' +
    '&utm_campaign=' + INVITE_CAMPAIGN +
    '&utm_content=' + encodeURIComponent(challengeId)
}

/** The page path a signup should return to, from ?redirect: only /arena/<id>, else ''. */
export function arenaReturnPath (raw) {
  if (typeof raw !== 'string') return ''
  const m = /^\/arena\/([^/?#]+)$/.exec(raw)
  if (!m) return ''
  let id
  try { id = decodeURIComponent(m[1]) } catch (e) { return '' }
  return isChallengeId(id) ? '/arena/' + id : ''
}

/**
 * The signup link offered to an invited visitor: keeps the referrer, the campaign promo code
 * (an ad's link to the challenge) and the way back.
 */
export function inviteSignupPath (challengeId, referrer, promo) {
  const code = cleanPromo(promo)
  const promoPart = code ? 'promo=' + encodeURIComponent(code) : ''
  if (!isChallengeId(challengeId)) return '/signup' + (promoPart ? '?' + promoPart : '')
  const ref = cleanReferrer(referrer)
  return '/signup?' + (ref ? 'referrer=' + ref + '&' : '') + (promoPart ? promoPart + '&' : '') +
    'redirect=' + encodeURIComponent('/arena/' + challengeId)
}

// The referrer of the last invite this browser opened, kept for 30 days so a visitor
// who signs up later, from another page, still counts as that athlete's referral.
// An explicit ?referrer on the signup link always wins.
export const REFERRER_KEY = 'actifit_invite_referrer'
export const REFERRER_TTL_MS = 30 * 24 * 60 * 60 * 1000

export function rememberReferrer (name, nowMs = Date.now()) {
  const ref = cleanReferrer(name)
  if (!ref) return
  try { localStorage.setItem(REFERRER_KEY, JSON.stringify({ name: ref, until: nowMs + REFERRER_TTL_MS })) } catch (e) { /* no storage: the link still carries it */ }
}

/** Forgets it once an account was made, so a second signup in this browser is not credited too. */
export function forgetReferrer () {
  try { localStorage.removeItem(REFERRER_KEY) } catch (e) { /* nothing stored */ }
}

export function rememberedReferrer (nowMs = Date.now()) {
  let saved = null
  try { saved = JSON.parse(localStorage.getItem(REFERRER_KEY) || 'null') } catch (e) { saved = null }
  if (!saved || typeof saved !== 'object' || !(Number(saved.until) > nowMs)) return ''
  return cleanReferrer(saved.name)
}
