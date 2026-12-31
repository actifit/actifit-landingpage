/**
 * Routine (self-reported, check-in based) Arena challenges — Trello #184/#189.
 *
 * A routine challenge is scored by `routine_completion`: one on-chain `checkin`
 * op per UTC day, badge-only (never AFIT). This module holds the routine content
 * shown on the challenge page and the pure helpers the progress card and the
 * standings use. Everything here is pure so it is unit-tested without a DOM.
 */

const DAY_MS = 86400000

// The 14-Day Mobility routine (approved 2026-11-28). Source: @markus.moves,
// re-described in our own words; illustrations are our own placeholder line art.
// `art` is the file under static/img/arena/moves/.
export const MOBILITY_ROUTINE = {
  minutes: 6,
  safety: 'Stay in a comfortable range. Stop if anything pinches in the hip.',
  moves: [
    {
      key: 'couch-knee-drop',
      name: 'Couch knee drop',
      focus: 'Hip flexors',
      reps: '20 each side',
      cues: [
        'Sit on the couch with one leg folded on the seat beside you',
        'Lower that knee to the floor into a half-kneel, then come back up',
        'Put a cushion under the knee if the floor is hard'
      ]
    },
    {
      key: 'figure4-hip-thrust',
      name: 'Figure-4 hip thrust',
      focus: 'Glutes and outer hip',
      reps: '20 each side',
      cues: [
        'Hands on the seat behind you, one ankle resting on the other knee',
        'Keep the ankle on the knee the whole time',
        'Dip your hips low in front of the couch, then thrust them up and forward'
      ]
    },
    {
      key: 'seated-windshield-wipers',
      name: 'Seated windshield wipers',
      focus: 'Hip rotation',
      reps: '15 reps',
      cues: [
        'Sit on the couch edge, feet planted wide',
        'Lean back slightly, hands on the seat behind you',
        'Let both knees sway to one side, then the other'
      ]
    },
    {
      key: 'couch-hip-lift',
      name: 'Couch hip lift',
      focus: 'Glutes',
      reps: '10 reps',
      cues: [
        'Sit on the floor in front of the couch, hands on the seat behind you',
        'Press through your heels and lift your hips',
        'Lower slowly and repeat'
      ]
    },
    {
      key: 'tabletop-kicks',
      name: 'Tabletop kicks',
      focus: 'Hip control',
      reps: '8 each side',
      cues: [
        'Hands on the seat behind you, hips lifted forward into a tabletop',
        'Drive one knee up, then kick that leg straight forward',
        'Pull it back, plant the foot, and switch sides'
      ]
    }
  ]
}

// Still frame (used when the viewer asks for reduced motion). A routine served by
// the bot (Trello #203) carries its own art URLs; the bundled one uses our files.
export function moveArtUrl (move) {
  return (move.art && move.art.still) || '/img/arena/moves/' + move.key + '.svg'
}

// Animated loop of the move (animated WebP, ~4 s), so people see how it is done.
// size 'sm' = 168 px for the 84 px move cards; default 360 px for the player.
export function moveLoopUrl (move, size) {
  if (move.art) return (size === 'sm' ? move.art.loop_sm : move.art.loop) || move.art.still
  return '/img/arena/moves/' + move.key + (size === 'sm' ? '-sm' : '') + '.webp'
}

// routine_completion: one check-in per UTC day. routine_sessions (Trello #203):
// check-ins only on the challenge's scheduled UTC weekdays (e.g. Mon/Wed/Fri).
const ROUTINE_METRICS = ['routine_completion', 'routine_sessions']

/** True when the challenge is scored by self-reported check-ins. */
export function isRoutineChallenge (ch) {
  return !!(ch && ch.scoring && ROUTINE_METRICS.includes(ch.scoring.metric))
}

/** True for a scheduled routine challenge (check-ins on set weekdays only). */
export function isScheduledChallenge (ch) {
  return !!(ch && ch.scoring && ch.scoring.metric === 'routine_sessions')
}

/**
 * The BUNDLED routine for a challenge: the 14-Day Mobility routine for a daily
 * routine challenge that names no routine_id (the challenges live before #203).
 * A challenge with a routine_id gets its content from the bot instead
 * (fromServedRoutine), so this returns null for it.
 */
export function routineFor (ch) {
  if (!isRoutineChallenge(ch) || ch.routine_id) return null
  return isScheduledChallenge(ch) ? null : MOBILITY_ROUTINE
}

export const LEVEL_ORDER = ['easy', 'standard', 'hard']

/**
 * GET /arena/routines/:id payload → the shape the page and player use:
 * { id, title, minutes, safety, lang, levels, level, moves: [{ key, name, focus,
 * dose, cues, art }] }. `level` falls back to the routine's default_level, and
 * text comes from i18n[locale] field by field, else the English base. `lang` is
 * the language the text is in, so the page can mark it (lang/dir). Pure.
 */
export function fromServedRoutine (served, opts = {}) {
  if (!served || typeof served !== 'object' || !served.levels) return null
  const levels = LEVEL_ORDER.filter(l => served.levels[l] && Array.isArray(served.levels[l].moves) && served.levels[l].moves.length)
  if (!levels.length) return null
  const level = levels.includes(opts.level) ? opts.level : (levels.includes(served.default_level) ? served.default_level : levels[0])
  const found = (served.i18n && opts.locale && served.i18n[opts.locale]) || null
  const moves = served.levels[level].moves
  // Use a translation only when it covers everything shown (title, safety, and
  // every move's name, focus and cues); a half-translated routine would mark
  // English text with the wrong language and direction.
  const complete = t => !!t && !!t.title && (!served.safety || !!t.safety) && moves.every(m => {
    const x = (t.moves || {})[m.key] || {}
    return x.name && (!m.focus || x.focus) && (!(m.cues || []).length || (Array.isArray(x.cues) && x.cues.length))
  })
  const tr = complete(found) ? found : null
  const mt = (tr && tr.moves) || {}
  const art = (served.art && served.art.moves) || {}
  return {
    id: served.id,
    title: (tr && tr.title) || served.title,
    minutes: served.minutes,
    safety: (tr && tr.safety) || served.safety,
    lang: tr ? opts.locale : 'en',
    levels,
    level,
    moves: moves.map(m => {
      const t = mt[m.key] || {}
      return {
        key: m.key,
        name: t.name || m.name,
        focus: t.focus || m.focus,
        dose: m.dose,
        cues: (Array.isArray(t.cues) && t.cues.length) ? t.cues : (m.cues || []),
        art: art[m.key] || null
      }
    })
  }
}

/**
 * Display text for a move's amount: the bundled routine's `reps` string, or the
 * served routine's `dose` ({ type: 'reps'|'hold', value, per_side, sets }) through
 * the page's translator `t`. Pure.
 */
export function doseText (move, t) {
  if (move && move.reps) return move.reps
  const d = move && move.dose
  if (!d) return ''
  const one = d.type === 'hold'
    ? t(d.per_side ? 'Arena_Dose_Hold_Side' : 'Arena_Dose_Hold', { n: d.value })
    : t(d.per_side ? 'Arena_Dose_Reps_Side' : 'Arena_Dose_Reps', { n: d.value })
  return d.sets > 1 ? t('Arena_Dose_Sets', { sets: d.sets, dose: one }) : one
}

// UTC weekday names, indexed like Date.getUTCDay() (same as the bot).
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** True when the UTC day of `ms` is one of the schedule's weekdays. */
export function isScheduledDay (schedule, ms) {
  const days = schedule && schedule.days
  return Array.isArray(days) && Number.isFinite(ms) && days.includes(WEEKDAYS[new Date(ms).getUTCDay()])
}

/**
 * dayCells for a scheduled challenge: only the session days, numbered 1..N
 * (session number, not day of the window). Same states as dayCells.
 */
export function sessionCells (win, schedule, completedDays, nowMs) {
  return dayCells(win, completedDays, nowMs)
    .filter(c => isScheduledDay(schedule, Date.parse(c.day)))
    .map((c, i) => ({ ...c, n: i + 1 }))
}

// Check-ins on a SCHEDULED challenge close this long before 00:00 UTC on a session
// day: a tap in the last minute could be indexed in the next (rest) day's block,
// which the bot refuses. Daily routines have no cutoff. Same rule on web, Android
// and iOS (Trello #203 parity).
export const SESSION_CUTOFF_MS = 60 * 1000

/** True in the last SESSION_CUTOFF_MS before the next 00:00 UTC. */
export function inSessionCutoff (nowMs) {
  return Number.isFinite(nowMs) && (Math.floor(nowMs / DAY_MS) + 1) * DAY_MS - nowMs <= SESSION_CUTOFF_MS
}

/** The page's cells for a routine challenge: one per UTC day, or one per
 *  scheduled session on a routine_sessions challenge. */
export function routineCells (ch, completedDays, nowMs) {
  const win = ch && ch.window
  return isScheduledChallenge(ch) ? sessionCells(win, ch.schedule, completedDays, nowMs) : dayCells(win, completedDays, nowMs)
}

/**
 * The badge deadline for someone who hasn't started a scheduled threshold challenge:
 * { day, passed } with the last session they can start on (from there none may be
 * missed), or null when the challenge has no such rule.
 */
export function lastUsefulStart (ch, nowMs) {
  const need = Number(ch && ch.scoring && ch.scoring.threshold) || 0
  if (!isScheduledChallenge(ch) || need < 1) return null
  const cells = sessionCells(ch.window, ch.schedule, [], nowMs)
  if (cells.length < need) return null
  const day = cells[cells.length - need].day
  return { day, passed: nowMs >= Date.parse(day) + DAY_MS - SESSION_CUTOFF_MS }
}

/**
 * Current run of consecutive completed SESSIONS (Mon → Wed → Fri), ending at the
 * latest session on or before today; a session today that isn't done yet doesn't
 * break it (it is still open). `cells` come from sessionCells.
 */
export function currentSessionStreak (cells, nowMs) {
  const today = utcDay(nowMs)
  const past = (Array.isArray(cells) ? cells : []).filter(c => c.day <= today)
  let i = past.length - 1
  if (i >= 0 && past[i].day === today && past[i].state !== 'done') i--
  let n = 0
  for (; i >= 0 && past[i].state === 'done'; i--) n++
  return n
}

/** UTC day key (YYYY-MM-DD) for an epoch-ms instant. */
export function utcDay (ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

/**
 * One cell per UTC day of the window: { n, day, state } with state one of
 * 'done' | 'today' | 'missed' | 'future'. A completed today is 'done'.
 * Returns [] for a missing or invalid window, and caps at 366 days.
 */
export function dayCells (win, completedDays, nowMs) {
  const start = Date.parse(win && win.start)
  const end = Date.parse(win && win.end)
  if (!(start < end)) return []
  const done = new Set(Array.isArray(completedDays) ? completedDays : [])
  const today = utcDay(nowMs)
  const cells = []
  for (let t = Date.parse(utcDay(start)), n = 1; t < end && n <= 366; t += DAY_MS, n++) {
    const day = utcDay(t)
    let state
    if (done.has(day)) state = 'done'
    else if (day === today) state = 'today'
    else if (day < today) state = 'missed'
    else state = 'future'
    cells.push({ n, day, state })
  }
  return cells
}

/** 1-based index of today inside the window, clamped to [0, length]; 0 before it starts. */
export function dayIndex (win, nowMs) {
  const cells = dayCells(win, [], nowMs)
  if (!cells.length) return 0
  const today = utcDay(nowMs)
  if (today < cells[0].day) return 0
  const i = cells.findIndex(c => c.day === today)
  return i >= 0 ? i + 1 : cells.length
}

/**
 * Current streak: consecutive completed UTC days ending today, or ending
 * yesterday when today is not done yet (the streak is still alive until the day
 * ends).
 */
export function currentStreak (completedDays, nowMs) {
  const done = new Set(Array.isArray(completedDays) ? completedDays : [])
  let t = Date.parse(utcDay(nowMs))
  if (!done.has(utcDay(t))) t -= DAY_MS
  let n = 0
  while (done.has(utcDay(t))) { n++; t -= DAY_MS }
  return n
}

/**
 * Standings rows → display rows where ties share a rank (competition ranking:
 * 1, 1, 3). Input order is kept; rank = 1 + number of rows with a higher score.
 * O(n log n): one sort of the scores, then a lookup per row.
 */
export function sharedRanks (rows) {
  const list = Array.isArray(rows) ? rows : []
  const score = r => Number(r && r.score) || 0
  const sorted = list.map(score).sort((a, b) => b - a)
  const rankOf = new Map()
  sorted.forEach((v, i) => { if (!rankOf.has(v)) rankOf.set(v, i + 1) })
  return list.map(r => ({ ...r, displayRank: rankOf.get(score(r)) }))
}

/** The instant streaks are measured at: now, but never past the window's end
 *  (so a finished challenge keeps its final streaks instead of decaying to 0). */
export function streakClock (win, nowMs) {
  const end = Date.parse(win && win.end)
  return Number.isFinite(end) ? Math.min(nowMs, end - 1) : nowMs
}

/** The locale for clock times: the visitor's own variant of the page's language when their
 *  browser lists one (en-GB keeps its 24 hours on the English page), else the page's language. */
export function clockLocale (pageLocale, preferred = typeof navigator === 'undefined' ? [] : navigator.languages) {
  const page = String(pageLocale || 'en').toLowerCase()
  return Array.from(preferred || []).find(l => String(l).toLowerCase().split('-')[0] === page) || page
}

/** The next 00:00 UTC after `nowMs`, formatted in the viewer's local time ("02:00"). */
export function localResetTime (nowMs, locale) {
  const next = (Math.floor(nowMs / DAY_MS) + 1) * DAY_MS
  try {
    return new Date(next).toLocaleTimeString(locale || undefined, { hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return new Date(next).toISOString().slice(11, 16) + ' UTC'
  }
}
