import { seriesIdOf, isOfficialChallenge } from '~/utils/arenaCatalog'

/**
 * The photo top section of the Hold Strong challenge page: a hero and one card
 * per hold. Text lives in lang/ under Arena_HS_*. Set times are never written
 * here: each card reads its dose from the served hold_strong_v1 routine, for
 * whichever level is picked.
 */
export const HOLD_STRONG_SERIES = 'def_hold_strong'
export const PHOTO_DIR = '/img/arena/hold-strong-photos/'

// `id` names the lang keys (Arena_HS_Move_<id>, Arena_HS_Alt_<id>); `key` is the
// routine's move key, which also names the photo and the stick figure. `pos` is
// the photo's object-position in the card crop, keeping the person in frame.
// The stick-figure inset sits top-right, clear of the hands and feet in these photos;
// bottom-right only on the doorway push, whose bottom-right corner is bare wall.
export const HOLD_STRONG_MOVES = [
  { key: 'push-up-hold', id: 'PushUp', pos: '60% 50%', inset: 'top' },
  { key: 'split-squat-hold', id: 'SplitSquat', pos: '30% 50%', inset: 'top' },
  { key: 'doorway-push', id: 'Doorway', pos: '100% 50%' },
  { key: 'hollow-body-hold', id: 'Hollow', pos: '55% 50%', inset: 'top' }
]

// Official rounds of the series only (def_hold_strong, def_hold_strong@<date>):
// anyone can name the series as parent_id of their own challenge.
export function isHoldStrong (ch) {
  return isOfficialChallenge(ch) && seriesIdOf(ch) === HOLD_STRONG_SERIES
}

// The challenge's own text comes from the chain, in English only. This gives its translation
// (`key`) while that text is still the one translated, i.e. the English entry; a round with
// other text shows its own. `t` is $t(key, locale).
export function holdStrongCopy (ch, key, served, t) {
  return isHoldStrong(ch) && served === t(key, 'en') ? t(key) : served
}

export function insetCorner (move) {
  return move && move.inset === 'top' ? 'top-right' : 'bottom-right'
}

// The dose of each move in a normalised routine (fromServedRoutine), by move key.
export function dosesByKey (routine) {
  const out = {}
  for (const m of routine ? routine.moves : []) {
    if (m.dose) out[m.key] = m.dose
  }
  return out
}

// "Mon, Wed, Fri" from schedule weekdays (UTC), in the viewer's language.
export function scheduleDaysShort (days, locale) {
  const ref = { sun: 4, mon: 5, tue: 6, wed: 7, thu: 8, fri: 9, sat: 10 } // 1970-01-04 was a Sunday
  const list = Array.isArray(days) ? days.filter(d => ref[d]).sort((a, b) => ref[a] - ref[b]) : []
  const names = list.map(d => {
    try { return new Date(Date.UTC(1970, 0, ref[d])).toLocaleDateString(locale || 'en', { weekday: 'short', timeZone: 'UTC' }) } catch (e) { return d }
  })
  try {
    if (typeof Intl !== 'undefined' && Intl.ListFormat) return new Intl.ListFormat(locale || 'en', { style: 'short', type: 'unit' }).format(names)
  } catch (e) { /* older browser: plain list */ }
  return names.join(', ')
}
