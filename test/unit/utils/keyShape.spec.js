import { hasHiveKey, looksLikeKey, valueHasHiveKey, isNameStart } from '~/utils/keyShape'
import { generatePassword } from '~/utils/generatePassword'

// made-up text with the right shape only (the checksums are wrong)
const WIF = '5J' + 'x'.repeat(49)
const HEX = 'ab'.repeat(32)

describe('a Hive key or generated password in a text', () => {
  it.each([
    ['a key', WIF], ['a generated password', 'P' + WIF], ['inside a sentence', `my key is ${WIF}, thanks`],
    ['in quotes', `"${WIF}"`], ['on its own line', `a\n${WIF}\nb`], ['after an escaped line break', JSON.stringify(`a\n${WIF}\nb`)]
  ])('%s is found', (_n, text) => {
    expect(hasHiveKey(text)).toBe(true)
    expect(looksLikeKey(text)).toBe(true)
  })

  it.each([
    ['empty', ''], ['no text', undefined], ['a number', 5], ['ordinary text', 'walked 10000 steps today'],
    ['a public key', 'STM' + WIF], ['one character short', WIF.slice(1)], ['part of a longer word', WIF + 'x'],
    ['an encrypted memo', '#' + 'x'.repeat(20) + WIF + 'x'.repeat(40)], ['an address', '0x' + 'ab'.repeat(20)],
    ['a signature', 'ab'.repeat(65)]
  ])('%s is not', (_n, text) => {
    expect(hasHiveKey(text)).toBe(false)
    expect(looksLikeKey(text)).toBe(false)
  })

  it('64 hex characters count for memos and searches, not for posts (a file hash)', () => {
    for (const text of [HEX, HEX.toUpperCase(), '0x' + HEX, `memo ${HEX}`]) {
      expect(looksLikeKey(text)).toBe(true)
      expect(hasHiveKey(text)).toBe(false)
    }
  })
})

describe('a password made by our own pages', () => {
  if (!window.crypto) Object.defineProperty(window, 'crypto', { value: require('crypto').webcrypto, configurable: true })
  // how the password page made them before
  const older = () => Array.from({ length: 4 }, () => Math.random().toString(36).substr(2, 13)).join('')

  it.each([['now', () => generatePassword(4)], ['before', older]])('made %s: found in memos and searches', (_n, make) => {
    const made = Array.from({ length: 2000 }, make).filter((p) => p.length >= 40)
    expect(made.length).toBeGreaterThan(1900)
    // a random password has the shape of a coin address about once in 10,000
    expect(made.filter((p) => !looksLikeKey(p) || !looksLikeKey(`my password: ${p}.`)).length).toBeLessThan(10)
    expect(hasHiveKey(made[0])).toBe(false) // posts are not checked for these
  })
  it.each([
    ['a BSC address', '0x' + 'ab3'.repeat(13) + 'c'], ['a Bitcoin address', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'],
    ['a Cosmos-style address', 'cosmos1' + 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.repeat(2).slice(0, 38)], ['a transaction id', 'ab12'.repeat(10)],
    ['an address with a newer prefix', 'stars1' + 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.repeat(2).slice(0, 38)],
    ['a Bitcoin Cash address', 'bitcoincash:qpm2qsznhks23z7629mms6s0cwef74vcwvy22gdx6a'], ['an eCash address', 'qpm2qsznhks23z7629mms6s0cwef74vcwvrqekrq9w'],
    ['a Filecoin address', 'f1' + 'abjxfbp274xpdqcpuaykwkfb43omjotacm2p3za'], ['an XDC address', 'xdc' + 'ab3'.repeat(13) + 'c'],
    ['a long word', 'a'.repeat(45)], ['a post address', 'my-morning-walk-of-10000-steps-around-the-lake-in-december'], ['numbers', '1'.repeat(45)]
  ])('%s is not one', (_n, text) => expect(looksLikeKey(text)).toBe(false))
})

describe('valueHasHiveKey', () => {
  it('looks inside operations', () => {
    expect(valueHasHiveKey([['comment', { title: 'x', body: `hi ${WIF}` }]])).toBe(true)
    expect(valueHasHiveKey([['custom_json', { json: JSON.stringify({ memo: WIF }) }]])).toBe(true)
    expect(valueHasHiveKey([['comment', { title: 'x', body: 'hi' }], ['vote', { weight: 1 }]])).toBe(false)
    expect(valueHasHiveKey(null)).toBe(false)
  })
  it('a value that contains itself ends', () => {
    const loop = {}
    loop.self = loop
    expect(valueHasHiveKey(loop)).toBe(false)
  })
})

describe('isNameStart', () => {
  it.each(['a', 'ali', 'Alice', '@alice', 'my-name.two', 'a'.repeat(16)])('%s can be a name', (t) => expect(isNameStart(t)).toBe(true))
  it.each(['', undefined, 'a'.repeat(17), WIF, 'P' + WIF, HEX, 'two words', '1abc', 'a/b'])('%s cannot', (t) => expect(isNameStart(t)).toBe(false))
})
