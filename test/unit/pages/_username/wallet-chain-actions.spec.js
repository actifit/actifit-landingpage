// What the wallet asks the user to sign for power ups, delegations, savings and Hive-Engine tokens, for
// each way of signing in. wallet.vue cannot be loaded by jest: its functions are extracted and run.
import fs from 'fs'
import path from 'path'
import Vue from 'vue/dist/vue.common.js'
const { isValidHiveAccountName } = require('~/utils/hiveAccount')
const { chainAmount, tokenAmount } = require('~/utils/tokenAmount')

const src = fs.readFileSync(path.join(__dirname, '../../../../pages/_username/wallet.vue'), 'utf8').replace(/\r\n/g, '\n')
const ENGINE = 'ssc-mainnet-hive'
const NAMES = ['isValidHiveAccountName', 'looksLikeKey', 'badActors', 'fetch', 'localStorage', 'process', 'console', 'confirm', 'window', 'setTimeout', 'chainAmount', 'tokenAmount']
function method (name) {
  const [, args] = new RegExp(`\\n    async ${name}\\((\\w*)\\) \\{\\n`).exec(src)
  const from = src.indexOf('{\n', src.indexOf(`\n    async ${name}(`)) + 1
  // eslint-disable-next-line no-new-func
  return new Function(...NAMES, `return async function (${args}) {${src.slice(from, src.indexOf('\n    },', from))}\n}`)
}

// the small methods the forms call, taken from the page as they are
const HELPERS = ['signOnce', 'typedTokenAmount', 'signFailed', 'refuseOtherChain', 'signReturnUrl', 'engineSignLink']
function helpers (env) {
  const text = HELPERS.map((name) => {
    const from = src.search(new RegExp(`\\n    (async )?${name}\\(`)) + 1
    return src.slice(from, src.indexOf('\n    },', from)) + '\n    }'
  })
  // eslint-disable-next-line no-new-func
  return new Function(...NAMES, `return { ${text.join(',')} }`)(...env)
}

const TOKEN = { symbol: 'AFIT', stake: 100, balance: 100 }
const fields = (recipient) => Object.fromEntries(Object.entries({
  'powerup-recipient': recipient, 'powerup-amount': '2', 'p-ac-key-up': 'k',
  'delegate-recipient': recipient, 'delegate-amount': '2', 'p-ac-key-delg': 'k',
  'transfer-amount': '2', 'transfer-memo': 'm', 'p-ac-key-trans': 'k',
  'token-delegate-recipient': recipient, 'token-powerup-amount': '2', 'p-ac-key-trans-token': 'k'
}).map(([k, value]) => [k, { value }]))

// runs one form with one login and returns what reached the signer
async function run (name, login, recipient = ' Bob ', { arg, confirmed = true, bad = [], values = {}, chain: shown = 'HIVE', fail = false } = {}) {
  const signed = []
  const add = (what) => (...a) => { signed.push([what, ...a]); return fail ? Promise.reject(new Error('no')) : Promise.resolve({ ref_block_num: 1 }) }
  const chain = {}
  for (const m of ['transferToVesting', 'delegateVestingShares', 'customJson', 'transferToSavings', 'transfer', 'transferFromSavings', 'withdrawVesting', 'cancelTransferFromSavings']) chain[m + 'Async'] = add(m)
  const keychain = {}
  for (const m of ['requestPowerUp', 'requestDelegation', 'requestCustomJson', 'requestTransfer', 'requestPowerDown']) keychain[m] = add(m)
  const confirm = jest.fn(() => confirmed)
  const store = login === 'hivesigner' ? {} : { std_login: '1', acti_login_method: login }
  const vm = {
    $refs: { ...fields(recipient), 'transfer-recipient': { $refs: { input: { value: recipient } } }, 'token-target-account': { $refs: { input: { value: recipient } } } }, user: { account: { name: 'alice' } }, selTokenUp: TOKEN, cur_bchain: shown, transferType: 'HBD', tokenPrecision: { AFIT: 3 },
    isKeychainLogin: login === 'keychain', isHiveauthLogin: login === 'hiveauth', isStdLogin: login !== 'hivesigner',
    $t: (k) => k, localePath: (p) => '/ar' + p, $notify: jest.fn(), confirmCompletion: jest.fn(), fetchRCDelegations: jest.fn(),
    steemPowerToVests: async (v) => v * 1000, setProperNode: () => ({ broadcast: chain }),
    $steemconnect: { sign: (...a) => { signed.push(a.slice(0, 2)); vm.returnUrl = a[2]; return '#' } },
    processTrxFunc: async (op, params, active) => { signed.push([op, params, !!active]); return { success: !fail } }
  }
  const win = { location: { origin: 'https://site.test' }, open: jest.fn(), hive_keychain: login === 'keychain' ? keychain : undefined }
  const env = [isValidHiveAccountName, () => false, bad, async () => ({ json: async () => ({}) }), { getItem: (k) => store[k] || null },
    { env: { exchangesList: [], hiveEngineChainId: ENGINE, actiAppUrl: 'https://bot.test/' } }, { log () {}, error () {} }, confirm, win, () => {}, chainAmount, tokenAmount]
  for (const [k, fn] of Object.entries(helpers(env))) vm[k] = fn.bind(vm)
  for (const [k, value] of Object.entries(values)) vm.$refs[k] = { value }
  // Keychain branches return a promise that never settles: the request is made before the first wait
  await Promise.race([method(name)(...env).call(vm, arg), new Promise((resolve) => setTimeout(resolve, 20))])
  return { vm, signed, confirm }
}

describe('the recipient', () => {
  const forms = [['proceedPowerUp', 'error_msg'], ['proceedDelegation', 'error_msg'], ['proceedRCDelegation', 'error_msg'], ['proceedDelegateToken', 'afit_se_power_err_msg']]
  const logins = ['keychain', 'hiveauth', 'password', 'hivesigner']
  it.each(forms.flatMap(([f, e]) => logins.map((l) => [f, l, e])))('%s with %s refuses a text that is no account name', async (form, login, error) => {
    for (const text of ['5J' + 'x'.repeat(49), 'a b', 'ab', 'x"}']) {
      const { vm, signed } = await run(form, login, text)
      expect(signed).toEqual([])
      if (!(form === 'proceedRCDelegation' && login === 'hivesigner')) expect(vm[error]).toBe('invalid_account_name')
    }
  })
})

describe('power up goes to the typed account, in HIVE', () => {
  it.each([
    ['keychain', ['requestPowerUp', 'alice', 'bob', '2.000', expect.any(Function)]],
    ['hiveauth', ['transfer_to_vesting', { from: 'alice', to: 'bob', amount: '2.000 HIVE' }, true]],
    ['password', ['transferToVesting', 'k', 'alice', 'bob', '2.000 HIVE']],
    ['hivesigner', ['transfer-to-vesting', { from: 'alice', to: 'bob', amount: '2.000 HIVE', auto_return: true }]]
  ])('%s', async (login, expected) => {
    expect((await run('proceedPowerUp', login)).signed).toEqual([expected])
  })
  it('asks before powering up a known bad account, and stops on no', async () => {
    const { signed, confirm } = await run('proceedPowerUp', 'keychain', 'bob', { bad: ['bob'], confirmed: false })
    expect(confirm).toHaveBeenCalledWith('confirm_bad_actor_transfer')
    expect(signed).toEqual([])
  })
})

it('delegations go to the cleaned name', async () => {
  expect((await run('proceedDelegation', 'keychain')).signed[0].slice(0, 5)).toEqual(['requestDelegation', 'alice', 'bob', '2.000', 'HP'])
  expect((await run('proceedDelegation', 'hiveauth')).signed[0][1].delegatee).toBe('bob')
  expect((await run('proceedDelegation', 'password')).signed[0][3]).toBe('bob')
  expect(JSON.parse((await run('proceedRCDelegation', 'keychain')).signed[0][1].json)[1].delegatees).toEqual(['bob'])
})

it('HiveSigner moves to savings, not to the balance', async () => {
  const { signed } = await run('proceedTransferSavings', 'hivesigner')
  expect(signed[0][0]).toBe('transfer-to-savings')
  expect(signed[0][1]).toMatchObject({ from: 'alice', to: 'bob', amount: '2.000 HBD' })
})

describe('token delegation: the same action for every login', () => {
  const read = (login, [first]) => {
    if (login === 'keychain') return [first[2], JSON.parse(first[4])]
    if (login === 'password') return [first[4], JSON.parse(first[5])]
    return [first[1].id, JSON.parse(first[1].json)]
  }
  it.each(['keychain', 'hiveauth', 'password', 'hivesigner'])('%s', async (login) => {
    const [id, json] = read(login, (await run('proceedDelegateToken', login)).signed)
    expect([id, json.contractName, json.contractAction]).toEqual([ENGINE, 'tokens', 'delegate'])
    expect(json.contractPayload).toMatchObject({ to: 'bob', symbol: 'AFIT', quantity: '2' })
    const arg = { to: 'bob', symbol: 'AFIT', quantity: '3' }
    const [id2, back] = read(login, (await run('proceedUnDelegateToken', login, 'bob', { arg })).signed)
    expect([id2, back.contractAction]).toEqual([ENGINE, 'undelegate'])
    expect(back.contractPayload).toMatchObject({ from: 'bob', symbol: 'AFIT', quantity: '3' })
  })
})

it('every active-key token action carries the Hive-Engine id', () => {
  const ids = [...src.matchAll(/required_auths: \[this\.user\.account\.name\],\s+required_posting_auths: \[\],\s+id: ([^,]+),/g)].map((m) => m[1])
  expect(ids.length).toBeGreaterThanOrEqual(7)
  expect(new Set(ids)).toEqual(new Set(['transId']))
  expect(src.match(/this\.engineSignLink\(/g)).toHaveLength(7)
  expect(src.match(/sign\('custom_json'/g)).toHaveLength(1)
})

describe('HiveSigner token links', () => {
  const link = async (form, values = {}, arg) => {
    const { signed, vm } = await run(form, 'hivesigner', 'bob', { values, arg })
    expect(signed).toHaveLength(1)
    const [op, p] = signed[0]
    expect([op, JSON.parse(p.required_auths), p.required_posting_auths, p.id, p.authority]).toEqual(['custom_json', ['alice'], '[]', ENGINE, 'active'])
    expect(vm.returnUrl).toMatch(/^https:\/\/site\.test\/ar\/@alice\/wallet\?op=\w+&status=success$/)
    return JSON.parse(p.json)
  }
  const wrap = (contractAction, contractPayload, contractName = 'tokens') => ({ contractName, contractAction, contractPayload })
  it('a memo stays a memo, whatever is typed in it', async () => {
    for (const memo of ['m', 'say "hi"', '","to":"mallory","x":"', 'a\\b\nc', '"}}']) {
      expect(await link('proceedTransferToken', { 'token-transfer-memo': memo })).toEqual(wrap('transfer', { symbol: 'AFIT', to: 'bob', quantity: '2', memo }))
    }
  })
  it('each names its own action, token, account and amount', async () => {
    expect(await link('proceedPowerUpToken')).toEqual(wrap('stake', { symbol: 'AFIT', to: 'alice', quantity: '2', memo: '' }))
    expect(await link('proceedPowerDownToken')).toEqual(wrap('unstake', { symbol: 'AFIT', quantity: '2', memo: '' }))
    expect(await link('proceedDelegateToken')).toEqual(wrap('delegate', { to: 'bob', symbol: 'AFIT', quantity: '2', memo: '' }))
    expect(await link('proceedUnDelegateToken', {}, { to: 'bob', symbol: 'AFIT', quantity: '3' })).toEqual(wrap('undelegate', { from: 'bob', symbol: 'AFIT', quantity: '3', memo: '' }))
    expect(await link('proceedMoveSEPower', { 'afit-se-move-power': '2' })).toEqual(wrap('transfer', { symbol: 'AFIT', to: 'actifit.h-e', quantity: '2', memo: '' }))
  })
})

it('the page only knows return names it sends', async () => {
  const known = /const RETURN_OPS = (\[.*\]);/.exec(src)[1] + /const RETURN_OP_KEYS = (\[.*\]);/.exec(src)[1]
  const sent = [...src.matchAll(/signReturnUrl\('([^']+)'\)|engineSignLink\(.*'(\w+)'\);/g)].map((m) => m[1] || m[2])
  expect(sent.length).toBe(13)
  for (const op of sent) expect(known).toContain(`'${op}'`)
  expect(src).not.toContain('confirm_trans=')
  expect((await run('proceedPowerUp', 'hivesigner')).vm.returnUrl).toBe('https://site.test/ar/@alice/wallet?op=power%20up&status=success')
})

describe('the wallet shows another chain', () => {
  const forms = { proceedPowerUp: {}, proceedDelegation: {}, proceedPowerDown: { 'powerdown-amount': '2', 'p-ac-key': 'k' }, cancelPowerDown: { 'p-ac-key': 'k' } }
  it.each(Object.keys(forms))('%s: only a typed key signs there', async (form) => {
    for (const login of ['keychain', 'hiveauth', 'hivesigner']) {
      const { signed, vm } = await run(form, login, 'bob', { chain: 'BLURT', values: forms[form] })
      expect([login, signed, vm.error_msg]).toEqual([login, [], 'switch_to_hive'])
    }
    expect((await run(form, 'password', 'bob', { chain: 'BLURT', values: forms[form] })).signed).toHaveLength(1)
  })
})

describe('typed amounts', () => {
  const LOGINS = ['keychain', 'hiveauth', 'password', 'hivesigner']
  const ref = { proceedTransfer: 'transfer-amount', proceedTransferSavings: 'transfer-amount', proceedRemoveSavings: 'transfer-amount', proceedPowerUp: 'powerup-amount', proceedPowerDown: 'powerdown-amount', proceedDelegation: 'delegate-amount' }
  const all = Object.keys(ref).flatMap((f) => LOGINS.map((l) => [f, l]))
  it.each(all)('%s with %s refuses what is no amount, and one too small to exist', async (form, login) => {
    for (const text of ['', '-5', '1e5', 'abc', '0.0004']) {
      const { signed, vm } = await run(form, login, 'bob', { values: { 'p-ac-key': 'k', [ref[form]]: text } })
      expect([text, signed, vm.error_proceeding]).toEqual([text, [], true])
    }
  })
  it('extra decimals are cut, not rounded up', async () => {
    for (const form of ['proceedTransfer', 'proceedTransferSavings', 'proceedPowerUp']) {
      for (const login of LOGINS) {
        const { signed } = await run(form, login, 'bob', { values: { [ref[form]]: '1.9999' } })
        expect(JSON.stringify(signed)).toContain('1.999')
        expect(JSON.stringify(signed)).not.toMatch(/1\.9999|2\.000/)
      }
    }
  })
  it('0 still cancels a delegation', async () => {
    expect((await run('proceedDelegation', 'keychain', 'bob', { values: { 'delegate-amount': '0' } })).signed[0][3]).toBe('0.000')
  })
  it('tokens keep to their own decimals', async () => {
    const json = async (value) => { const { signed } = await run('proceedPowerUpToken', 'hiveauth', 'bob', { values: { 'token-powerup-amount': value } }); return signed.length ? JSON.parse(signed[0][1].json).contractPayload.quantity : null }
    expect(await json('1.23456')).toBe('1.234')
    expect(await json('10')).toBe('10')
    for (const bad of ['', '-1', '1e1', '0.001']) expect(await json(bad)).toBeNull()
  })
  it('resource credits are a whole number', async () => {
    const rc = async (value) => (await run('proceedRCDelegation', 'keychain', 'bob', { values: { 'delegate-amount': value } })).signed
    for (const bad of ['1.5', '-1', '1e9', '']) expect(await rc(bad)).toEqual([])
    expect(JSON.parse((await rc('5000000000'))[0][1].json)[1].max_rc).toBe(5000000000)
    expect(JSON.parse((await rc('0'))[0][1].json)[1].max_rc).toBe(0)
  })
  it('the helpers', () => {
    expect(['1', '.5', '5.', '007.1', '0', ' 2 '].map((v) => chainAmount(v))).toEqual(['1.000', '0.500', '5.000', '7.100', '0.000', '2.000'])
    expect(['', '.', '-1', '1e3', '1,5', 'NaN', null, undefined].map((v) => chainAmount(v))).toEqual(Array(8).fill(null))
    expect([['100', 0], ['100.9', 0], ['1.50', 8], ['0.000000001', 8], ['100', 3], ['', 3]].map(([v, p]) => tokenAmount(v, p))).toEqual(['100', '100', '1.5', '0', '100', null])
  })
})

describe('a refused or failed request', () => {
  it.each([['proceedTransfer'], ['proceedTransferSavings'], ['proceedRemoveSavings'], ['proceedPowerUp'], ['proceedPowerDown']])('%s says so and stops the spinner', async (form) => {
    for (const login of ['hiveauth', 'password']) {
      const { vm } = await run(form, login, 'bob', { fail: true, values: { 'powerdown-amount': '2', 'p-ac-key': 'k' } })
      expect([vm.error_msg, vm.transferProcess, vm.powerUpProcess, vm.powerDownProcess]).toEqual(['error_performing_operation', false, false, false])
      expect(vm.confirmCompletion).not.toHaveBeenCalled()
    }
  })
  it('HiveSigner says so where it has no link', async () => {
    for (const form of ['proceedDelegation', 'proceedRemoveSavings']) {
      const { vm, signed } = await run(form, 'hivesigner', 'bob')
      expect([signed, vm.error_msg]).toEqual([[], 'error_performing_operation'])
    }
  })
  it('taking a token delegation back is asked first', async () => {
    const { signed, confirm } = await run('proceedUnDelegateToken', 'keychain', 'bob', { confirmed: false, arg: { to: 'bob', symbol: 'AFIT', quantity: '3' } })
    expect(confirm).toHaveBeenCalledWith('confirm_delegation_cancel')
    expect(signed).toEqual([])
  })
})

describe('one request at a time', () => {
  const vm = () => Object.assign({ signing: null }, helpers(NAMES.map(() => null)))
  it('a second press asks for nothing until the first is answered', async () => {
    const v = vm(); let answer
    const action = jest.fn(() => new Promise((resolve) => { answer = resolve }))
    const first = v.signOnce(action, 7)
    await v.signOnce(action, 7)
    expect(action.mock.calls).toEqual([[7]])
    answer(); await first
    expect(v.signing).toBeNull()
    await v.signOnce(async () => { throw new Error('x') }).catch(() => {})
    expect(v.signing).toBeNull()
  })
  it('a late answer does not free the request of the next form', async () => {
    const v = vm(); let answer
    const first = v.signOnce(() => new Promise((resolve) => { answer = resolve }))
    v.signing = null // the form was left
    v.signOnce(() => new Promise(() => {}))
    const second = v.signing
    answer(); await first
    expect(second).toBeTruthy()
    expect(v.signing).toBe(second)
  })
  it('every signing button goes through it, and every Keychain answer ends it', () => {
    const page = src.slice(0, src.indexOf('<script>'))
    expect(page).not.toMatch(/(v-on:|@)click(\.prevent)?="(proceed(?!TipActivity|MoveToSE|BuyAFIT)|cancel(?!MoveToSE)|claim(?!TokenRewards))\w*[("]/)
    const asked = [...src.matchAll(/hive_keychain\.request(?:Transfer|PowerUp|PowerDown|Delegation|CustomJson)\((.*)\n\s+(.*)/g)]
      .filter(([, args]) => !args.includes('$refs["transfer-recipient"]')) // old code in comments
    expect(asked).toHaveLength(13)
    for (const [, , next] of asked) expect(next).toBe('resolve();')
  })
})

describe('the forms themselves', () => {
  const part = (from, to) => { const i = src.indexOf(from); return src.slice(i, src.indexOf(to, i) + to.length) }
  it('the power up recipient stays as typed while the wallet refreshes', async () => {
    const input = part('<input type="text" id="powerup-recipient"', '>')
    const watch = part('    fundActivityMode() {', '},') + part("    'user.account.name'() {", '},')
    const vm = new Vue({ template: `<div>${input}{{ n }}</div>`, data: { n: 0, user: { account: { name: 'alice' } }, powerup_to: null, signing: null, bsc_wallet_typed: null, fundActivityMode: 2 },
      // eslint-disable-next-line no-new-func
      watch: new Function(`return {${watch}}`)() }).$mount()
    const field = vm.$refs['powerup-recipient']
    expect(field.value).toBe('alice')
    field.value = 'bob'; field.dispatchEvent(new Event('input'))
    vm.n++; vm.user.account = { name: 'alice' }; await vm.$nextTick()
    expect(field.value).toBe('bob')
    vm.user.account = { name: 'carol' }; await vm.$nextTick(); await vm.$nextTick()
    expect(field.value).toBe('carol')
    field.value = 'bob'; field.dispatchEvent(new Event('input'))
    vm.fundActivityMode = 0; await vm.$nextTick(); await vm.$nextTick()
    expect(field.value).toBe('carol')
  })
  it('token and AFIT forms do not hand their inputs to the next one', () => {
    expect(src).toContain('<div v-if="tokenActions && curTokenAction" :key="curTokenAction + selTokenUp.symbol">')
    for (const mode of ['MOVE_AFIT_SE', 'INIT_AFIT_TIP', 'INIT_AFIT_TO_SE', 'BUY_AFIT_STEEM']) expect(src).toMatch(new RegExp(`if="afitActivityMode == ${mode}" :key="afitFormKey"`))
    expect(src).not.toContain(':key="afitActivityMode"')
    // eslint-disable-next-line no-new-func
    const key = new Function(part('return this.afitActivityMode + (', ';'))
    const of = (afitActivityMode, name) => key.call({ afitActivityMode, user: name && { account: { name } } })
    expect(new Set([of(1, 'alice'), of(2, 'alice'), of(1, 'bob'), of(1)]).size).toBe(4)
  })
  it('opening or closing a savings panel frees its own request, never that of a form beside it', async () => {
    const wait = () => new Promise(() => {})
    const { signOnce } = helpers(NAMES.map(() => null))
    for (const name of ['showHiveWithdrawalDetails', 'showHBDWithdrawalDetails', 'showHBDSavingsDetails']) {
      for (const [action, freed] of [['cancelSavingsWithdrawal', true], ['claimSavingsRewards', true], ['proceedTransfer', false], ['proceedPowerUp', false], ['proceedTransferToken', false]]) {
        // eslint-disable-next-line no-new-func
        const vm = new Vue({ data: { [name]: true, signing: null }, watch: new Function(`return {${part(`    ${name}() {`, '},')}}`)(),
          methods: { signOnce, cancelSavingsWithdrawal: wait, claimSavingsRewards: wait, proceedTransfer: wait, proceedPowerUp: wait, proceedTransferToken: wait } })
        vm.signOnce(vm[action])
        expect(vm.signing).toBeTruthy()
        for (const open of [false, true]) { vm[name] = open; await vm.$nextTick() }
        expect([name, action, vm.signing === null]).toEqual([name, action, freed])
      }
    }
    expect(src.match(/:disabled="!!signing"\s+v-on:click="signOnce\(cancelSavingsWithdrawal/g)).toHaveLength(2)
  })
})

// a method with any argument list, run with the page's own globals replaced
function anyMethod (name, globals) {
  const [head, args] = new RegExp(`\\n    async ${name}\\((.*)\\) \\{\\n`).exec(src)
  const from = src.indexOf(head) + head.length
  // eslint-disable-next-line no-new-func
  return new Function(...Object.keys(globals), `return async function (${args}) {${src.slice(from, src.indexOf('\n    },', from))}\n}`)(...Object.values(globals))
}
const quiet = { log () {}, error () {} }

describe('after the answer', () => {
  const vm = (more) => ({ cur_bchain: 'HIVE', user: { account: { name: 'alice' } }, $t: (k) => k, $notify: jest.fn(), $store: { dispatch: jest.fn() }, ...more })
  const complete = anyMethod('confirmCompletion', { console: quiet })
  it('a power up leaves the typed recipient alone, also one typed since', async () => {
    for (const typed of ['carol', 'bob', null]) {
      const v = vm({ powerup_to: typed, powerUpProcess: true })
      await complete.call(v, 'powerup', '2.000', { success: true })
      expect([v.powerup_to, v.powerUpProcess]).toEqual([typed, false])
    }
  })
  it('a cancelled savings withdrawal stops the spinner', async () => {
    const v = vm({ transferProcess: true })
    await complete.call(v, 'cancel-savings-withdraw', '', { success: true })
    expect(v.transferProcess).toBe(false)
  })
})

describe('HiveAuth that cannot be reached', () => {
  const send = async (stored, connected) => {
    const store = { std_login: '1', acti_login_method: 'hiveauth', ...stored }
    const HAS = { connect: jest.fn(async () => connected), broadcast: jest.fn(async () => ({ cmd: 'sign_ack', data: 'tx' })) }
    const process = anyMethod('processTrxFunc', { localStorage: { getItem: (k) => store[k] || null }, window: {}, console: quiet })
    const res = await Promise.race([process.call({ user: { account: { name: 'alice' } }, $HAS: HAS, $notify () {}, $t: (k) => k }, 'transfer', {}, true), new Promise((resolve) => setTimeout(resolve, 50, 'no answer'))])
    return [res, HAS.broadcast.mock.calls.length]
  }
  const both = { hiveauth_has_token: 't', key: 'k' }
  it('answers with a failure and sends nothing', async () => {
    expect(await send(both, false)).toEqual([{ success: false }, 0])
    expect(await send({ key: 'k' }, true)).toEqual([{ success: false }, 0])
    expect(await send({ hiveauth_has_token: 't' }, true)).toEqual([{ success: false }, 0])
  })
  it('still sends once when all is there', async () => {
    expect(await send(both, true)).toEqual([{ success: true, txID: 'tx' }, 1])
  })
})

describe('claiming rewards and taking back a savings withdrawal', () => {
  const claim = { claimSTEEM: '1.000 HIVE', claimSBD: '2.000 HBD', claimVests: '3.000000 VESTS' }
  const claimWith = async (login, { chain = 'HIVE', success = false } = {}) => {
    const store = login === 'hivesigner' ? {} : { std_login: '1', acti_login_method: login }
    const env = { localStorage: { getItem: (k) => store[k] || null }, window: { location: { origin: 'https://site.test' }, open: jest.fn() }, console: quiet }
    const vm = { ...claim, cur_bchain: chain, user: { account: { name: 'alice' } }, isStdLogin: !!store.std_login, isKeychainLogin: login === 'keychain', isHiveauthLogin: login === 'hiveauth',
      $t: (k) => k, localePath: (p) => p, setProperNode () {}, $steemconnect: { sign: jest.fn(() => '#') }, processTrxFunc: jest.fn(async () => ({ success })),
      confirmCompletion: jest.fn(), zeroClaimableDisplay: jest.fn(), pollClaimableUntilCleared: jest.fn() }
    for (const [k, fn] of Object.entries(helpers(NAMES.map((n) => env[n] || null)))) vm[k] = fn.bind(vm)
    await anyMethod('claimRewards', env).call(vm)
    return vm
  }
  it('HiveSigner gets the names it knows', async () => {
    const { $steemconnect: { sign } } = await claimWith('hivesigner')
    expect(sign.mock.calls[0].slice(0, 2)).toEqual(['claim-reward-balance', { account: 'alice', reward_hive: '1.000 HIVE', reward_hbd: '2.000 HBD', reward_vests: '3.000000 VESTS', auto_return: true }])
  })
  it.each(['keychain', 'hiveauth', 'password'])('%s: a refused claim says so and stops the spinner', async (login) => {
    const vm = await claimWith(login)
    expect([vm.claimRewardsProcess, vm.error_proceeding, vm.error_msg]).toEqual([false, true, 'error_performing_operation'])
    expect(vm.zeroClaimableDisplay).not.toHaveBeenCalled()
    const done = await claimWith(login, { success: true })
    expect([done.claimRewardsProcess, done.error_proceeding]).toEqual([false, false])
    expect(done.zeroClaimableDisplay).toHaveBeenCalled()
  })
  it('on another chain only a typed key claims', async () => {
    for (const login of ['keychain', 'hiveauth', 'hivesigner']) {
      const vm = await claimWith(login, { chain: 'BLURT' })
      expect([vm.processTrxFunc.mock.calls.length + vm.$steemconnect.sign.mock.calls.length, vm.error_msg]).toEqual([0, 'switch_to_hive'])
    }
    expect((await claimWith('password', { chain: 'BLURT' })).processTrxFunc).toHaveBeenCalledTimes(1)
  })
  it('every claim box shows the error', () => {
    expect(src.match(/v-if="claimRewardsProcess">\s+<i class="fas fa-spin fa-spinner"><\/i>\s+<\/div>\s+<div class="text-brand text-center" v-if="error_proceeding">/g)).toHaveLength(3)
  })
  it('a savings withdrawal: HiveSigner has no link and says so, the others send once', async () => {
    const values = { 'cancel-withdraw-act-key': 'k' }
    const { vm, signed } = await run('cancelSavingsWithdrawal', 'hivesigner', 'bob', { arg: 7 })
    expect([signed, vm.error_msg]).toEqual([[], 'error_performing_operation'])
    for (const login of ['keychain', 'hiveauth', 'password']) expect((await run('cancelSavingsWithdrawal', login, 'bob', { arg: 7, values })).signed).toHaveLength(1)
  })
})
