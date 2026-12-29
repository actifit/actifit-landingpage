// jsdom's Uint8Array is not the one Node's Buffer extends, so web3's checksum hashing goes wrong:
// use Buffer's own, before web3 loads
global.Uint8Array = Object.getPrototypeOf(Buffer)
const { isBscAddress } = require('~/utils/bscAddress')

describe('isBscAddress', () => {
  test.each([
    '0x' + 'ab3'.repeat(13) + 'c',
    '0x' + 'AB3'.repeat(13) + 'C',
    '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'
  ])('accepts an address (%s)', (text) => expect(isBscAddress(text)).toBe(true))

  test.each([
    ['empty', ''],
    ['no value', undefined],
    ['no 0x', 'ab3'.repeat(13) + 'c'],
    ['too short', '0x' + 'a'.repeat(39)],
    ['too long', '0x' + 'a'.repeat(41)],
    ['a 64-hex key', '0x' + 'a'.repeat(64)],
    ['a key-shaped text', '5J' + 'x'.repeat(49)],
    ['a password-shaped text', 'P5' + 'x'.repeat(50)],
    ['a wrong checksum', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD']
  ])('refuses %s', (_name, text) => expect(isBscAddress(text)).toBe(false))
})
