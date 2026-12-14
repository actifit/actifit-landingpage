import { claimView } from '~/utils/earnedSignupLinks'

describe('earned free-signup links: claimView', () => {
  it('reads the server switch being off, an older API or an error as unavailable', () => {
    for (const r of [{ status: false, reason: 'disabled' }, { status: true }, { status: false }, null, undefined, 'x',
      { error: 'Internal Server Error' }, { success: false, message: 'Token is not valid' }]) {
      expect(claimView(r).state).toBe('unavailable')
    }
  })

  it('offers the claim only on the full answer with status true', () => {
    expect(claimView({ status: true, reason: null, rewarded: 7, needed: 6, next_claim_at: null }))
      .toEqual({ state: 'claimable', key: 'free_links_progress', params: { count: 7, needed: 6, date: null } })
  })

  it.each([
    ['cooldown', 'free_links_cooldown'],
    ['not_enough_reports', 'free_links_progress'],
    ['unused_codes', 'free_links_unused'],
    ['account_too_new', 'free_links_too_new'],
    ['promo_account', 'free_links_promo_account'],
    ['signups_closed', 'free_links_closed'],
    ['banned', 'free_links_not_allowed'],
    ['blocked', 'free_links_not_allowed'],
    ['account_unverified', 'free_links_not_allowed'],
    ['something_new', 'free_links_not_allowed']
  ])('explains a refusal (%s)', (reason, key) => {
    const v = claimView({ status: false, reason, rewarded: 2, needed: 6, next_claim_at: '2027-01-13T12:00:00.000Z' })
    expect(v).toMatchObject({ state: 'refused', key, params: { count: 2, needed: 6, date: '2027-01-13T12:00:00.000Z' } })
  })

  it('has every message in every language', () => {
    const fs = require('fs')
    const path = require('path')
    const dir = path.join(__dirname, '../../../lang')
    const keys = ['free_links_cooldown', 'free_links_progress', 'free_links_unused', 'free_links_too_new',
      'free_links_promo_account', 'free_links_closed', 'free_links_not_allowed', 'free_links_expires']
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8')
      for (const k of keys) expect([f, k, new RegExp('\\n  ' + k + ": '").test(src)]).toEqual([f, k, true])
      const progress = src.split('\n').find((l) => l.startsWith('  free_links_progress:'))
      expect([f, progress.includes('_COUNT_') && progress.includes('_NEEDED_')]).toEqual([f, true])
    }
  })
  it('no session on this device asks to log in again', () => {
    expect(claimView({ status: false, reason: 'no_session' })).toEqual({ state: 'refused', key: 'session_expired_login_again', params: {} })
  })
})
