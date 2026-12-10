/**
 * "Share your check-in" (Arena routine challenges): after a confirmed check-in the
 * athlete may post a short reply under the current container post of a Hive
 * short-content feed (Ecency Waves, PeakD Snaps, InLeo Threads). Optional and
 * fully separate from the check-in itself. Everything here is pure so it is
 * unit-tested without a DOM; the component does the fetching and signing.
 */

// Container accounts whose current thread post replies go under, and where a
// reply can be viewed afterwards. `thread` is the permlink prefix of the
// container's thread posts (its other root posts, e.g. announcements, are not
// where replies go).
export const SHARE_CONTAINERS = [
  { account: 'ecency.waves', label: 'Ecency Waves', site: 'https://ecency.com', thread: 'waves-' },
  { account: 'peak.snaps', label: 'PeakD Snaps', site: 'https://peakd.com', thread: 'snap-container-' },
  { account: 'leothreads', label: 'InLeo Threads', site: 'https://inleo.io', thread: 'leothread-' }
]

export const DEFAULT_SHARE_CONTAINER = 'ecency.waves'

export const SHARE_URL = 'https://actifit.io/arena'
export const SHARE_TAGS = ['actifit', 'actifitarena']

export function shareContainer (account) {
  return SHARE_CONTAINERS.find(c => c.account === account) || null
}

/**
 * The athlete's progress for the text: n = check-ins done in this round (days or
 * sessions marked done, today's included), total = the round's possible days or
 * sessions. `cells` are the page's routineCells for the athlete.
 */
export function shareProgress (cells) {
  const list = Array.isArray(cells) ? cells : []
  return { n: list.filter(c => c && c.state === 'done').length, total: list.length }
}

/**
 * Today's routine in a few words: the served routine's title, plus the level the
 * athlete picked when the routine has more than one. '' when there is nothing
 * worth saying (the bundled routine has no title of its own).
 */
export function shareRoutineLabel (routine, t) {
  if (!routine) return ''
  const parts = []
  if (routine.title) parts.push(String(routine.title).trim())
  if (routine.level && Array.isArray(routine.levels) && routine.levels.length > 1) {
    const level = t('Arena_Level_' + routine.level)
    parts.push(parts.length ? '(' + level + ')' : level)
  }
  return parts.filter(Boolean).join(' ')
}

/**
 * The container's current thread among its newest root posts (newest first): the
 * first whose permlink has the container's thread prefix, else the newest one.
 * No age check on purpose: a container's thread can stay open for weeks.
 */
export function pickContainerPost (posts, account) {
  const roots = (Array.isArray(posts) ? posts : []).filter(p => p && p.author === account && p.permlink && !p.parent_author)
  const c = shareContainer(account)
  const p = (c && roots.find(x => x.permlink.startsWith(c.thread))) || roots[0]
  return p ? { author: p.author, permlink: p.permlink } : null
}

/**
 * The prefilled reply: "Day 3/14 · 14-Day Mobility ✅ Hip Flow (Easy) — join
 * me: https://actifit.io/arena #actifit #actifitarena". The lead-in and "join me"
 * are translated; the link and hashtags are not.
 */
export function buildShareText ({ n, total, title, routineLabel, scheduled }, t) {
  const head = t(scheduled ? 'Arena_Share_Text_Session' : 'Arena_Share_Text_Day', { n, total, title })
  const routine = routineLabel ? ' ' + routineLabel : ''
  return head + ' ✅' + routine + ' — ' + t('Arena_Share_Join') + ': ' + SHARE_URL + ' ' + SHARE_TAGS.map(x => '#' + x).join(' ')
}

/**
 * The series (base) id of a challenge: parent_id when this is one of its rounds
 * ('<series>@<date>') or an official challenge, else the id without '@<date>'.
 */
export function shareSeriesId (ch) {
  const id = String(ch.id)
  if (ch.parent_id && (id.startsWith(ch.parent_id + '@') || ch.origin_tier === 'official')) return ch.parent_id
  return id.split('@')[0]
}

/**
 * json_metadata for the reply. arena.day is the NUMBER OF CHECK-INS done this
 * round (today's included), not the calendar day of the round; arena.date is the
 * UTC day (YYYY-MM-DD) of the check-in being shared.
 */
export function buildShareMeta (ch, day, date, version) {
  return {
    app: version ? 'actifit/' + version : 'actifit',
    tags: SHARE_TAGS.slice(),
    arena: {
      challenge_id: shareSeriesId(ch),
      round_id: ch.id,
      day,
      date
    }
  }
}

/** A unique permlink for the reply: re-ecency-waves-1765353600000. */
export function sharePermlink (container, nowMs) {
  return 're-' + container.replace(/[^a-z0-9-]/g, '-') + '-' + nowMs
}

/** The `comment` operation payload replying under `parent`. */
export function buildShareComment ({ author, parent, body, meta, permlink }) {
  return {
    author,
    title: '',
    body,
    parent_author: parent.author,
    parent_permlink: parent.permlink,
    permlink,
    json_metadata: JSON.stringify(meta)
  }
}

/** Where the posted reply can be seen: the container's own frontend. */
export function shareReplyUrl (container, author, permlink) {
  const c = shareContainer(container) || SHARE_CONTAINERS[0]
  if (c.account === 'leothreads') return c.site + '/threads/view/' + author + '/' + permlink
  return c.site + '/@' + author + '/' + permlink
}

/** Per-browser memory that today's check-in was shared (holds the reply URL). */
export function sharedStorageKey (roundId, user, day) {
  return 'arena_shared_' + roundId + '_' + user + '_' + day
}
