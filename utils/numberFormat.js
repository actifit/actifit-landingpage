/**
 * Numbers in the active site language (nuxt-i18n locale codes: en, de, fr, ar, ...).
 * Arabic keeps Latin digits, as the rest of the site does; only the separators follow
 * the language (de: 129,677).
 */

const TAGS = { ar: 'ar-u-nu-latn' }

export function localeTag (code) {
  return TAGS[code] || code || 'en'
}

/** `n` with at most `digits` decimals; anything that is not a finite number shows as 0. */
export function formatNumber (n, code, digits = 2) {
  const v = Number(n)
  return new Intl.NumberFormat(localeTag(code), { maximumFractionDigits: digits }).format(isFinite(v) ? v : 0)
}

// rounded to `digits` decimals in one direction, so a shown amount never overstates progress
// (value rounded down) or understates what is missing (missing rounded up)
const scaled = (fn) => (n, digits = 3) => {
  const f = Math.pow(10, digits)
  const v = Number(n)
  return isFinite(v) ? fn(Math.round(v * f * 1e6) / 1e6) / f : 0
}
export const roundUp = scaled(Math.ceil)
export const roundDown = scaled(Math.floor)
