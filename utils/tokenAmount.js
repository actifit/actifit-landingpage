/**
 * Amounts typed into a form, as the text an operation carries. Extra decimals are cut, never rounded
 * up past the balance. Null for anything that is not a plain number: empty, negative, 1e5.
 */
export function chainAmount (value, digits = 3) {
  const found = /^(\d*)\.?(\d*)$/.exec(String(value === undefined || value === null ? '' : value).trim())
  if (!found || !(found[1] || found[2])) return null
  const whole = found[1].replace(/^0+(?=\d)/, '') || '0'
  return digits ? `${whole}.${found[2].slice(0, digits).padEnd(digits, '0')}` : whole
}

/** The same for a Hive-Engine token (at most 8 decimals), without closing zeros. */
export function tokenAmount (value, precision = 8) {
  const amount = chainAmount(value, precision)
  return amount && amount.includes('.') ? amount.replace(/\.?0+$/, '') : amount
}
