import {
  pendingSpotlightWinner, spotlightWordCount, buildSpotlightMeta, spotlightStorageKey, SPOTLIGHT_MIN_WORDS
} from '~/utils/arenaSpotlight'

const ORDER = ['manuvert', 'irisworld', 'tom45p', 'chessguy-actifit', 'beelshops', 'wahaceggy']
const doc = (over = {}) => ({
  round_id: 'def_weekly_step_league@2026-12-02',
  state: 'voting',
  winner_rule: { winners_per_5: 2, max_winners: 10, min_winners: 1, winners: 2 },
  order: ORDER,
  winners: [],
  skipped: [],
  ...over
})

describe('pendingSpotlightWinner', () => {
  test('the first W names of the order are pending winners while voting', () => {
    expect(pendingSpotlightWinner(doc(), 'manuvert')).toBe(true)
    expect(pendingSpotlightWinner(doc(), 'irisworld')).toBe(true)
    expect(pendingSpotlightWinner(doc(), 'tom45p')).toBe(false)
  })

  test('matches usernames case-insensitively', () => {
    expect(pendingSpotlightWinner(doc(), 'ManuVert')).toBe(true)
  })

  test('only the voting state counts', () => {
    for (const state of ['drawn', 'publishing', 'done', 'skipped', undefined]) {
      expect(pendingSpotlightWinner(doc({ state }), 'manuvert')).toBe(false)
    }
  })

  test('a voted winner is no longer pending (winners are { username } objects)', () => {
    expect(pendingSpotlightWinner(doc({ winners: [{ username: 'manuvert', post: null }] }), 'manuvert')).toBe(false)
    expect(pendingSpotlightWinner(doc({ winners: [{ username: 'manuvert' }] }), 'irisworld')).toBe(true)
  })

  test('a skipped winner is not pending, and the next name in order moves up', () => {
    const d = doc({ skipped: [{ username: 'manuvert', reason: 'no votable post within 48h' }] })
    expect(pendingSpotlightWinner(d, 'manuvert')).toBe(false)
    expect(pendingSpotlightWinner(d, 'irisworld')).toBe(true)
    expect(pendingSpotlightWinner(d, 'tom45p')).toBe(true)
    expect(pendingSpotlightWinner(d, 'chessguy-actifit')).toBe(false)
  })

  test('order entries may be objects', () => {
    const d = doc({ order: ORDER.map(username => ({ username })) })
    expect(pendingSpotlightWinner(d, 'irisworld')).toBe(true)
    expect(pendingSpotlightWinner(d, 'tom45p')).toBe(false)
  })

  test('missing doc, user, order or winner count is never pending', () => {
    expect(pendingSpotlightWinner(null, 'manuvert')).toBe(false)
    expect(pendingSpotlightWinner(doc(), '')).toBe(false)
    expect(pendingSpotlightWinner(doc(), null)).toBe(false)
    expect(pendingSpotlightWinner(doc({ order: null }), 'manuvert')).toBe(false)
    expect(pendingSpotlightWinner(doc({ winner_rule: null }), 'manuvert')).toBe(false)
    expect(pendingSpotlightWinner(doc(), 'someone-else')).toBe(false)
  })
})

describe('spotlightWordCount', () => {
  test('counts words of 2+ letters', () => {
    expect(spotlightWordCount('Planks felt much easier today')).toBe(5)
    expect(spotlightWordCount('a b c d e f')).toBe(0)
  })

  test('ignores links, mentions and hashtags', () => {
    expect(spotlightWordCount('hi @bob #actifit #fitness https://actifit.io/arena')).toBe(1)
  })

  test('counts accented and non-Latin words', () => {
    expect(spotlightWordCount('Как прошла тренировка сегодня утром')).toBe(5)
    expect(spotlightWordCount('Entraînement très réussi aujourd\'hui, génial')).toBe(5)
  })

  test('scripts without spaces count characters (two per word)', () => {
    expect(spotlightWordCount('今天的训练很顺利')).toBeGreaterThanOrEqual(4)
    expect(spotlightWordCount('今天跑步十公里感觉很好')).toBeGreaterThanOrEqual(SPOTLIGHT_MIN_WORDS)
  })
})

describe('buildSpotlightMeta', () => {
  test('tags the reply with this round and the app version', () => {
    const ch = { id: 'def_weekly_step_league@2026-12-02', parent_id: 'def_weekly_step_league', origin_tier: 'official' }
    expect(buildSpotlightMeta(ch, '1.14.79')).toEqual({
      app: 'actifit/1.14.79',
      tags: ['actifit', 'actifitarena'],
      arena: { challenge_id: 'def_weekly_step_league', round_id: 'def_weekly_step_league@2026-12-02', spotlight: true }
    })
    expect(buildSpotlightMeta(ch).app).toBe('actifit')
  })
})

test('spotlightStorageKey is per round and lowercased user', () => {
  expect(spotlightStorageKey('r@1', 'Bob')).toBe('arena_spotlight_r@1_bob')
})
