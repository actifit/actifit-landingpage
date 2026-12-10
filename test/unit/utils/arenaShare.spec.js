import {
  SHARE_CONTAINERS, DEFAULT_SHARE_CONTAINER, shareProgress, shareRoutineLabel, buildShareText,
  buildShareMeta, sharePermlink, buildShareComment, shareReplyUrl, sharedStorageKey, pickContainerPost, shareSeriesId
} from '~/utils/arenaShare'
import en from '~/lang/en_US'

// a tiny vue-i18n stand-in over the real English strings
const t = (k, p) => String(en[k] || k).replace(/\{(\w+)\}/g, (_, x) => (p && p[x] !== undefined ? p[x] : ''))

describe('utils/arenaShare ("Share your check-in")', () => {
  it('offers Waves, Snaps and Threads with Ecency Waves as the default', () => {
    expect(SHARE_CONTAINERS.map(c => c.account)).toEqual(['ecency.waves', 'peak.snaps', 'leothreads'])
    expect(DEFAULT_SHARE_CONTAINER).toBe('ecency.waves')
  })

  it('progress: n = check-ins done this round (today included), total = possible days', () => {
    const cells = [{ state: 'done' }, { state: 'missed' }, { state: 'done' }, { state: 'done' }, { state: 'future' }]
    expect(shareProgress(cells)).toEqual({ n: 3, total: 5 })
    expect(shareProgress(null)).toEqual({ n: 0, total: 0 })
  })

  it('routine label: title plus the picked level only when there is a choice', () => {
    expect(shareRoutineLabel({ title: 'Hip Flow', levels: ['easy', 'standard'], level: 'easy' }, t)).toBe('Hip Flow (Easy)')
    expect(shareRoutineLabel({ title: 'Hip Flow', levels: ['standard'], level: 'standard' }, t)).toBe('Hip Flow')
    expect(shareRoutineLabel({ levels: ['easy', 'hard'], level: 'hard' }, t)).toBe('Hard')
    // the bundled Mobility routine has no title: nothing to add
    expect(shareRoutineLabel({ minutes: 6, moves: [] }, t)).toBe('')
    expect(shareRoutineLabel(null, t)).toBe('')
  })

  it('builds the prefilled text with and without the routine part', () => {
    expect(buildShareText({ n: 3, total: 14, title: '14-Day Mobility', routineLabel: 'Hip Flow (Easy)' }, t))
      .toBe('Day 3/14 · 14-Day Mobility ✅ Hip Flow (Easy) — join me: https://actifit.io/arena #actifit #actifitarena')
    expect(buildShareText({ n: 1, total: 14, title: '14-Day Mobility', routineLabel: '' }, t))
      .toBe('Day 1/14 · 14-Day Mobility ✅ — join me: https://actifit.io/arena #actifit #actifitarena')
    expect(buildShareText({ n: 2, total: 6, title: 'Core 3x', routineLabel: '', scheduled: true }, t))
      .toMatch(/^Session 2\/6 · Core 3x ✅/)
  })

  it('json_metadata carries the series id, the round id, the check-in count and the UTC date', () => {
    const round = { id: 'core_series@2026-12-01', parent_id: 'core_series' }
    expect(buildShareMeta(round, 4, '2026-12-10', '1.14.77')).toEqual({
      app: 'actifit/1.14.77',
      tags: ['actifit', 'actifitarena'],
      arena: { challenge_id: 'core_series', round_id: 'core_series@2026-12-01', day: 4, date: '2026-12-10' }
    })
    // a challenge that is not a round of a series is its own series
    expect(buildShareMeta({ id: 'def_mobility_14d' }, 1, '2026-12-10').arena).toEqual({ challenge_id: 'def_mobility_14d', round_id: 'def_mobility_14d', day: 1, date: '2026-12-10' })
    expect(buildShareMeta({ id: 'x' }, 1, '2026-12-10').app).toBe('actifit')
  })

  it('series id: parent_id only for its own rounds or official challenges, else the id without @date', () => {
    expect(shareSeriesId({ id: 'mob@2026-12-01', parent_id: 'mob' })).toBe('mob')
    expect(shareSeriesId({ id: 'def_mobility_14d', parent_id: 'mobility', origin_tier: 'official' })).toBe('mobility')
    // an unrelated parent_id on a community challenge is not trusted
    expect(shareSeriesId({ id: 'mine@2026-12-01', parent_id: 'someone_else' })).toBe('mine')
    expect(shareSeriesId({ id: 'mine@2026-12-01' })).toBe('mine')
    expect(shareSeriesId({ id: 'plain' })).toBe('plain')
  })

  it('picks the container thread by permlink prefix, else the newest root post (no age check)', () => {
    const posts = [
      { author: 'peak.snaps', permlink: 'announcement-v2' },
      { author: 'peak.snaps', permlink: 'snap-container-2026-12-10' },
      { author: 'peak.snaps', permlink: 'snap-container-2026-12-09' }
    ]
    expect(pickContainerPost(posts, 'peak.snaps')).toEqual({ author: 'peak.snaps', permlink: 'snap-container-2026-12-10' })
    expect(pickContainerPost([{ author: 'leothreads', permlink: 'old-note' }, { author: 'leothreads', permlink: 'leothread-2026-10-20' }], 'leothreads').permlink).toBe('leothread-2026-10-20')
    expect(pickContainerPost([{ author: 'ecency.waves', permlink: 'something' }, { author: 'ecency.waves', permlink: 'other' }], 'ecency.waves').permlink).toBe('something')
    // reblogs by others and replies are not threads
    expect(pickContainerPost([{ author: 'bob', permlink: 'waves-x' }, { author: 'ecency.waves', permlink: 'waves-y', parent_author: 'z' }], 'ecency.waves')).toBe(null)
    expect(pickContainerPost(null, 'ecency.waves')).toBe(null)
  })

  it('permlinks are unique per timestamp and valid Hive permlinks', () => {
    expect(sharePermlink('ecency.waves', 1765353600000)).toBe('re-ecency-waves-1765353600000')
    expect(sharePermlink('peak.snaps', 1)).not.toBe(sharePermlink('peak.snaps', 2))
    expect(sharePermlink('leothreads', 5)).toMatch(/^[a-z0-9-]+$/)
  })

  it('the comment op replies under the container post', () => {
    const op = buildShareComment({ author: 'alice', parent: { author: 'ecency.waves', permlink: 'waves-2026-12-10' }, body: 'hi', meta: { a: 1 }, permlink: 're-x-1' })
    expect(op).toEqual({ author: 'alice', title: '', body: 'hi', parent_author: 'ecency.waves', parent_permlink: 'waves-2026-12-10', permlink: 're-x-1', json_metadata: '{"a":1}' })
  })

  it('links the reply on the container\'s own frontend', () => {
    expect(shareReplyUrl('ecency.waves', 'alice', 'p')).toBe('https://ecency.com/@alice/p')
    expect(shareReplyUrl('peak.snaps', 'alice', 'p')).toBe('https://peakd.com/@alice/p')
    expect(shareReplyUrl('leothreads', 'alice', 'p')).toBe('https://inleo.io/threads/view/alice/p')
  })

  it('remembers a share per round, athlete and UTC day', () => {
    expect(sharedStorageKey('r1', 'alice', '2026-12-10')).not.toBe(sharedStorageKey('r1', 'alice', '2026-12-11'))
  })
})
