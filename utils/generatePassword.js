/** A new master password: multip * 13 (at most) characters from the browser's secure generator. */
export function generatePassword (multip) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = new Uint8Array(multip * 13)
  window.crypto.getRandomValues(bytes)
  // 252 is the largest multiple of 36 below 256: dropping higher bytes keeps every character equally likely
  return Array.from(bytes).filter((b) => b < 252).map((b) => alphabet[b % 36]).join('')
}
