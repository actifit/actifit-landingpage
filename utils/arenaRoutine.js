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

// Still frame (used when the viewer asks for reduced motion).
export function moveArtUrl (move) {
  return '/img/arena/moves/' + move.key + '.svg'
}

// Animated loop of the move (animated WebP, ~4 s), so people see how it is done.
// size 'sm' = 168 px for the 84 px move cards; default 360 px for the player.
export function moveLoopUrl (move, size) {
  return '/img/arena/moves/' + move.key + (size === 'sm' ? '-sm' : '') + '.webp'
}

/** True when the challenge is scored by self-reported daily check-ins. */
export function isRoutineChallenge (ch) {
  return !!(ch && ch.scoring && ch.scoring.metric === 'routine_completion')
}

/** The routine content for a challenge (only the mobility routine exists today). */
export function routineFor (ch) {
  return isRoutineChallenge(ch) ? MOBILITY_ROUTINE : null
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

/** The next 00:00 UTC after `nowMs`, formatted in the viewer's local time ("02:00"). */
export function localResetTime (nowMs, locale) {
  const next = (Math.floor(nowMs / DAY_MS) + 1) * DAY_MS
  try {
    return new Date(next).toLocaleTimeString(locale || undefined, { hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return new Date(next).toISOString().slice(11, 16) + ' UTC'
  }
}
