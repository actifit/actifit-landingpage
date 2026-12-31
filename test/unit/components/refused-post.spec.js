// A post, comment or edit that was refused: not shown as posted, the spinner stops, the text stays.
import fs from 'fs'
import path from 'path'

const read = (f) => fs.readFileSync(path.join(__dirname, '../../..', f), 'utf8').replace(/\r\n/g, '\n')
const FILES = ['pages/_username/blog/new.vue', 'pages/_username/_permlink/index.vue', 'components/Comments.vue',
  'components/EditPostModal.vue', 'components/EditReportModal.vue', 'components/PostModal.vue', 'components/ReportModal.vue']

describe.each(FILES)('%s', (file) => {
  const src = read(file)
  const [, indent, args, body] = /\n([ \t]+)commentSuccess ?\((err, finalize, bchain[^)]*)\) ?\{\n([\s\S]*?)\n\1\}/.exec(src)
  // eslint-disable-next-line no-new-func
  const commentSuccess = new Function(args, body)

  it('a refusal stops the spinner and keeps the text', () => {
    expect(indent).toBeTruthy()
    const vm = { loading: true, $t: (k) => k, $notify: jest.fn(), resetOpenComment: jest.fn(), replyBody: 'my text' }
    commentSuccess.call(vm, 'refused', false, 'HIVE')
    expect(vm.loading).toBe(false)
    expect(vm.$notify.mock.calls[0][0].group).toBe('error')
    expect(vm.resetOpenComment).not.toHaveBeenCalled()
    expect([vm.replyBody, vm.responsePosted]).toEqual(['my text', undefined])
  })
})

// the account can still be on screen after a logout in another tab
describe('a session that ended', () => {
  const run = (src, name, vm) => {
    const [, , args, body] = new RegExp(`\\n([ \\t]+)async ${name} ?\\(([^)]*)\\) ?\\{\\n([\\s\\S]*?)\\n\\1\\}`).exec(src)
    // eslint-disable-next-line no-new-func
    return new Function('confirm', `return (async function (${args}) {${body}\n})`)(() => true).call(vm, 'comment', {})
  }
  beforeEach(() => localStorage.clear())
  it.each([...FILES, 'components/VoteModal.vue', 'components/CartModal.vue', 'components/Product.vue', 'pages/settings.vue', 'pages/_username/wallet.vue'])('%s: nothing is signed, and the caller is told', async (file) => {
    expect(await run(read(file), 'processTrxFunc', {})).toEqual({ success: false, trx: null })
  })
  it.each([['components/Comments.vue', 'deleteComment'], ['pages/_username/_permlink/index.vue', 'deletePost']])('%s: a delete says it failed', async (file, name) => {
    const vm = { $t: (k) => k, deleteSuccess: jest.fn() }
    await run(read(file), name, vm)
    expect(vm.deleteSuccess.mock.calls).toEqual([[true]])
  })
})

it('new passwords come from the secure generator only', () => {
  for (const file of ['pages/password.vue', 'pages/signup.vue', 'utils/generatePassword.js']) expect(read(file)).not.toContain('Math.random')
})
