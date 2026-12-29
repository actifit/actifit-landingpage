/**
 * Text that has the shape of a private key or a generated Hive password. For fields that end up
 * public (memos, posts, searches): what is found stays in the browser. Shape only, nothing is
 * decoded, stored or logged. No lookbehind: older Safari cannot parse it.
 */

// a private key in its usual form (51 characters), or a generated password (P in front of one)
const WIF = /(^|[^A-Za-z0-9])P?5[HJK][1-9A-HJ-NP-Za-km-z]{49}(?![A-Za-z0-9])/
// 64 hex characters, with or without 0x
const HEX_KEY = /(^|[^A-Za-z0-9])(0x)?[0-9a-f]{64}(?![A-Za-z0-9])/i
// a password made by our own sign-up and password pages: 40 to 53 lower-case letters and digits, with
// a digit and a letter past f. Not a 0x address, nor another coin's (bc1q..., ltc1q..., cosmos1...)
const SITE_PASSWORD = /(^|[^A-Za-z0-9])(?!0x[0-9a-f]{40}(?![a-z0-9]))(?!(bc|ltc|bnb|cosmos|osmo|celestia|inj|thor|maya|kava|terra|dydx|noble|sei)1[ac-hj-np-z02-9]{38,39}(?![a-z0-9]))(?=[a-z0-9]*[g-z])(?=[a-z0-9]*[0-9])[a-z0-9]{40,53}(?![A-Za-z0-9])/

/** A Hive key or generated password. For posts and comments, where a 64-hex text can be a file hash. */
export function hasHiveKey (text) {
  // JSON inside an operation has its line breaks escaped: the "n" of "\n" is not part of the word
  return typeof text === 'string' && WIF.test(text.replace(/\\[nrtbf]/g, ' '))
}

/** The same, 64 hex characters (a raw private key) or a password this site made. For memos and searches. */
export function looksLikeKey (text) {
  return hasHiveKey(text) || (typeof text === 'string' && (HEX_KEY.test(text) || SITE_PASSWORD.test(text)))
}

/** Whether any text inside a value (operations, call arguments) holds a Hive key. */
export function valueHasHiveKey (value, depth = 0) {
  if (typeof value === 'string') return hasHiveKey(value)
  if (!value || typeof value !== 'object' || depth > 10) return false
  return Object.keys(value).some((k) => valueHasHiveKey(value[k], depth + 1))
}

/** Whether the text can be (the start of) a Hive account name; nothing else is looked up. */
export function isNameStart (text) {
  return typeof text === 'string' && /^@?[a-z][a-z0-9.-]{0,15}$/i.test(text)
}
