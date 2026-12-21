/**
 * Arena Spotlight on the round page: after a round settles, the bot draws winners
 * among its finishers (GET /arena/spotlight/:roundId) and votes a short thread
 * reply each winner makes from Actifit. A drawn winner who has not posted one yet
 * gets a composer on the round page. Everything here is pure (unit-tested).
 */

import { SHARE_TAGS, shareSeriesId } from './arenaShare'

const name = (x) => String((x && typeof x === 'object' ? x.username : x) || '').toLowerCase()

/**
 * Whether `username` is a drawn Spotlight winner still waiting for their vote:
 * the round is in the 'voting' state, fewer than W names before them in the
 * published order are not skipped (a skipped winner's slot moves down the order),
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
  if (idx < 0 || winners.includes(me) || skipped.includes(me)) return false
  // The bot walks the order and fills W slots with voted or waiting names, passing
  // over skipped ones: a name holds a slot while fewer than W names before it are
  // not skipped.
  return order.slice(0, idx).filter(u => !skipped.includes(u)).length < w
}

// ---- quality check: a PORT of actifit-bot arena_spotlight.js qualityCheck -----------
//
// KEEP IN STEP with actifit-bot (arena_spotlight.js: stripPrefill, GENERIC, LOREM,
// KEYBOARD_ROWS, MASH_WORDS, DENSE, SYLLABIC, isMashWord, qualityCheck, and
// DEFAULTS.quality). The bot is the judge; this copy only stops the composer from
// posting a reply the bot would then refuse to vote. The shared pass/fail corpus in
// test/unit/utils/arenaSpotlight.spec.js mirrors the bot's tests/arena_spotlight.test.js.

export const SPOTLIGHT_QUALITY = Object.freeze({
  minLetters: 20,
  minWords: 5,
  minDenseChars: 12,
  minSyllabicChars: 8,
  minDistinctLetters: 8,
  minUniqueWordRatio: 0.5,
  minVowelWordRatio: 0.6,
  maxMashWordRatio: 0.2,
  maxVowelPairRatio: 0.45,
  minDistinctPairRatio: 0.2
})

// A regex LITERAL on purpose: Babel rewrites Unicode property escapes only in literals, and the
// client build targets browsers without Unicode property escapes.
const PREFILL = /[^\n✅.!?。！？]{0,100}?\p{Nd}+\s*\/\s*\p{Nd}+[^\n✅]{0,100}✅([^\n✅—]{0,200}?)\s*—\s*[^—\n]{0,40}?:\s*(?:https?:\/\/)?(?:www\.)?actifit\.io\/arena\/?(?:\s*#actifit(?:arena)?(?![\p{L}\p{N}_]))*/giu
const PREFILL_TAIL = /—\s*[^—\n]{0,40}?:\s*(?:https?:\/\/)?(?:www\.)?actifit\.io\/arena\/?/gi
const PREFILL_MAX_DETAIL = 60

// Routine titles in every language (actifit-bot arena_routines/*.json title +
// i18n.*.title) and the level names the site and apps write next to them. A prefill
// detail whose letters and digits are exactly a title, or a title plus a level name
// (either order), is prefill whatever its brackets, separator, punctuation, emoji or
// length; anything else there is the user's text. KEEP IN STEP with actifit-bot
// (knownRoutineTitle, LEVEL_NAMES, and its pinned routineTitles test).
export const ROUTINE_TITLES = Object.freeze([
  'Hold Strong routine',
  'روتين Hold Strong',
  'Hold Strong Routine',
  'Rutina Hold Strong',
  'Routine Hold Strong',
  'Hold Strong रूटीन',
  'Hold Strong ルーティン',
  'Hold Strong 루틴',
  'Hold Strong-routine',
  'Trening Hold Strong',
  'Rotina Hold Strong',
  'Комплекс Hold Strong',
  'Hold Strong rutini',
  'Ìlànà Hold Strong',
  'Hold Strong 练习',
  'Daily Hops routine',
  'روتين Daily Hops',
  'Daily Hops Routine',
  'Rutina Daily Hops',
  'Routine Daily Hops',
  'Daily Hops रूटीन',
  'Daily Hops ルーティン',
  'Daily Hops 루틴',
  'Daily Hops-routine',
  'Trening Daily Hops',
  'Rotina Daily Hops',
  'Комплекс Daily Hops',
  'Daily Hops rutini',
  'Ìlànà Daily Hops',
  'Daily Hops 练习',
  '14-Day Mobility routine'
])
export const LEVEL_NAMES = Object.freeze([
  'Easy', 'Standard', 'Hard', 'سهل', 'عادي', 'صعب', 'Leicht', 'Schwer', 'Fácil', 'Estándar', 'Difícil', 'Facile', 'Difficile', 'आसान', 'सामान्य', 'कठिन', 'やさしい', '標準', 'きつい', 'Łatwy', 'Standardowy', 'Trudny', 'Padrão', 'Лёгкий', 'Стандартный', 'Сложный', 'Kolay', 'Standart', 'Zor', 'Легкий', 'Стандартний', 'Складний', '简单', '标准', '困难', '쉬움', '보통', '어려움', 'Makkelijk', 'Standaard', 'Zwaar', 'Normal', 'Rọrùn', 'Àárín', 'Le'
])
const titleKey = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
let prefillDetailKeys = null
export function knownRoutineTitle (detail, titles) {
  let keys = prefillDetailKeys
  if (titles || !keys) {
    keys = new Set()
    const levels = LEVEL_NAMES.map(titleKey).filter(Boolean)
    for (const t of (titles || ROUTINE_TITLES)) {
      const k = titleKey(t)
      keys.add(k)
      for (const l of levels) { keys.add(k + l); keys.add(l + k) }
    }
    if (!titles && keys.size) prefillDetailKeys = keys
  }
  const d = titleKey(detail)
  return d !== '' && keys.has(d)
}

function stripPrefill (text) {
  return text
    .replace(PREFILL, (m, detail) => {
      const d = detail.trim()
      if (knownRoutineTitle(d)) return ' '
      return d.length <= PREFILL_MAX_DETAIL && !/[.!?。！？؟]/.test(d) ? ' ' : ' ' + detail + ' '
    })
    .replace(PREFILL_TAIL, ' ')
}

const GENERIC = new RegExp('\\b(?:' + ['thanks for sharing', 'congratulations', 'keep it up', 'keep going', 'well done',
  'good job', 'great work', 'great job', 'nice post', 'great post', 'thank you', 'awesome', 'amazing', 'congrats',
  'my friend', 'testing', 'thanks', 'buddy', 'great', 'hello', 'nice', 'good', 'cool', 'very', 'test', 'wow', 'hey', 'lol',
  'done', 'hi', 'gm', 'gn', 'ok', 'yo']
  .join('|') + ')\\b', 'gi')
const LOREM = /\blorem\s+ipsum\b|\bdolor\s+sit\s+amet\b|\b(?:consectetur|adipiscing|perspiciatis)\b/i
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю']
const MASH_WORDS = new Set(['qwer', 'asdf', 'zxcv', 'hjkl', 'uiop', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'xcvb', 'cvbn', 'vbnm',
  'йцук', 'фыва', 'ячсм'])
const DENSE = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu
const SYLLABIC = /[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/gu

function isMashWord (w) {
  if (MASH_WORDS.has(w)) return true
  for (const row of KEYBOARD_ROWS) {
    for (const r of [row, [...row].reverse().join('')]) {
      for (let k = 0; k + 5 <= r.length; k++) if (w.includes(r.slice(k, k + 5))) return true
    }
  }
  return false
}

/**
 * Whether a reply's text would pass the bot's Spotlight quality check.
 * @returns {{ ok: boolean, reason?: string }} reason is one of the bot's reasons
 */
export function qualityCheck (body, q = SPOTLIGHT_QUALITY) {
  const text = stripPrefill(String(body || ''))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\bhttps?:\/\/\S+/gi, ' ')
    .replace(/\b(?:www\.)?[a-z0-9-]+\.(?:io|com|net|org|blog|app|me|tv|co)\b\S*/gi, ' ')
    .replace(/(^|\s)[@#][\p{L}\p{N}_.-]+/gu, ' ')
    .replace(/\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]/gu, ' ')
    .replace(/(\p{L})\1{2,}/gu, '$1$1')
    .toLowerCase()
  if (LOREM.test(text)) return { ok: false, reason: 'lorem ipsum' }
  if (((text.replace(GENERIC, ' ').match(/\p{L}/gu)) || []).length < 5) return { ok: false, reason: 'no content beyond prefill or generic comments' }
  const letters = text.match(/\p{L}\p{M}*/gu) || []
  const dense = (text.match(DENSE) || []).length
  const words = (text.match(/\p{L}[\p{L}\p{M}'’-]*/gu) || []).filter((w) => w.length >= 2)
  if (dense > 0 && dense >= letters.length / 2) {
    const syllabic = (text.match(SYLLABIC) || []).length
    if ((dense - syllabic) / q.minDenseChars + syllabic / q.minSyllabicChars < 1) return { ok: false, reason: 'too short' }
  } else {
    if (letters.length < q.minLetters) return { ok: false, reason: 'too short' }
    const real = words.filter((w) => !/^[a-z'’-]+$/.test(w) || /[aeiouy]/.test(w))
    if (real.length < q.minWords) return { ok: false, reason: 'too few words' }
  }
  if (new Set(letters).size < q.minDistinctLetters) return { ok: false, reason: 'too few distinct letters' }
  if (words.length && new Set(words).size / words.length < q.minUniqueWordRatio) return { ok: false, reason: 'repeated words' }
  const cyrillic = words.filter((w) => /^[\p{Script=Cyrillic}'’-]+$/u.test(w))
  if (cyrillic.length && cyrillic.filter(isMashWord).length / cyrillic.length > q.maxMashWordRatio) return { ok: false, reason: 'keyboard mash' }
  const latin = words.filter((w) => /^[a-z'’-]+$/.test(w))
  if (latin.length) {
    if (latin.filter((w) => /[aeiouy]/.test(w)).length / latin.length < q.minVowelWordRatio) return { ok: false, reason: 'no vowels' }
    if (latin.filter(isMashWord).length / latin.length > q.maxMashWordRatio) return { ok: false, reason: 'keyboard mash' }
    const pairs = []
    for (const w of latin) { const l = w.replace(/[^a-z]/g, ''); for (let k = 0; k + 1 < l.length; k++) pairs.push(l.slice(k, k + 2)) }
    if (pairs.length >= 10) {
      if (pairs.filter((x) => /^[aeiouy]{2}$/.test(x)).length / pairs.length > q.maxVowelPairRatio) return { ok: false, reason: 'implausible letters' }
      if (new Set(pairs).size / pairs.length < q.minDistinctPairRatio) return { ok: false, reason: 'implausible letters' }
    }
  }
  return { ok: true }
}

// The body the composer posts: the winner's text plus #actifit (removed before scoring).
export const spotlightBody = (text) => String(text || '').trim() + ' #actifit'

/**
 * The hint for a text the bot would refuse: 'more' (too short), 'generic' (only
 * greetings/praise, repeated or lorem), 'real' (gibberish). null = it passes.
 */
export function spotlightHint (text) {
  const r = qualityCheck(spotlightBody(text))
  if (r.ok) return null
  if (r.reason === 'too short' || r.reason === 'too few words') return 'more'
  // Still typing: a few letters are "write more", not "too generic".
  if (r.reason === 'no content beyond prefill or generic comments' && (String(text || '').match(/\p{L}/gu) || []).length < SPOTLIGHT_QUALITY.minLetters) return 'more'
  if (r.reason === 'no content beyond prefill or generic comments' || r.reason === 'lorem ipsum' || r.reason === 'repeated words') return 'generic'
  return 'real'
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
