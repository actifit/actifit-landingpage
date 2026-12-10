/**
 * Arena Spotlight on the round page: after a round settles, the bot draws winners
 * among its finishers (GET /arena/spotlight/:roundId) and votes a short thread
 * reply each winner makes from Actifit. A drawn winner who has not posted one yet
 * gets a composer on the round page. Everything here is pure (unit-tested).
 */

import { SHARE_TAGS, shareSeriesId } from './arenaShare'

// The bot counts words of 2+ letters after removing links, mentions, hashtags and
// emoji, and needs at least 5 (more for some scripts); the composer asks for 5 too.
export const SPOTLIGHT_MIN_WORDS = 5

const name = (x) => String((x && typeof x === 'object' ? x.username : x) || '').toLowerCase()

/**
 * Whether `username` is a drawn Spotlight winner still waiting for their vote:
 * the round is in the 'voting' state, they are within the first (W + skipped)
 * names of the published order (a skipped winner's slot moves down the order),
 * and they are neither voted (winners) nor skipped. Order/winners/skipped entries
 * may be usernames or { username } objects.
 */
export function pendingSpotlightWinner (doc, username) {
  const me = name(username)
  if (!me || !doc || doc.state !== 'voting') return false
  const order = Array.isArray(doc.order) ? doc.order.map(name) : []
  const winners = Array.isArray(doc.winners) ? doc.winners.map(name) : []
  const skipped = Array.isArray(doc.skipped) ? doc.skipped.map(name) : []
  const w = Number(doc.winner_rule && doc.winner_rule.winners)
  if (!(w > 0)) return false
  const idx = order.indexOf(me)
  if (idx < 0 || idx >= w + skipped.length) return false
  return !winners.includes(me) && !skipped.includes(me)
}

/** Words of 2+ letters, ignoring links, @mentions, #hashtags and emoji. */
export function spotlightWordCount (text) {
  const clean = String(text || '')
    .replace(/\bhttps?:\/\/\S+/gi, ' ')
    .replace(/(^|\s)[@#]\S+/g, ' ')
  const words = clean.match(/[\p{L}][\p{L}\p{M}'’-]*/gu) || []
  const long = words.filter(w => w.length >= 2).length
  // Han/Thai/Hangul/kana are written without spaces: count characters instead.
  const dense = (clean.match(/[\p{Script=Han}\p{Script=Thai}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []).length
  return Math.max(long, Math.floor(dense / 2))
}

/** json_metadata for a Spotlight reply: tagged with this round so the bot prefers it. */
export function buildSpotlightMeta (ch, version) {
  return {
    app: version ? 'actifit/' + version : 'actifit',
    tags: SHARE_TAGS.slice(),
    arena: { challenge_id: shareSeriesId(ch), round_id: ch.id, spotlight: true }
  }
}

/** Per-browser memory that the Spotlight reply was posted (holds the reply URL). */
export function spotlightStorageKey (roundId, user) {
  return 'arena_spotlight_' + roundId + '_' + String(user || '').toLowerCase()
}
