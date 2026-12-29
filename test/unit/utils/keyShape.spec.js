import { hasHiveKey, looksLikeKey, valueHasHiveKey, isNameStart } from '~/utils/keyShape'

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
