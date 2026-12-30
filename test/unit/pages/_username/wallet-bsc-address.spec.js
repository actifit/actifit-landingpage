// The BSC wallet form: only an address leaves the browser or is shown. wallet.vue cannot be loaded
// by jest (see wallet-total.spec.js), so its functions are extracted and run with stubs.
import fs from 'fs'
import path from 'path'

// see bscAddress.spec.js
global.Uint8Array = Object.getPrototypeOf(Buffer)
const { bscAddress } = require('~/utils/bscAddress')
const { looksLikeKey } = require('~/utils/keyShape')
const { isValidHiveAccountName } = require('~/utils/hiveAccount')
const { chainAmount, tokenAmount } = require('~/utils/tokenAmount')

const src = fs.readFileSync(path.join(__dirname, '../../../../pages/_username/wallet.vue'), 'utf8').replace(/\r\n/g, '\n')
const NAMES = ['bscAddress', 'looksLikeKey', 'isValidHiveAccountName', 'badActors', 'ethereum', 'web3', 'fetch', 'localStorage', 'Headers', 'process', 'console', 'confirm', 'chainAmount']
function method (head) {
  const start = src.indexOf(`\n    ${head} {\n`)
  if (start < 0) throw new Error(`${head} not found`)
  const from = src.indexOf('{\n', start) + 1
  const arg = /\((\w*)\)/.exec(head)[1]
  // eslint-disable-next-line no-new-func
  return new Function(...NAMES, `return async function (${arg}) {${src.slice(from, src.indexOf('\n    },', from))}\n}`)
}

const ADDRESS = '0x' + 'ab3'.repeat(13) + 'c'
const KEY = '5J' + 'x'.repeat(49)
const KEYS = [KEY, 'P' + KEY, 'a'.repeat(64)]

function setup (value, extra = {}, { ethereum = true, request, replies = {} } = {}) {
  const input = { value }
  const io = {
    request: jest.fn(request || (async () => [ADDRESS])),
    sign: jest.fn(async () => '0xsign'),
    fetch: jest.fn(async (url) => ({ json: async () => replies[url.pathname.split('/')[1]] || { success: true, status: 'success' } })),
    log: jest.fn(),
    broadcast: jest.fn(async () => ({ success: true, txID: 't1' }))
  }
  const vm = {
    $refs: { 'bsc-wallet-address': input }, error_wallet: '', bsc_wallet_address: '', bsc_wallet_typed: value, getBalance: jest.fn(), $t: (k) => k,
    $gateMessage: () => '', $notify: jest.fn(), generatePassword: () => 'nonce', user: { account: { name: 'alice' } },
    processTrxFunc: io.broadcast, typedTokenAmount: (ref) => tokenAmount(vm.$refs[ref].value), signFailed: jest.fn(), ...extra
  }
  const env = [bscAddress, looksLikeKey, isValidHiveAccountName, [], ethereum ? { request: io.request } : undefined, { eth: { personal: { sign: io.sign } } }, io.fetch,
    { getItem: () => 'token' }, class {}, { env: { actiAppUrl: 'https://bot.test/' } }, { log: io.log, error: io.log }, () => true, chainAmount]
  return { vm, io, input, call: (head, ...args) => method(head)(...env).apply(vm, args) }
}
const UPDATE = 'async updateWalletAddress()'
const paths = (io) => io.fetch.mock.calls.map(([url]) => url.pathname.split('/')[1])

it('the page imports the helpers the form uses', () => {
  expect(src).toContain("import { bscAddress } from '~/utils/bscAddress';")
  expect(src).toContain("import { looksLikeKey } from '~/utils/keyShape';")
  expect(src).toContain("import { isValidHiveAccountName } from '~/utils/hiveAccount';")
  expect(src).toContain('ref="bsc-wallet-address"')
  expect(src).toMatch(/:value="this.getWalletAddress\(\)"\s+@input="bsc_wallet_typed = \$event.target.value"/)
})

describe.each([['password login', {}], ['Keychain login', { isKeychainLogin: true }]])('%s', (_name, extra) => {
  it.each([...KEYS, 'P5' + 'x'.repeat(50), 'some text', ADDRESS + '0'])('refuses and clears %s', async (text) => {
    const { vm, io, input, call } = setup(text, extra)
    await call(UPDATE)
    expect(vm.error_wallet).toBe('wallet_address_only')
    expect([input.value, vm.bsc_wallet_typed]).toEqual(['', ''])
    for (const fn of Object.values(io)) expect(fn).not.toHaveBeenCalled()
  })

  it.each([` ${ADDRESS} `, ADDRESS.replace('0x', '0X'), ADDRESS.slice(2)])('%j is signed, sent and shown as the address', async (text) => {
    const { vm, io, call } = setup(text, extra)
    await call(UPDATE)
    expect(vm.error_wallet).toBe('')
    expect(io.sign).toHaveBeenCalledWith('nonce', ADDRESS, '')
    expect(paths(io)).toEqual(extra.isKeychainLogin ? ['verifySignBSCAddKeychain'] : ['verifySignBSCAdd', 'storeUserWalletAddress'])
    for (const [url] of io.fetch.mock.calls) expect(url.searchParams.get('wallet')).toBe(ADDRESS)
    if (extra.isKeychainLogin) {
      const [name, params] = io.broadcast.mock.calls[0]
      expect([name, params.id, JSON.parse(params.json)]).toEqual(['custom_json', 'actifit-bsc-wallet', { wallet: ADDRESS }])
    }
    expect([vm.bsc_wallet_address, vm.bsc_wallet_typed]).toEqual([ADDRESS, null])
    expect(vm.getBalance).toHaveBeenCalledTimes(1)
  })

  it('what is typed while an address is being saved stays', async () => {
    const { vm, call } = setup(ADDRESS, extra)
    vm.generatePassword = () => { Promise.resolve().then(() => { vm.bsc_wallet_typed = '0xnew' }); return 'nonce' }
    await call(UPDATE)
    expect([vm.bsc_wallet_address, vm.bsc_wallet_typed]).toEqual([ADDRESS, '0xnew'])
  })

  it('without a wallet extension it says so and keeps what was typed', async () => {
    const { vm, io, input, call } = setup(ADDRESS, extra, { ethereum: false })
    await call(UPDATE)
    expect(vm.error_wallet).toBe('wallet_extension_missing')
    expect([input.value, vm.bsc_wallet_typed]).toEqual([ADDRESS, ADDRESS])
    for (const fn of Object.values(io)) expect(fn).not.toHaveBeenCalled()
  })

  it('a request refused in the wallet shows an error and sends nothing', async () => {
    const { vm, io, call } = setup(ADDRESS, extra, { request: async () => { throw new Error('rejected') } })
    await call(UPDATE)
    expect([vm.error_wallet, vm.bsc_wallet_typed]).toEqual(['error_saving_wallet', ADDRESS])
    expect(io.fetch).not.toHaveBeenCalled()
    expect(vm.bsc_wallet_address).toBe('')
  })

  it('an address the server refuses is not shown as saved', async () => {
    const refused = { error: 'no', status: 'error' }
    const { vm, call } = setup(ADDRESS, extra, { replies: { verifySignBSCAddKeychain: refused, storeUserWalletAddress: refused } })
    await call(UPDATE)
    expect(vm.bsc_wallet_address).toBe('')
    expect(vm.getBalance).not.toHaveBeenCalled()
  })
})

describe('showing the stored wallet', () => {
  it.each([[null, 'stored'], ['', ''], ['0xhalf', '0xhalf']])('the field, with %j typed, shows %j', async (typed, shown) => {
    expect(await setup('', { bsc_wallet_typed: typed, bsc_wallet_address: 'stored' }).call('getWalletAddress()')).toBe(shown)
  })
  const SET = 'setUserWalletAddress(json)'
  it('the first valid address is shown', async () => {
    const { vm, call } = setup('')
    await call(SET, [{ wallet: 'some text' }, null, { wallet: ADDRESS }])
    expect(vm.bsc_wallet_address).toBe(ADDRESS)
    expect(vm.getBalance).toHaveBeenCalledTimes(1)
  })
  it.each([[[{ wallet: KEY }]], [[]], [{ error: 'x' }], [null]])('%j shows nothing', async (json) => {
    const { vm, call } = setup('')
    await call(SET, json)
    expect(vm.bsc_wallet_address).toBe('')
    expect(vm.getBalance).not.toHaveBeenCalled()
  })
})

describe('Reset', () => {
  const RESET = 'async deleteWalletAddress()'
  it.each([ADDRESS, ''])('removes the stored entry, also when none is shown (%j)', async (shown) => {
    const { vm, io, input, call } = setup(shown, { bsc_wallet_address: shown, afitBalanceBSC: '5', error_wallet: 'old' })
    await call(RESET)
    expect(paths(io)).toEqual(['deleteUserWalletAddress'])
    expect([vm.bsc_wallet_address, input.value, vm.afitBalanceBSC, vm.error_wallet]).toEqual(['', '', 0, ''])
  })
  it('drops the typed text too', async () => {
    const { vm, call } = setup('0xhalf', { bsc_wallet_address: ADDRESS })
    await call(RESET)
    expect(vm.bsc_wallet_typed).toBe(null)
  })
  it('closing the form or changing the account drops the typed text', () => {
    expect(src).toContain('    afitActivityMode() { this.bsc_wallet_typed = null;')
    expect(src).toContain("    'user.account.name'() { this.bsc_wallet_typed = null;")
  })
  it('a refused reset keeps the address', async () => {
    const { vm, call } = setup(ADDRESS, { bsc_wallet_address: ADDRESS }, { replies: { deleteUserWalletAddress: { error: 'no' } } })
    await call(RESET)
    expect([vm.bsc_wallet_address, vm.error_wallet]).toEqual([ADDRESS, 'error_resetting_wallet'])
  })
})

describe('memos', () => {
  it.each(['async proceedRemoveSavings()', 'async proceedTransferSavings()', 'async proceedTransfer()'])('%s refuses a key', async (head) => {
    for (const key of KEYS) {
      const { vm, io, call } = setup('', { isStdLogin: true })
      vm.$refs['transfer-memo'] = { value: `for you ${key}` }
      await call(head)
      expect([vm.error_proceeding, vm.error_msg]).toEqual([true, 'key_in_text'])
      expect(io.fetch).not.toHaveBeenCalled()
    }
  })
  it('a token transfer refuses a key', async () => {
    for (const key of KEYS) {
      const { vm, call } = setup('', { selTokenUp: { balance: 5 } })
      Object.assign(vm.$refs, { 'token-powerup-amount': { value: '1' }, 'token-target-account': { $refs: { input: { value: 'bob' } } }, 'token-transfer-memo': { value: key } })
      await call('async proceedTransferToken()')
      expect([vm.afit_se_power_error_proceeding, vm.afit_se_power_err_msg]).toEqual([true, 'key_in_text'])
    }
  })
})

describe('the recipient has to be an account name', () => {
  const BAD = [...KEYS, 'k3x9'.repeat(12), 'two words', 'a@b', '@bob']
  const transfer = (to) => {
    const s = setup('', { isKeychainLogin: true, transferType: 'HIVE', confirmCompletion: jest.fn() })
    Object.assign(s.vm.$refs, { 'transfer-memo': { value: 'hi' }, 'transfer-amount': { value: '1' }, 'transfer-recipient': { $refs: { input: { value: to } } } })
    return s
  }
  it.each(['async proceedTransferSavings()', 'async proceedTransfer()'])('%s', async (head) => {
    for (const to of BAD) {
      const { vm, call } = transfer(to)
      vm.$steemconnect = { sign: jest.fn() }
      await call(head)
      expect([vm.error_proceeding, vm.error_msg]).toEqual([true, 'invalid_account_name'])
      expect(vm.$steemconnect.sign).not.toHaveBeenCalled()
    }
  })
  it('a savings transfer to a name goes on', async () => {
    const { vm, io } = transfer(' Bob.two ')
    window.hive_keychain = {}
    const run = method('async proceedTransferSavings()')
    const store = { getItem: (k) => (k === 'acti_login_method' ? 'keychain' : 'token') }
    const env = NAMES.map((n) => ({ looksLikeKey, isValidHiveAccountName, badActors: [], localStorage: store, console: { log () {} }, chainAmount }[n]))
    await run(...env).call(vm)
    delete window.hive_keychain
    expect(io.broadcast.mock.calls[0][1]).toMatchObject({ to: 'bob.two', amount: '1.000 HIVE' })
  })
  it('a token transfer', async () => {
    for (const to of BAD) {
      const { vm, io, call } = setup('', { selTokenUp: { balance: 5 } })
      Object.assign(vm.$refs, { 'token-powerup-amount': { value: '1' }, 'token-target-account': { $refs: { input: { value: to } } }, 'token-transfer-memo': { value: '' } })
      await call('async proceedTransferToken()')
      expect([vm.afit_se_power_error_proceeding, vm.afit_se_power_err_msg]).toEqual([true, 'invalid_account_name'])
      expect(io.broadcast).not.toHaveBeenCalled()
    }
  })
})

it.each(['wallet_address_only', 'wallet_extension_missing', 'key_in_text', 'invalid_account_name'])('every language has %s', (key) => {
  const dir = path.join(__dirname, '../../../../lang')
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    expect(fs.readFileSync(path.join(dir, file), 'utf8')).toMatch(new RegExp(`^ {2}${key}: '.+',\\r?$`, 'm'))
  }
})
