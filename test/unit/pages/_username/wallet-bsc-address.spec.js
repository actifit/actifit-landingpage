// The BSC wallet form: only an address leaves the browser. wallet.vue cannot be loaded by jest
// (see wallet-total.spec.js), so updateWalletAddress is extracted and run with stubs.
import fs from 'fs'
import path from 'path'
import { isBscAddress } from '~/utils/bscAddress'

const src = fs.readFileSync(path.join(__dirname, '../../../../pages/_username/wallet.vue'), 'utf8').replace(/\r\n/g, '\n')
const start = src.indexOf('    async updateWalletAddress() {')
const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n    },', start))
// eslint-disable-next-line no-new-func
const fn = new Function('isBscAddress', 'ethereum', 'web3', 'fetch', 'localStorage', 'Headers', 'process', 'console', `return (async () => {${body}})()`)

const ADDRESS = '0x' + 'ab3'.repeat(13) + 'c'

function run (value, extra = {}) {
  const input = { value }
  const io = {
    request: jest.fn(async () => [ADDRESS]),
    sign: jest.fn(async () => '0xsign'),
    fetch: jest.fn(async () => ({ json: async () => ({ success: true, status: 'success' }) })),
    log: jest.fn(),
    broadcast: jest.fn(async () => ({ success: true, txID: 't1' }))
  }
  const vm = {
    $refs: { 'bsc-wallet-address': input }, error_wallet: '', $t: (k) => k, $gateMessage: () => '', $notify: jest.fn(),
    generatePassword: () => 'nonce', user: { account: { name: 'alice' } }, processTrxFunc: io.broadcast, ...extra
  }
  const done = fn.call(vm, isBscAddress, { request: io.request }, { eth: { personal: { sign: io.sign } } }, io.fetch,
    { getItem: () => 'token' }, class {}, { env: { actiAppUrl: 'https://bot.test/' } }, { log: io.log, error: io.log })
  return done.then(() => ({ vm, io, input }))
}

it('extracts the function', () => expect(start).toBeGreaterThan(0))

describe.each([['password login', {}], ['Keychain login', { isKeychainLogin: true }]])('%s', (_name, extra) => {
  it.each(['5J' + 'x'.repeat(49), 'P5' + 'x'.repeat(50), 'a'.repeat(64), 'some text', ADDRESS + '0'])('refuses and clears %s', async (text) => {
    const { vm, io, input } = await run(text, extra)
    expect(vm.error_wallet).toBe('wallet_address_only')
    expect(input.value).toBe('')
    for (const call of Object.values(io)) expect(call).not.toHaveBeenCalled()
  })

  it('an address, spaces around it removed, is signed and sent', async () => {
    const { vm, io } = await run(` ${ADDRESS} `, extra)
    expect(vm.error_wallet).toBe('')
    expect(io.sign).toHaveBeenCalledWith('nonce', ADDRESS, '')
    const urls = io.fetch.mock.calls.map(([url]) => url)
    expect(urls.map((u) => u.pathname.split('/')[1])).toEqual(extra.isKeychainLogin ? ['verifySignBSCAddKeychain'] : ['verifySignBSCAdd', 'storeUserWalletAddress'])
    for (const url of urls) expect(url.searchParams.get('wallet')).toBe(ADDRESS)
  })
})

it('every language has the message', () => {
  const dir = path.join(__dirname, '../../../../lang')
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    expect(fs.readFileSync(path.join(dir, file), 'utf8')).toMatch(/^ {2}wallet_address_only: '.+',\r?$/m)
  }
})
