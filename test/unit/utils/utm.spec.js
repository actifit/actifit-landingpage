import { withUtm, postShareUrl } from '~/utils/utm'

describe('utils/utm', () => {
  it('tags actifit.io links', () => {
    expect(withUtm('https://actifit.io/signup?referrer=alice', { source: 'copy', medium: 'social', campaign: 'referral' }))
      .toBe('https://actifit.io/signup?referrer=alice&utm_source=copy&utm_medium=social&utm_campaign=referral')
    expect(withUtm('https://www.actifit.io/arena', { source: 'x' })).toBe('https://www.actifit.io/arena?utm_source=x')
  })
  it('replaces tags the link already has instead of doubling them', () => {
    expect(withUtm('https://actifit.io/a?utm_source=old&x=1', { source: 'new' })).toBe('https://actifit.io/a?utm_source=new&x=1')
  })
  it('keeps the promo code and other parameters', () => {
    const out = withUtm('https://actifit.io/signup?referrer=alice&promo=Ab_9-x', { source: 'copy', campaign: 'free_signup' })
    const u = new URL(out)
    expect(u.searchParams.get('promo')).toBe('Ab_9-x')
    expect(u.searchParams.get('referrer')).toBe('alice')
    expect(u.searchParams.get('utm_campaign')).toBe('free_signup')
  })
  it('leaves other sites, http, localhost and junk untouched', () => {
    for (const link of ['https://evil.com/x', 'https://actifit.io.evil.com/x', 'http://actifit.io/x', 'http://localhost:3000/signup?referrer=a', 'not a url', '', null, undefined]) {
      expect(withUtm(link, { source: 'copy' })).toBe(link)
    }
  })
  it('skips values that are not plain tokens', () => {
    expect(withUtm('https://actifit.io/a', { source: 'a b', medium: 'x&y=z', campaign: 'ok' })).toBe('https://actifit.io/a?utm_campaign=ok')
  })
  it('builds post share links', () => {
    expect(postShareUrl('alice', 'my-run', 'copy')).toBe('https://actifit.io/@alice/my-run?utm_source=copy&utm_medium=social&utm_campaign=post_share')
  })
})
