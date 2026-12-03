import { mount } from '@vue/test-utils'
import PhishingGuard from '~/components/PhishingGuard.vue'
import { loadPhishingAccounts, resetPhishingAccounts } from '~/utils/phishingAccounts'
import { clearSharedFetchCache } from '~/utils/sharedFetch'

const BODY = 'Free HIVE! Claim at [hive-airdrop](https://hive-airdrop.example/claim) ![x](https://img.example/a.png)'

function mountGuard (author) {
  return mount(PhishingGuard, {
    propsData: { author, body: BODY },
    slots: { default: '<div class="real-content"><a href="https://hive-airdrop.example/claim">link</a></div>' },
    mocks: { $t: (k, args) => k + (args ? ':' + args.join(',') : '') },
  })
}

beforeAll(async () => {
  clearSharedFetchCache()
  resetPhishingAccounts()
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ accounts: ['hive.airdrop'] }) }))
  await loadPhishingAccounts()
})
afterAll(() => { delete global.fetch })

describe('components/PhishingGuard', () => {
  it('shows content by other authors unchanged', () => {
    const w = mountGuard('actifit')
    expect(w.find('.real-content').exists()).toBe(true)
    expect(w.find('.phishing-guard').exists()).toBe(false)
  })

  it('replaces a listed author\'s content with a warning', () => {
    const w = mountGuard('hive.airdrop')
    expect(w.find('.real-content').exists()).toBe(false)
    expect(w.find('.phishing-guard').text()).toContain('phishing_hidden_notice:hive.airdrop')
    expect(w.find('.phishing-guard__text').exists()).toBe(false)
  })

  it('on request shows the text with no links, images or live web addresses', async () => {
    const w = mountGuard('hive.airdrop')
    await w.find('button').trigger('click')
    const text = w.find('.phishing-guard__text')
    expect(text.exists()).toBe(true)
    expect(w.findAll('a').length).toBe(0)
    expect(w.findAll('img').length).toBe(0)
    expect(text.text()).toContain('hxxps://hive-airdrop[.]example/claim')
    expect(text.text()).not.toMatch(/https:\/\//)
    await w.find('button').trigger('click')
    expect(w.find('.phishing-guard__text').exists()).toBe(false)
  })
})

describe('components/PhishingGuard when the list arrives late', () => {
  it('switches already-shown content to the warning', async () => {
    resetPhishingAccounts()
    clearSharedFetchCache()
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ accounts: [] }) }))
    const w = mountGuard('karenb54')
    await loadPhishingAccounts()
    await w.vm.$nextTick()
    expect(w.find('.real-content').exists()).toBe(true)
    clearSharedFetchCache()
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ accounts: ['karenb54'] }) }))
    await loadPhishingAccounts()
    await w.vm.$nextTick()
    expect(w.find('.real-content').exists()).toBe(false)
    expect(w.find('.phishing-guard').exists()).toBe(true)
  })
})

describe('content that must stay behind the guard', () => {
  const fs = require('fs')
  it.each([
    ['components/Comments.vue', 'PhishingGuard v-if="!editBoxOpen" :author="author"'],
    ['components/CardBody.vue', '<PhishingGuard :author="cardData.author"'],
    ['components/PostModal.vue', '<PhishingGuard inset :author="post.author"'],
    ['components/ReportModal.vue', '<PhishingGuard inset :author="report.author"'],
    ['pages/_username/_permlink/index.vue', '<PhishingGuard :author="report.author"'],
  ])('%s wraps its body in the guard', (file, marker) => {
    expect(fs.readFileSync(file, 'utf8')).toContain(marker)
  })
})
