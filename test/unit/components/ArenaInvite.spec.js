import { mount } from '@vue/test-utils'
import ArenaInvite from '~/components/ArenaInvite.vue'

const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }
const LINK = 'https://actifit.io/arena/def_hold_strong?referrer=alice&utm_source=copy&utm_medium=social&utm_campaign=arena_invite&utm_content=def_hold_strong'

const make = () => mount(ArenaInvite, {
  propsData: { challengeId: 'def_hold_strong', title: 'Hold Strong', username: 'alice' },
  mocks: { $t: (k, p) => k + (p ? JSON.stringify(p) : '') }
})

describe('components/ArenaInvite', () => {
  afterEach(() => {
    delete navigator.share
    delete navigator.clipboard
  })

  it('shows the copy link and one link per channel, each tagged with its source', () => {
    const w = make()
    expect(w.find('#arena-invite-link').element.value).toBe(LINK)
    const hrefs = w.findAll('a.arena-invite__ch').wrappers.map(a => a.attributes('href'))
    expect(hrefs).toHaveLength(4)
    for (const [href, src] of [[hrefs[0], 'x'], [hrefs[1], 'whatsapp'], [hrefs[2], 'telegram'], [hrefs[3], 'facebook']]) {
      expect(href).toContain(encodeURIComponent('utm_source=' + src + '&'))
    }
    w.findAll('a.arena-invite__ch').wrappers.forEach(a => expect(a.attributes('rel')).toBe('noopener noreferrer'))
  })

  it('copies the link and says so', async () => {
    const writeText = jest.fn().mockResolvedValue()
    navigator.clipboard = { writeText }
    const w = make()
    await w.find('.arena-invite__copy').trigger('click')
    await flush()
    expect(writeText).toHaveBeenCalledWith(LINK)
    expect(w.find('.arena-invite__copy').text()).toContain('Arena_Invite_Copied')
  })

  it('offers the share sheet only where the browser has one', async () => {
    expect(make().text()).not.toContain('Arena_Invite_Share')
    const share = jest.fn().mockResolvedValue()
    navigator.share = share
    const w = make()
    await flush()
    await w.find('button.arena-invite__ch').trigger('click')
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('utm_source=native&') }))
  })
})
