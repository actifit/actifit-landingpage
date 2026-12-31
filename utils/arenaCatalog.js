/**
 * Presentation catalog for Arena challenges.
 *
 * The challenge documents returned by the engine API are intentionally lean
 * (type, title, window, scoring, entry). Rich promotional copy — tagline,
 * how-it-works, prize summary, recurrence and the hero image — lives here on
 * the web side for now. This is deliberate tech debt: the canonical copy should
 * later move onto the challenge document so Android/iOS share it (tracked in
 * actifit-bot CLAUDE.md). Until then, everything renders through catalogFor(),
 * which prefers real fields on the challenge and falls back to this catalog.
 *
 * Hero images are generated banners under static/img/arena/<art>.webp.
 */

const IMG_BASE = '/img/arena/'

// The account that runs the official contests. Only its official challenges may
// use a def_* series' copy, prizes, campaign or rounds: anyone can name a def_*
// parent_id on a challenge of their own.
export const OFFICIAL_ACCOUNT = 'actifit'

export function isOfficialChallenge (ch) {
  return !!ch && ch.origin_tier === 'official' && ch.created_by === OFFICIAL_ACCOUNT
}

// own-property lookup, so ids like '__proto__' or 'constructor' find nothing
export function ownEntry (map, key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined
}

// Per-id copy for the six official default contests.
const BY_ID = {
  def_weekly_step_league: {
    art: 'step-league',
    recurrence: 'Weekly',
    tagline: 'Climb the weekly leaderboard by staying active every day.',
    howItWorks: 'Every activity you log during the week counts toward your score. The most active members rise to the top of the league table.',
    prizes: 'Earn AFIT and a featured spot on the weekly leaderboard.'
  },
  def_daily_focus: {
    art: 'daily-focus',
    recurrence: 'Daily',
    tagline: 'Hit your daily step goal and keep your streak alive.',
    howItWorks: 'Reach the daily target to clear the challenge. It resets every day, so consistency is everything.',
    prizes: 'Collect AFIT for every day you reach your goal.'
  },
  def_season_ladder: {
    art: 'season-ladder',
    recurrence: 'Seasonal',
    tagline: 'A two-week climb to the top of the ladder.',
    howItWorks: 'Your verified activity accumulates across the whole season. Finish high on the ladder to reach the podium.',
    prizes: 'Season AFIT rewards plus podium recognition for the top finishers.'
  },
  def_weekly_top_n: {
    art: 'global-top',
    recurrence: 'Weekly',
    tagline: 'Compete with the whole community to finish in the global Top-N.',
    howItWorks: 'Everyone competes on one global board. Finish among the top ranks by the end of the week.',
    prizes: 'Top finishers earn bonus AFIT.'
  },
  def_weekend_warrior: {
    art: 'weekend-warrior',
    recurrence: 'Weekly',
    tagline: 'A 48-hour weekend blitz — go all out.',
    howItWorks: 'A short, high-energy sprint across the weekend. Pack in as much activity as you can before it closes.',
    prizes: 'Weekend AFIT rewards for the most active warriors.'
  },
  def_monthly_liveops: {
    art: 'monthly-event',
    recurrence: 'Monthly',
    tagline: 'A month-long event with milestones all the way to the finish.',
    howItWorks: 'Hit milestones through the month and finish strong — a marathon, not a sprint.',
    prizes: 'Milestone AFIT rewards plus a special monthly reward.'
  }
}

// Exact prize text for the official contests, from actifit-bot arena_rewards.js
// SCHEDULES. The API sends rewards: null and a generic prize_summary for these, so
// without this the page never said what a contest pays. Only finishers with a
// verified score above 0 are paid. Remove once the API carries the amounts.
const OFFICIAL_PRIZES = {
  def_daily_focus: (ch) => {
    const t = ch && ch.scoring && Number(ch.scoring.threshold)
    return t > 0
      ? `50 AFIT to everyone who reaches ${t.toLocaleString('en-US')} steps in the day.`
      : '50 AFIT to everyone who reaches the daily step goal.'
  },
  def_weekly_step_league: () => '1st: 100 AFIT, 2nd: 60 AFIT, 3rd: 40 AFIT. Every other finisher with activity earns 10 AFIT.',
  def_season_ladder: () => '1st: 250 AFIT, 2nd: 150 AFIT, 3rd: 100 AFIT. Every other finisher with activity earns 20 AFIT.',
  def_weekly_top_n: () => '1st: 80 AFIT, 2nd: 60 AFIT, 3rd: 45 AFIT, 4th to 10th: 25 AFIT each. Every other finisher with activity earns 10 AFIT.',
  def_weekend_warrior: () => '1st: 50 AFIT, 2nd: 35 AFIT, 3rd: 25 AFIT. Every other finisher with activity earns 8 AFIT.',
  def_monthly_liveops: () => '1st: 400 AFIT, 2nd: 250 AFIT, 3rd: 150 AFIT. Every other finisher with activity earns 25 AFIT.'
}

// Only a challenge the official account created pays the schedule; a user challenge
// can name a def_* parent_id, so the id alone is not enough.
function officialPrizes (ch) {
  if (!isOfficialChallenge(ch)) return ''
  const fn = ownEntry(OFFICIAL_PRIZES, ch.parent_id) || ownEntry(OFFICIAL_PRIZES, ch.id)
  return fn ? fn(ch) : ''
}

// Fallback copy keyed by challenge type (user-created / unknown ids).
const BY_TYPE = {
  league_fixture: {
    art: 'step-league',
    recurrence: 'League',
    tagline: 'Compete on the leaderboard and climb the table.',
    howItWorks: 'Your verified activity is ranked against everyone else in the league.',
    prizes: 'Earn AFIT based on where you finish.'
  },
  daily_focus: {
    art: 'daily-focus',
    recurrence: 'Daily',
    tagline: 'Hit the daily goal and keep your streak going.',
    howItWorks: 'Reach the target each day to clear the challenge.',
    prizes: 'Earn AFIT for every goal you reach.'
  },
  liveops: {
    art: 'monthly-event',
    recurrence: 'Event',
    tagline: 'A limited-time event — join before it ends.',
    howItWorks: 'A special event with its own goal and window. Take part before it closes.',
    prizes: 'Earn AFIT and event rewards.'
  }
}

const DEFAULT_CATALOG = {
  art: 'step-league',
  recurrence: 'Event',
  tagline: 'Join the challenge and stay active.',
  howItWorks: 'Take part by logging your activity before the challenge window closes.',
  prizes: 'Earn AFIT for taking part.'
}

// A recurring default rolls forward under a NEW id (e.g. def_weekly_step_league@
// 2026-09-11) that chains to the original via parent_id — so resolve the catalog
// by id, then parent_id (official challenges only, as anyone can name either), then type.
function baseEntry (ch) {
  if (!ch) return DEFAULT_CATALOG
  const official = isOfficialChallenge(ch)
  return (official && (ownEntry(BY_ID, ch.id) || ownEntry(BY_ID, ch.parent_id))) ||
    ownEntry(BY_TYPE, ch.type) || DEFAULT_CATALOG
}

// Merge the catalog entry with any real fields present on the challenge doc
// (real fields win, so the backend that now carries this copy — #182, and rolled
// recurrence instances that copy it forward — takes over).
export function catalogFor (ch) {
  const base = baseEntry(ch)
  if (!ch) return { ...base }
  return {
    art: ch.art || base.art,
    recurrence: ch.recurrence || base.recurrence,
    tagline: ch.tagline || ch.description || base.tagline,
    howItWorks: ch.how_it_works || ch.description || base.howItWorks,
    prizes: (ch.rewards && ch.rewards.summary) || officialPrizes(ch) || ch.prize_summary || base.prizes
  }
}

export function artUrl (ch) {
  const c = baseEntry(ch)
  return IMG_BASE + ((ch && ch.art) || c.art) + '.webp'
}

// Lang keys for the catalog's own words; a value not listed here is shown as it came.
const RECURRENCE_KEYS = {
  Weekly: 'Arena_Rec_Weekly',
  Daily: 'Arena_Rec_Daily',
  Monthly: 'Arena_Rec_Monthly',
  Seasonal: 'Arena_Rec_Seasonal',
  Series: 'Arena_Rec_Series',
  Event: 'Arena_Rec_Event'
}
export function recurrenceKey (value) {
  return ownEntry(RECURRENCE_KEYS, value)
}

const METRIC_KEYS = {
  activity_count: 'Arena_Metric_Activity',
  goal_hit: 'Arena_Metric_Goal',
  steps: 'Arena_Metric_Steps',
  distance: 'Arena_Metric_Distance',
  routine_completion: 'Arena_Metric_Days',
  routine_sessions: 'Arena_Metric_Sessions'
}
export function metricKey (ch) {
  return ownEntry(METRIC_KEYS, ch && ch.scoring && ch.scoring.metric)
}

// What the challenge is scored on — human label for scoring.metric.
const METRIC_LABELS = {
  activity_count: 'total activity',
  goal_hit: 'daily goal hits',
  steps: 'step count',
  routine_completion: 'days completed',
  distance: 'distance'
}
export function scoredByLabel (ch) {
  const m = ch && ch.scoring && ch.scoring.metric
  if (!m) return 'activity'
  return METRIC_LABELS[m] || String(m).replace(/_/g, ' ')
}

// "15 minutes" in the page's language, with that language's own plural form.
// `display` is Intl's unitDisplay; English is the fallback on browsers without unit formatting.
const unitFormats = {}
export function formatUnit (n, unit, locale, display = 'long') {
  const loc = locale || 'en'
  const key = loc + unit + display
  try {
    unitFormats[key] = unitFormats[key] || new Intl.NumberFormat(loc, { style: 'unit', unit, unitDisplay: display })
    return unitFormats[key].format(n)
  } catch (e) {
    return display === 'narrow' ? n + unit[0] : n + ' ' + unit + (n === 1 ? '' : 's')
  }
}

// Humanized window length, e.g. "1 day", "7 days", "2 weeks", "1 month".
export function formatDuration (win, locale) {
  if (!win || !win.start || !win.end) return ''
  const ms = new Date(win.end).getTime() - new Date(win.start).getTime()
  if (!isFinite(ms) || ms <= 0) return ''
  const days = Math.round(ms / 86400000)
  if (days < 14) return formatUnit(Math.max(1, days), 'day', locale)
  if (days < 28) return formatUnit(Math.round(days / 7), 'week', locale)
  return formatUnit(Math.round(days / 30), 'month', locale)
}

// Machine enum → readable label (league_fixture → "league fixture").
export function humanize (s) {
  return typeof s === 'string' ? s.replace(/_/g, ' ') : s
}

// The UTC day of a window's start, or of its last moment with `isEnd` (window ends are
// exclusive: 1 Feb 00:00 is "31 Jan"). In UTC and the page's language, so every visitor
// and the server render the same day. '' for an invalid date.
export function formatDate (iso, locale, isEnd) {
  const ms = Date.parse(iso) - (isEnd ? 1 : 0)
  if (isNaN(ms)) return ''
  const opts = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
  try {
    return new Date(ms).toLocaleDateString(locale || 'en', opts)
  } catch (e) { return new Date(ms).toLocaleDateString('en', opts) }
}

const HOUR = 3600000
const DAY = 24 * HOUR

function windowMs (ch) {
  const w = ch && ch.window
  if (!w) return null
  const start = new Date(w.start).getTime()
  const end = new Date(w.end).getTime()
  return { start: isFinite(start) ? start : null, end: isFinite(end) ? end : null }
}

// The state to SHOW. The engine stores 'open' for a challenge whose window has not
// started yet (it can be joined early), so 'open' alone read as "running now".
// Returns 'upcoming', 'ending_soon' or the stored state.
export function displayState (ch, now = Date.now()) {
  if (!ch) return ''
  if (isFinishedState(ch.state)) return ch.state
  const w = windowMs(ch)
  if (w && w.start !== null && now < w.start) return 'upcoming'
  if (ch.state === 'open' && w && w.end !== null && w.end > now && w.end - now < DAY) return 'ending_soon'
  return ch.state
}

// "2d 4h", "5h 12m", "12m 5s". Other languages use the short units: some of their
// one-letter ones are English or ambiguous.
export function formatCountdown (ms, locale) {
  if (!isFinite(ms) || ms <= 0) return ''
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const display = /^en\b/.test(locale || 'en') ? 'narrow' : 'short'
  const u = (n, unit) => formatUnit(n, unit, locale, display)
  if (d > 0) return `${u(d, 'day')} ${u(h, 'hour')}`
  if (h > 0) return `${u(h, 'hour')} ${u(m, 'minute')}`
  return `${u(m, 'minute')} ${u(s % 60, 'second')}`
}

// What the countdown chip says: { kind: 'starts' | 'ends', text }, or null once the
// window is over or unknown.
export function countdownFor (ch, now = Date.now(), locale) {
  // a cancelled or settled round has nothing left to count down to
  if (!ch || isFinishedState(ch.state)) return null
  const w = windowMs(ch)
  if (!w) return null
  if (w.start !== null && now < w.start) return { kind: 'starts', text: formatCountdown(w.start - now, locale) }
  if (w.end !== null && now < w.end) return { kind: 'ends', text: formatCountdown(w.end - now, locale) }
  return null
}

// Recurring challenges roll into new records '<series>@<date>' whose parent_id is
// the series id, so a shared link to the bare series id goes stale after the first
// round. These pick the round a series link should show.
const LIVE_STATES = ['open', 'active']
const FINISHED_STATES = ['cancelled', 'settled']

export function isFinishedState (state) {
  return FINISHED_STATES.includes(state)
}

// The series a challenge belongs to: its parent's id, or its own id without '@date'.
export function seriesIdOf (ch) {
  const id = ch && (ch.parent_id || ch.id)
  return typeof id === 'string' ? id.split('@')[0] : ''
}

// The round to show for a series: the one running now; else the next one to
// start; else the most recent (ended or cancelled). null for an empty list.
export function currentRound (rounds, now = Date.now()) {
  const list = (Array.isArray(rounds) ? rounds : []).filter(c => c && c.id)
  const start = c => { const w = windowMs(c); return w && w.start !== null ? w.start : -Infinity }
  const end = c => { const w = windowMs(c); return w && w.end !== null ? w.end : Infinity }
  const latestFirst = (a, b) => start(b) - start(a)
  // a round without a known start is never "running now"
  const live = list.filter(c => LIVE_STATES.includes(c.state) && start(c) > -Infinity && start(c) <= now && end(c) > now).sort(latestFirst)
  if (live.length) return live[0]
  const upcoming = list.filter(c => !isFinishedState(c.state) && start(c) > now).sort((a, b) => start(a) - start(b))
  if (upcoming.length) return upcoming[0]
  const notCancelled = list.filter(c => c.state !== 'cancelled').sort(latestFirst)
  return notCancelled[0] || list.sort(latestFirst)[0] || null
}

// Whether a challenge belongs to a recurring series (one-off challenges have no
// recurrence and no parent), i.e. whether a series lookup can find anything.
export function isSeriesChallenge (ch) {
  return !!(ch && (ch.parent_id || ch.recurrence))
}

// A round whose page should point visitors at the series' current round.
export function isRoundOver (ch, now = Date.now()) {
  if (!ch) return false
  if (isFinishedState(ch.state)) return true
  const w = windowMs(ch)
  return !!(w && w.end !== null && w.end <= now)
}

// The challenge the Arena list shows wide at the top (owner rule, 22 Dec): one that
// is RUNNING now; only when nothing official is underway, the next one to start.
// Official challenges only, never community ones. When several run at once: a
// month-long Series event first, then a routine (workout) challenge, then the
// longest window (so daily and weekly leagues come last), then the latest start.
// A challenge without a window end is not featured: official rounds always have one.
const ROUTINE_METRICS = ['routine_completion', 'routine_sessions']
export function featuredEvent (list, now = Date.now()) {
  const official = (Array.isArray(list) ? list : []).filter(c => c && c.id &&
    c.origin_tier === 'official' && !isFinishedState(c.state))
  const start = c => { const w = windowMs(c); return w && w.start !== null ? w.start : Infinity }
  const end = c => { const w = windowMs(c); return w && w.end !== null ? w.end : -Infinity }
  // weights: Series outranks any non-Series (even a routine one); routine breaks ties
  const rank = c => (c.recurrence === 'Series' ? 2 : 0) +
    (c.scoring && ROUTINE_METRICS.includes(c.scoring.metric) ? 1 : 0)
  const byPriority = (a, b) => (rank(b) - rank(a)) ||
    ((end(b) - start(b)) - (end(a) - start(a))) || (start(b) - start(a))
  const live = official.filter(c => start(c) <= now && end(c) > now).sort(byPriority)
  if (live.length) return live[0]
  const upcoming = official.filter(c => start(c) > now && start(c) < Infinity)
    .sort((a, b) => (start(a) - start(b)) || byPriority(a, b))
  return upcoming[0] || null
}
