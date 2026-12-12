import { mount } from '@vue/test-utils'
import SbiHighlight from '~/components/SbiHighlight.vue'

const make = (props) => mount(SbiHighlight, { propsData: props, mocks: { $t: k => k } })

describe('components/SbiHighlight (#212)', () => {
  it('the card names SBI and the HSBIDAO:AFITX pool, with safe outbound links', () => {
    const w = make({})
    expect(w.text()).toContain('Sbi_Title')
    expect(w.text()).toContain('Sbi_Pool_Title')
    const links = w.findAll('a').wrappers
    expect(links.map(a => a.attributes('href'))).toEqual(['https://www.hivesbi.com/', 'https://tribaldex.com/dieselpools/'])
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
    expect(links.map(a => a.attributes('href'))).toEqual(['https://www.hivesbi.com/', 'https://tribaldex.com/dieselpools/'])
    links.forEach(a => {
      expect(a.attributes('rel')).toBe('noopener noreferrer')
      expect(a.attributes('target')).toBe('_blank')
    })
  })
})
