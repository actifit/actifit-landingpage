// Notifications show HTML: only plain formatting may reach them, whoever calls, and the wallet page
// repeats nothing from its address but the names our own links return with.
import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import { mount } from '@vue/test-utils'
import '@/plugins/vue-notification'

const src = fs.readFileSync(path.join(__dirname, '../../../pages/_username/wallet.vue'), 'utf8').replace(/\r\n/g, '\n')

const show = async (call) => {
  const w = mount({ template: '<div><notifications group="t" /><notifications group="age-restricted" /></div>' }, { attachTo: document.body })
  call(w.vm)
  await w.vm.$nextTick()
  const el = w.element.cloneNode(true)
  w.destroy()
  return el
}
const BAD = ['<img src=x onerror="window.hit=1">', '<svg onload="window.hit=1"></svg>', '<a href="javascript:window.hit=1">x</a>',
  '<a href="https://evil.test">x</a>', '<div class="fixed-top w-100 h-100">x</div>', '<b style="position:fixed" onclick="window.hit=1">x</b>', '<form action="https://evil.test"><input name="k"></form>', '<iframe src="https://evil.test"></iframe>']

describe('a notification', () => {
  it.each(BAD)('%s leaves no element but plain formatting', async (html) => {
    for (const via of [(p) => (vm) => vm.$notify(p), (p) => () => Vue.notify(p)]) {
      for (const p of [{ group: 't', text: `hi ${html}` }, { group: 't', title: html, text: 'hi' }, { group: 't', text: [`hi ${html}`] }]) {
        const el = await show(via(p))
        const box = el.querySelector('.vue-notification-wrapper')
        expect(box.textContent).toContain('hi')
        for (const node of box.querySelectorAll('.notification-title *, .notification-content *')) {
          expect(['B', 'STRONG', 'I', 'EM', 'BR']).toContain(node.tagName)
          expect(node.attributes).toHaveLength(0)
        }
      }
    }
    expect(window.hit).toBeUndefined()
  })
  it('keeps formatting, escaped text and the other options', async () => {
    const el = await show((vm) => vm.$notify({ group: 't', type: 'warn', text: 'a<br><b>b</b> &lt;i&gt; Tom & Co' }))
    expect(el.querySelector('.notification-content').innerHTML).toContain('a<br><b>b</b> &lt;i&gt; Tom &amp; Co')
    expect(el.querySelector('.warn')).toBeTruthy()
  })
  it('the under-18 notice keeps its links in every language, and nothing that runs', async () => {
    const dir = path.join(__dirname, '../../../lang')
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
    expect(files.length).toBeGreaterThan(10)
    for (const f of files) {
      const text = /^ {2}age_restricted_contact: (['"])(.+)\1,\r?$/m.exec(fs.readFileSync(path.join(dir, f), 'utf8'))[2].replace(/\\(['"])/g, '$1')
      const hrefs = [...text.matchAll(/href=['"]([^'"]+)['"]/g)].map((m) => m[1])
      expect(hrefs).toHaveLength(3)
      const el = await show((vm) => vm.$notify({ group: 'age-restricted', text }))
      expect([...el.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(hrefs)
      for (const a of el.querySelectorAll('a[target]')) expect(a.getAttribute('rel')).toContain('noopener')
    }
    const link = '<a href="https://actifit.io" target="_blank" rel="noopener" class="fixed-top" style="position:fixed">x</a>'
    for (const a of (await show((vm) => vm.$notify({ group: 'age-restricted', text: link }))).querySelectorAll('a')) {
      expect([...a.attributes].map((t) => `${t.name}=${t.value}`).sort()).toEqual(['href=https://actifit.io', 'rel=noopener', 'target=_blank'])
    }
    for (const html of BAD.filter((b) => !b.includes('evil.test'))) {
      const el = await show((vm) => vm.$notify({ group: 'age-restricted', title: '<a href="https://evil.test">t</a>', text: html }))
      const nodes = [...el.querySelectorAll('.notification-title *, .notification-content *')]
      for (const n of nodes) expect(['A', 'B']).toContain(n.tagName)
      for (const n of nodes) expect(n.attributes).toHaveLength(0)
    }
    expect(window.hit).toBeUndefined()
  })
  it('keeps close, and nothing to show is not an error', () => {
    expect(typeof Vue.notify.close).toBe('function')
    expect(typeof Vue.prototype.$notify.close).toBe('function')
    expect(() => { Vue.notify(); Vue.notify(null); Vue.notify({ group: 't', clean: true }) }).not.toThrow()
  })
})

describe('the wallet after HiveSigner', () => {
  const block = src.slice(src.indexOf('        if (this.$route.query.op && '), src.indexOf("        if (this.$route.query.action === 'buy_afit'"))
  const lists = src.slice(src.indexOf('const RETURN_OPS'), src.indexOf('export default {'))
  const run = (op, t = (k) => k) => {
    const vm = { $route: { query: { op, status: 'success' } }, $t: t, $notify: jest.fn() }
    const history = { pushState: jest.fn() }
    // eslint-disable-next-line no-new-func
    new Function('history', 'document', 'window', lists + block).call(vm, history, { title: '' }, { location: { href: 'https://s.io/wallet?op=x' } })
    expect(history.pushState).toHaveBeenCalledWith('wallet', '', 'https://s.io/wallet')
    return vm.$notify.mock.calls.map(([p]) => p.text)
  }
  it.each([...BAD, 'payment of 500 HIVE', 'Transfer ', ['transfer'], [BAD[0]]])('%j from a link is not shown', (op) => expect(run(op)).toEqual([]))
  it('every name our links return with is known', () => {
    const plain = [...src.matchAll(/signReturnUrl\('([a-z ]+)'\)/g)].map((m) => m[1])
    const keys = [...src.matchAll(/engineSignLink\(.*'(\w+)'\);/g)].map((m) => m[1])
    expect([new Set(plain).size, new Set(keys).size]).toEqual([5, 7])
    for (const op of plain) expect(run(op)).toEqual([`Your "${op}" completed_success`])
    for (const key of keys) expect(run(`<${key}>`, (k) => `<${k}>`)).toHaveLength(1)
  })
})
