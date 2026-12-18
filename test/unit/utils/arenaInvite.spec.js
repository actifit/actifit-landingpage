import {
  REFERRER_KEY, REFERRER_TTL_MS, rememberReferrer, rememberedReferrer, forgetReferrer, INVITE_CHANNELS, isChallengeId, cleanReferrer, buildInviteUrl, arenaReturnPath, inviteSignupPath, cleanPromo
} from '~/utils/arenaInvite'

describe('arenaInvite', () => {
  describe('isChallengeId', () => {
    it('accepts slugs and dated rounds', () => {
      expect(isChallengeId('hold-strong')).toBe(true)
      expect(isChallengeId('hold-strong@2026-01-04')).toBe(true)
      expect(isChallengeId('steps_10k.v2')).toBe(true)
    })
    it('refuses paths, urls and junk', () => {
      for (const bad of ['', '/x', '../x', 'a:b', 'a/b', 'x?y', 'x#y', 'a b', '@x', 'x@', 'x@2026-1-4', '//evil.com', 'https://evil.com', 'x'.repeat(97), 12, null, undefined]) {
        expect(isChallengeId(bad)).toBe(false)
      }
    })
  })

  describe('cleanReferrer', () => {
    it('keeps well-formed Hive names, lowercased and trimmed', () => {
      expect(cleanReferrer(' Mcfarhat ')).toBe('mcfarhat')
      expect(cleanReferrer('actifit.social')).toBe('actifit.social')
      expect(cleanReferrer('ura-soul')).toBe('ura-soul')
    })
    it('drops anything else', () => {
      for (const bad of ['', 'ab', 'a'.repeat(17), '1abc', 'abc-', 'a..b', 'ab.c', 'ab.cd', 'abc.de', 'a--b', 'x<script>', 'abc&utm_source=x', ['abc'], null]) {
        expect(cleanReferrer(bad)).toBe('')
      }
    })
  })

  describe('buildInviteUrl', () => {
    it('builds the documented format', () => {
      expect(buildInviteUrl('hold-strong@2026-01-04', 'mcfarhat', 'whatsapp')).toBe(
        'https://actifit.io/arena/hold-strong%402026-01-04?referrer=mcfarhat&utm_source=whatsapp&utm_medium=social&utm_campaign=arena_invite&utm_content=hold-strong%402026-01-04')
    })
    it('falls back to utm_source=copy for an unknown channel', () => {
      expect(buildInviteUrl('hold-strong', 'mcfarhat', 'a b&c')).toContain('utm_source=copy&')
      expect(buildInviteUrl('hold-strong', 'mcfarhat')).toContain('utm_source=copy&')
    })
    it('gives no link for a bad id or sharer', () => {
      expect(buildInviteUrl('a/b', 'mcfarhat', 'x')).toBe('')
      expect(buildInviteUrl('hold-strong', 'x&y', 'x')).toBe('')
      expect(buildInviteUrl('hold-strong', '', 'x')).toBe('')
    })
    it('channel links carry the encoded invite', () => {
      const link = buildInviteUrl('hold-strong', 'mcfarhat', 'x')
      for (const c of INVITE_CHANNELS) {
        const href = c.url(link, 'Join me & go')
        expect(href.startsWith('https://')).toBe(true)
        expect(href).toContain(encodeURIComponent(link))
        expect(href).not.toContain(' ')
      }
    })
  })

  describe('arenaReturnPath', () => {
    it('accepts only /arena/<id>', () => {
      expect(arenaReturnPath('/arena/hold-strong')).toBe('/arena/hold-strong')
      expect(arenaReturnPath('/arena/hold-strong@2026-01-04')).toBe('/arena/hold-strong@2026-01-04')
      expect(arenaReturnPath('/arena/hold-strong%402026-01-04')).toBe('/arena/hold-strong@2026-01-04')
    })
    it('refuses every other target', () => {
      for (const bad of [
        '', '/', '/arena', '/arena/', '/wallet', '//evil.com', 'https://evil.com/arena/x', '/arena/x/y',
        '/arena/x?y=1', '/arena/x#y', '/arena/..', '/arena/%2F%2Fevil.com', '/arena/%E0%A4%A', '\\\\evil.com',
        '/arena/x\n', ' /arena/x', ['/arena/x'], null, undefined
      ]) {
        expect(arenaReturnPath(bad)).toBe('')
      }
    })
  })

  describe('inviteSignupPath', () => {
    it('keeps the referrer and the way back', () => {
      expect(inviteSignupPath('hold-strong@2026-01-04', 'mcfarhat')).toBe('/signup?referrer=mcfarhat&redirect=%2Farena%2Fhold-strong%402026-01-04')
      expect(arenaReturnPath(decodeURIComponent('%2Farena%2Fhold-strong%402026-01-04'))).toBe('/arena/hold-strong@2026-01-04')
    })
    it('carries a campaign promo code (an ad link), and drops a malformed one', () => {
      expect(inviteSignupPath('hold-strong', '', 'hs_meta_jan')).toBe('/signup?promo=hs_meta_jan&redirect=%2Farena%2Fhold-strong')
      expect(inviteSignupPath('hold-strong', 'bob', 'hs_meta_jan')).toBe('/signup?referrer=bob&promo=hs_meta_jan&redirect=%2Farena%2Fhold-strong')
      expect(inviteSignupPath('hold-strong', '', 'x&admin=1')).toBe('/signup?redirect=%2Farena%2Fhold-strong')
      expect(inviteSignupPath('a/b', '', 'hs_meta_jan')).toBe('/signup?promo=hs_meta_jan')
      expect(cleanPromo(' FREE-1 ')).toBe('FREE-1')
      expect(cleanPromo('a'.repeat(65))).toBe('')
      expect(cleanPromo(['x'])).toBe('')
    })
    it('drops a malformed referrer, and the way back for a bad id', () => {
      expect(inviteSignupPath('hold-strong', 'x&y')).toBe('/signup?redirect=%2Farena%2Fhold-strong')
      expect(inviteSignupPath('a/b', 'mcfarhat')).toBe('/signup')
    })
  })

  describe('remembered referrer', () => {
    beforeEach(() => localStorage.clear())
    it('keeps a valid referrer for 30 days', () => {
      rememberReferrer('Bob', 1000)
      expect(rememberedReferrer(1000 + REFERRER_TTL_MS - 1)).toBe('bob')
      expect(rememberedReferrer(1000 + REFERRER_TTL_MS)).toBe('')
    })
    it('is forgotten once an account was made', () => {
      rememberReferrer('bob', 1000)
      forgetReferrer()
      expect(rememberedReferrer(1000)).toBe('')
    })
    it('ignores invalid names and tampered storage', () => {
      rememberReferrer('x&y', 1000)
      expect(localStorage.getItem(REFERRER_KEY)).toBeNull()
      localStorage.setItem(REFERRER_KEY, '{bad json')
      expect(rememberedReferrer(1000)).toBe('')
      localStorage.setItem(REFERRER_KEY, JSON.stringify({ name: 'evil<script>', until: 9e15 }))
      expect(rememberedReferrer(1000)).toBe('')
    })
  })
})
