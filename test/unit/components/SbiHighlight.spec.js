import { mount } from '@vue/test-utils'
import SbiHighlight from '~/components/SbiHighlight.vue'

const make = (props) => mount(SbiHighlight, { propsData: props, mocks: { $t: k => k } })

describe('components/SbiHighlight (#212)', () => {
  it('the card names SBI, with a safe outbound link and no pool', () => {
    const w = make({})
    expect(w.text()).toContain('Sbi_Title')
    expect(w.text()).not.toContain('Sbi_Pool')
    const links = w.findAll('a').wrappers
    expect(links.map(a => a.attributes('href'))).toEqual(['https://www.hivesbi.com/'])
    links.forEach(a => {
      expect(a.attributes('rel')).toBe('noopener noreferrer')
      expect(a.attributes('target')).toBe('_blank')
    })
  })
  it('the compact form is one line for the wallet', () => {
    const w = make({ compact: true })
    expect(w.element.tagName).toBe('P')
    expect(w.text()).toContain('Sbi_Wallet_Line')
    const links = w.findAll('a').wrappers
    expect(links.map(a => a.attributes('href'))).toEqual(['https://www.hivesbi.com/'])
    links.forEach(a => {
      expect(a.attributes('rel')).toBe('noopener noreferrer')
      expect(a.attributes('target')).toBe('_blank')
    })
  })
  // the HSBIDAO pool is gone after the Hive-Engine exploit: no string may bring it back
  it('no locale mentions HSBIDAO or keeps the pool strings', () => {
    const fs = require('fs')
    const path = require('path')
    const dir = path.join(__dirname, '../../../lang')
    for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.js'))) {
      const lang = require(path.join(dir, f))
      expect(JSON.stringify(lang)).not.toMatch(/hsbidao|#354/i)
      expect(Object.keys(lang).filter(k => k.startsWith('Sbi_Pool_'))).toEqual([])
    }
  })
})
