// Withdrawing always takes SWAP.HIVE (hivepegged/withdraw names no token), so nothing else is offered.
// wallet.vue cannot be loaded by jest: the function is extracted and run.
import fs from 'fs'
import path from 'path'

const src = fs.readFileSync(path.join(__dirname, '../../../../pages/_username/wallet.vue'), 'utf8').replace(/\r\n/g, '\n')
const HEAD = '\n    async proceedWithdrawToken() {'
const from = src.indexOf(HEAD) + HEAD.length
// eslint-disable-next-line no-new-func
const make = new Function('localStorage', 'process', 'window', 'console', `return async function () {${src.slice(from, src.indexOf('\n    },', from))}\n}`)
const withdrawableTokens = JSON.parse(/withdrawableTokens: (\[[^\]]*\])/.exec(src)[1].replace(/'/g, '"'))

async function withdraw (symbol, login) {
  const signed = []
  const keychain = { requestCustomJson: (...a) => signed.push(a[3]) }
  const store = login === 'hivesigner' ? {} : { std_login: '1', acti_login_method: login }
  const vm = {
    withdrawableTokens, selTokenUp: { symbol, balance: 50 }, cur_bchain: 'HIVE', user: { account: { name: 'alice' } }, isHiveauthLogin: login === 'hiveauth',
    $refs: { 'token-powerup-amount': { value: '6' }, 'p-ac-key-trans-token': { value: 'k' } }, $t: (k) => k, $notify: jest.fn(),
    $steemconnect: { sign: (_op, p) => { signed.push(p.json); return '#' } },
    processTrxFunc: async (_op, p) => { signed.push(p.json); return { success: true } },
    setProperNode: () => ({ broadcast: { customJsonAsync: async (...a) => { signed.push(a[4]); return { ref_block_num: 1 } } } })
  }
  const run = make({ getItem: (k) => store[k] || null }, { env: { hiveEngineChainId: 'ssc-mainnet-hive' } }, { location: { origin: 'https://s.io' }, hive_keychain: login === 'keychain' ? keychain : undefined }, { log () {} })
  await Promise.race([run.call(vm), new Promise((resolve) => setTimeout(resolve, 20))])
  return { vm, signed }
}

const LOGINS = ['keychain', 'hiveauth', 'password', 'hivesigner']
it('only SWAP.HIVE is offered', () => expect(withdrawableTokens).toEqual(['SWAP.HIVE']))
it.each(LOGINS.flatMap((l) => ['SWAP.BLURT', 'STEEMP', 'AFIT', undefined].map((s) => [l, s])))('%s: %s signs nothing', async (login, symbol) => {
  const { vm, signed } = await withdraw(symbol, login)
  expect(signed).toEqual([])
  expect([vm.afit_se_power_error_proceeding, vm.afit_se_power_err_msg]).toEqual([true, 'error_performing_operation'])
})
it.each(LOGINS)('%s: SWAP.HIVE still goes to the signer once', async (login) => {
  const { signed } = await withdraw('SWAP.HIVE', login)
  expect(signed).toHaveLength(1)
  expect(JSON.parse(signed[0])).toMatchObject({ contractAction: 'withdraw', contractPayload: { quantity: '6' } })
})
