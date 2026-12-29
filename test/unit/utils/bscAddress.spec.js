// jsdom's Uint8Array is not the one Node's Buffer extends, so web3's checksum hashing goes wrong:
// use Buffer's own, before web3 loads
global.Uint8Array = Object.getPrototypeOf(Buffer)
const { bscAddress } = require('~/utils/bscAddress')

const LOWER = 'ab3'.repeat(13) + 'c'
const CHECKSUMMED = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'

describe('bscAddress', () => {
  test.each([
    ['0x' + LOWER, '0x' + LOWER],
    ['0x' + LOWER.toUpperCase(), '0x' + LOWER.toUpperCase()],
    ['0X' + LOWER, '0x' + LOWER],
    [LOWER, '0x' + LOWER],
    [` 0x${LOWER}\n`, '0x' + LOWER],
    [CHECKSUMMED, CHECKSUMMED]
  ])('%j is the address %s', (text, address) => expect(bscAddress(text)).toBe(address))

  test.each([
    ['empty', ''],
    ['no value', undefined],
    ['not a text', { a: 1 }],
    ['too short', '0x' + 'a'.repeat(39)],
    ['too long', '0x' + 'a'.repeat(41)],
    ['a 64-hex key', '0x' + 'a'.repeat(64)],
    ['a key-shaped text', '5J' + 'x'.repeat(49)],
    ['a password-shaped text', 'P5' + 'x'.repeat(50)],
    ['a wrong checksum', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD']
  ])('refuses %s', (_name, text) => expect(bscAddress(text)).toBe(null))
})
