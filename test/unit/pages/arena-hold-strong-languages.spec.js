import DetailPage from '~/pages/arena/_id.vue'
import ListPage from '~/pages/arena/index.vue'
import en from '~/lang/en_US.js'

// The challenge text is on the chain in English only; the site shows a translation while it
// is exactly the text that was translated.
const fs = require('fs')
const path = require('path')
const C = DetailPage.computed
const LANG = path.resolve(__dirname, '../../../lang')
const others = fs.readdirSync(LANG).filter(f => f.endsWith('.js') && f !== 'en_US.js')
const load = f => { const m = require(path.join(LANG, f)); return m.default || m }
const HOLD = {
  id: 'def_hold_strong', type: 'daily_focus', origin_tier: 'official', created_by: 'actifit', recurrence: 'Series',
  tagline: 'Four weeks of strength holds, three short sessions a week.',
  how_it_works: 'Every Monday, Wednesday and Friday, do the hold routine at your level, then tap Check in. Sessions count on those UTC days only, from 4 to 31 January. Complete any 10 of the 12 sessions to finish. Older app versions do not show the routine player yet: update the app, or do the routine and check in at https://actifit.io/arena/def_hold_strong'
}
const page = (messages, ch = HOLD) => {
  const ctx = { ch, $t: (k, l) => (l === 'en' ? en : messages)[k] }
  ctx.cat = C.cat.call(ctx)
  return ctx
}

describe('Hold Strong in every language', () => {
  it('there are 13 other languages', () => expect(others).toHaveLength(13))

  it.each(others)('%s: text, tagline and card are translated', (f) => {
    const m = load(f)
    const ctx = page(m)
    const how = C.howItWorks.call(ctx)
    expect(how).toBe(m.Arena_HS_How)
    expect(how).not.toBe(HOLD.how_it_works)
    expect(how.endsWith(' https://actifit.io/arena/def_hold_strong')).toBe(true)
    for (const n of ['10', '12', '31', 'UTC']) expect(how).toContain(n)
    expect(C.tagline.call(ctx)).toBe(m.Arena_HS_Tagline)
    expect(ListPage.methods.tagline.call(ctx, HOLD)).toBe(m.Arena_HS_Tagline)
    expect(m.Arena_HS_Tagline).not.toBe(HOLD.tagline)
  })

  it('English shows the text on the chain', () => {
    expect(C.howItWorks.call(page(en))).toBe(HOLD.how_it_works)
    expect(C.tagline.call(page(en))).toBe(HOLD.tagline)
  })

  it('a changed text, or another challenge with the same text, is shown as it is', () => {
    const ar = load('ar_AE.js')
    expect(C.howItWorks.call(page(ar, { ...HOLD, how_it_works: 'New rules.' }))).toBe('New rules.')
    expect(C.howItWorks.call(page(ar, { ...HOLD, id: 'mine', origin_tier: 'community' }))).toBe(HOLD.how_it_works)
  })

  it('the list card names the recurrence in the page language', () => {
    const rec = ch => ListPage.methods.recurrence.call({ $t: k => k }, ch)
    expect(rec(HOLD)).toBe('Arena_Rec_Series')
    expect(rec({ ...HOLD, recurrence: 'Fortnightly' })).toBe('Fortnightly')
    expect(rec({ ...HOLD, recurrence: 'Seasonal', scoring: { metric: 'routine_completion' } })).toBe('Arena_Every_2_Weeks')
  })

  it('the Arabic minute lines take the noun with the number', () => {
    const ar = load('ar_AE.js')
    for (const k of ['Arena_Routine_Meta', 'Arena_Routine_Min_Left', 'Arena_Routine_Join_Copy', 'Arena_Sessions_Join_Copy']) {
      expect(ar[k]).toContain('{min}')
      expect(ar[k]).not.toContain('{n}')
    }
    expect(C.routineMinutes.call({ routine: { minutes: 15 }, $i18n: { locale: 'ar' } })).toBe('15 دقيقة')
    expect(C.routineMinutes.call({ routine: { minutes: 6 }, $i18n: { locale: 'ar' } })).toBe('6 دقائق')
  })
})
