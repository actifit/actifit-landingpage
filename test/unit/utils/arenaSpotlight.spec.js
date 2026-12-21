import {
  pendingSpotlightWinner, qualityCheck, knownRoutineTitle, ROUTINE_TITLES, spotlightHint, spotlightBody, buildSpotlightMeta, spotlightStorageKey, SPOTLIGHT_QUALITY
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

  test('a skipped winner in the middle of the order promotes the next one', () => {
    const d = doc({ winner_rule: { winners: 3 }, skipped: [{ username: 'irisworld' }] })
    expect(pendingSpotlightWinner(d, 'manuvert')).toBe(true)
    expect(pendingSpotlightWinner(d, 'irisworld')).toBe(false)
    expect(pendingSpotlightWinner(d, 'tom45p')).toBe(true)
    expect(pendingSpotlightWinner(d, 'chessguy-actifit')).toBe(true)
    expect(pendingSpotlightWinner(d, 'beelshops')).toBe(false)
  })

  test('voted and skipped mixed', () => {
    const d = doc({ winner_rule: { winners: 3 }, winners: [{ username: 'manuvert' }], skipped: [{ username: 'tom45p' }, { username: 'beelshops' }] })
    expect(pendingSpotlightWinner(d, 'manuvert')).toBe(false) // voted
    expect(pendingSpotlightWinner(d, 'irisworld')).toBe(true)
    expect(pendingSpotlightWinner(d, 'tom45p')).toBe(false) // skipped
    expect(pendingSpotlightWinner(d, 'chessguy-actifit')).toBe(true)
    expect(pendingSpotlightWinner(d, 'beelshops')).toBe(false) // skipped
    expect(pendingSpotlightWinner(d, 'wahaceggy')).toBe(false) // slots: manuvert (voted), irisworld, chessguy-actifit
  })

  test('the live doc shape: W = 7 of 16', () => {
    const live = {
      round_id: 'def_weekly_step_league@2026-12-02',
      state: 'voting',
      winner_rule: { winners_per_5: 2, max_winners: 10, min_winners: 1, winners: 7 },
      order: ['manuvert', 'irisworld', 'tom45p', 'chessguy-actifit', 'beelshops', 'wahaceggy', 'mrwellknown', 'uggya', 'freed99', 'fredkese', 'bulkovam', 'stuartcturnbull', 'tuffopp', 'ghouse25', 'harharhar02', 'fnzcmd'],
      winners: [],
      skipped: [],
      shoutouts: { waves: null, threads: null }
    }
    expect(live.order.filter(u => pendingSpotlightWinner(live, u))).toEqual(live.order.slice(0, 7))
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

// ---- quality check corpus ------------------------------------------------------------
// KEEP IN STEP with actifit-bot tests/arena_spotlight.test.js (the qualityCheck cases
// there are copied here verbatim): utils/arenaSpotlight.js qualityCheck is a port of the
// bot's, and a reply the composer allows but the bot refuses would cost a winner their vote.
describe('qualityCheck (port of the bot\'s; shared corpus)', () => {
  const GOOD = 'Planks felt much easier today, my core is finally getting stronger after two weeks!'
  const q = (t) => qualityCheck(t).ok
  const TAIL = (join, https) => ' — ' + join + ': ' + (https ? 'https://' : '') + 'actifit.io/arena #actifit #actifitarena'
  const PREFILLS = {
    web_en: 'Day 3/14 · 14-Day Mobility ✅ Hip Flow (Easy)' + TAIL('join me', true),
    web_en_session: 'Session 2/6 · Hold Strong ✅ Plank Ladder (Hard)' + TAIL('join me', true),
    web_es: 'Día 3/14 · Movilidad de 14 días ✅ Flujo de cadera (Fácil)' + TAIL('únete', true),
    web_it: 'Giorno 3/14 · Mobilità in 14 giorni ✅' + TAIL('unisciti a me', true),
    web_ar: 'اليوم 3/14 · تحدي المرونة ✅ تمارين الورك' + TAIL('انضم إليّ', true),
    web_de: 'Einheit 2/6 · Hold Strong ✅ Plank-Leiter (Schwer)' + TAIL('mach mit', true),
    android_en: 'Day 3/14 of the 14-Day Mobility ✅ Hip Flow (Easy)' + TAIL('join me', false),
    android_es: 'Sesión 2/6: Hold Strong ✅' + TAIL('únete', false),
    android_it: 'Giorno 3/14: Mobilità in 14 giorni ✅ Flusso anche (Facile)' + TAIL('unisciti a me', false),
    android_ar: 'الجلسة 2/6 من Hold Strong ✅' + TAIL('انضم إليّ', false),
    android_de: 'Tag 3/14: 14-Tage-Mobilität ✅ Hüftfluss (Leicht)' + TAIL('mach mit', false),
    android_ko: '14일 모빌리티 3/14일차 ✅ 고관절 플로우' + TAIL('함께해요', false),
    android_zh: '14天灵活性挑战 第 3/14 天 ✅' + TAIL('和我一起', false),
    android_hi: '14-दिवसीय गतिशीलता का दिन 3/14 ✅' + TAIL('मेरे साथ जुड़ें', false)
  }

  test('an 80-char official title (quotableTitle max) is still recognised as prefill', () => {
    const title = 'Eighty Character Official Arena Title For Testing The Prefill Head Limits Ok Yes'
    expect(title.length).toBe(80)
    const web = 'Day 3/14 · ' + title + ' ✅ Hip Flow (Easy)' + TAIL('join me', true)
    const android = 'Day 3/14 of the ' + title + ' ✅ Hip Flow (Easy)' + TAIL('join me', false)
    for (const t of [web, android]) {
      expect(q(t)).toBe(false)
      expect(q(t + '\n' + t)).toBe(false)
      expect(q(t + ' My hips feel so much looser after this week, really enjoying it.')).toBe(true)
    }
  })

  test.each(Object.entries(PREFILLS))('an unedited prefill fails, alone or pasted twice (%s)', (name, text) => {
    expect(q(text)).toBe(false)
    expect(q(text + '\n' + text)).toBe(false)
  })

  test.each(Object.entries(PREFILLS))('the prefill plus a real sentence passes (%s)', (name, text) => {
    expect(q(text + ' My hips feel so much looser after this week, really enjoying it.')).toBe(true)
  })

  test.each(Object.entries(PREFILLS))('text BEFORE the prefill is kept, same line or line above (%s)', (name, text) => {
    const mine = 'My hips feel so much looser after this week, really enjoying it.'
    expect(q(mine + ' ' + text)).toBe(true)
    expect(q(mine + '\n' + text)).toBe(true)
    expect(q(text + ' ' + text)).toBe(false)
  })

  test('a ✅ in the user\'s own text is not a prefill; a message in the routine-detail slot counts', () => {
    expect(q('Finished my 5k run this morning before work ✅ legs ok')).toBe(true)
    expect(q('Finished my 5k run this morning before work, legs are fine ✅')).toBe(true)
    expect(q('Day 3/14 · 14-Day Mobility ✅ My hips feel so much looser after this week, really enjoying it — join me: https://actifit.io/arena #actifit #actifitarena')).toBe(true)
    expect(q('Day 3/14 · 14-Day Mobility ✅ Hip Flow (Easy) — join me: https://actifit.io/arena #actifit #actifitarena')).toBe(false)
  })

  test('gibberish, greetings, generic comments and lorem ipsum fail; real sentences pass', () => {
    expect(q(GOOD)).toBe(true)
    expect(q('Rainy walk today but got my steps in')).toBe(true)
    expect(q('soooooo good today, really proud of finishing it all')).toBe(true)
    expect(q('Oggi mi sono allenato molto e mi sento davvero bene')).toBe(true)
    expect(q('Hoy terminé la rutina completa y me siento con mucha energía')).toBe(true)
    expect(q('hi')).toBe(false)
    expect(q('hello hello gm test hi hey hello gm test hi')).toBe(false)
    expect(q('Nice post, thanks for sharing, keep it up! Great work')).toBe(false)
    expect(q('lorem ipsum dolor sit amet consectetur adipiscing elit sed do')).toBe(false)
    expect(q('asdf qwer zxcv asdfgh jkl qwerty uiop hjkl fghj')).toBe(false)
    expect(q('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(false)
    expect(q('great great great great great great great great')).toBe(false)
    expect(q('xkcd bcdf ghjkl mnpq rstvw xzbc dfgh brrr')).toBe(false)
    expect(q('baeiou teaoui miaeou souiea luoeai riaeou')).toBe(false)
    expect(q('🔥🔥🔥💪💪💪 #actifit #fitness #hive @friend https://example.com/x')).toBe(false)
    expect(q('Property values and liberty matter less than a good workout every morning')).toBe(true)
    expect(qualityCheck(GOOD, { ...SPOTLIGHT_QUALITY, minWords: 40 }).ok).toBe(false)
  })

  test('non-Latin scripts are measured fairly', () => {
    expect(q('오늘 스트레칭이 정말 시원했어요 내일도 꼭 할게요')).toBe(true)
    expect(q('今天的拉伸感觉很好，明天继续坚持锻炼身体')).toBe(true)
    expect(q('आज की सैर बहुत अच्छी रही और मैंने अपने कदम पूरे किए')).toBe(true)
    expect(q('今天很好')).toBe(false)
    expect(q('오늘 운동 완료! 기분 좋아요')).toBe(true)
    expect(q('운동 완료')).toBe(false)
    expect(q('йцукен фывапр ячсмит йцукен фыва')).toBe(false)
    expect(q('Сегодня хорошо потренировался, ноги устали но настроение отличное')).toBe(true)
    expect(q('Nice post my friend, very good buddy')).toBe(false)
    expect(q('Sed ut perspiciatis unde omnis iste natus error sit voluptatem')).toBe(false)
  })

  // Website-only additions (from the PR #619 review): looked fine to a simple word
  // count, but the bot refuses them.
  test.each([
    'Glad I made it this week',
    'Yay! I did it, thank you',
    'Wow thanks so much guys',
    'nice good great cool thanks',
    'it is me on it',
    'go go go go go',
    'asdf qwer zxcv hjkl uiop',
    '今天跑步十公里感觉很',
    '今天跑步十公里感觉很好'
  ])('the composer blocks what the bot refuses: %s', (text) => {
    expect(qualityCheck(spotlightBody(text)).ok).toBe(false)
    expect(spotlightHint(text)).not.toBe(null)
  })

  test('the posted body (+ #actifit) scores like the text alone', () => {
    expect(qualityCheck(spotlightBody(GOOD)).ok).toBe(true)
    expect(qualityCheck(spotlightBody('오늘 많이 걸었어요')).ok).toBe(true)
    expect(spotlightBody('  hi there ')).toBe('hi there #actifit')
  })
})

describe('spotlightHint', () => {
  test('maps the bot\'s reasons to three hints', () => {
    expect(spotlightHint('Planks felt much easier today, my core is finally getting stronger')).toBe(null)
    expect(spotlightHint('Glad I made it this week')).toBe('more')
    expect(spotlightHint('Nice post, thanks for sharing, keep it up! Great work')).toBe('generic')
    expect(spotlightHint('great great great great great great great great')).toBe('generic')
    expect(spotlightHint('asdf qwer zxcv hjkl uiop asdfgh qwerty zxcvb')).toBe('real')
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

// KEEP IN STEP with actifit-bot tests/arena_spotlight.test.js "prefill detail = a routine title".
describe('prefill detail = a routine title', () => {
  const pre = d => 'Day 3/14 ✅ ' + d + ' — Join me: actifit.io/arena #actifit #actifitarena'
  const LONG = ['Rutina de fuerza y estiramiento para todo el cuerpo']
  test.each([
    'Hold Strong routine', 'Hold Strong routine!', 'Hold Strong routine (Hard).', 'Hold Strong routine · Difícil',
    'Hold Strong routine - Schwer 💪', 'Hard: Hold Strong routine', 'Rutina Hold Strong (Difícil)!!', 'Hold Strong 루틴 · 어려움',
    'Комплекс Hold Strong（Сложный）', 'HOLD  STRONG\u00a0ROUTINE?!', '14-Day Mobility routine.'
  ])('"%s" is a routine title (+ level)', (d) => {
    expect(knownRoutineTitle(d)).toBe(true)
  })
  test.each([
    'Hold Strong routine (finally nailed the plank, so proud)', 'Hold Strong routine was tough today', 'My own words', '',
    'Hold Strong', 'Hard'
  ])('"%s" is NOT (the user\'s text stays)', (d) => {
    expect(knownRoutineTitle(d)).toBe(false)
  })
  test('an unedited share of a long routine title fails in every form', () => {
    for (const d of [LONG[0] + ' (Difícil)', LONG[0] + ' · Difícil', LONG[0] + ' · Difícil!! 💪', 'Difícil: ' + LONG[0] + '.']) {
      expect(knownRoutineTitle(d, LONG)).toBe(true)
    }
    expect(knownRoutineTitle(LONG[0] + ' (hoy terminé todas las series sin parar, estoy orgulloso)', LONG)).toBe(false)
  })
  test('bare shares fail; text after or inside a non-level bracket counts', () => {
    expect(qualityCheck(pre('Hold Strong routine · Difícil!!')).ok).toBe(false)
    expect(qualityCheck(pre('Hold Strong routine (finally nailed the plank, so proud of myself today)')).ok).toBe(true)
    expect(qualityCheck(pre('Hold Strong routine (Hard)') + ' My plank went way longer today and I feel stronger').ok).toBe(true)
  })
  test('stripPrefill uses the rule (looser thresholds, so only the strip decides)', () => {
    const q = { ...SPOTLIGHT_QUALITY, minWords: 2, minLetters: 10 }
    expect(qualityCheck(pre('Hold Strong routine!'), q).ok).toBe(false)
    expect(qualityCheck(pre('Hold Strong routine · Difícil!!'), q).ok).toBe(false)
  })
  test('ROUTINE_TITLES matches the bot\'s pinned set', () => {
    expect([...new Set(ROUTINE_TITLES)].sort()).toEqual([
      '14-Day Mobility routine', 'Hold Strong Routine', 'Hold Strong routine', 'Hold Strong rutini', 'Hold Strong रूटीन',
      'Hold Strong ルーティン', 'Hold Strong 练习', 'Hold Strong 루틴', 'Hold Strong-routine', 'Rotina Hold Strong',
      'Routine Hold Strong', 'Rutina Hold Strong', 'Trening Hold Strong', 'Ìlànà Hold Strong', 'Комплекс Hold Strong',
      'روتين Hold Strong',
      'Daily Hops routine', 'Daily Hops Routine', 'Daily Hops rutini', 'Daily Hops रूटीन', 'Daily Hops ルーティン', 'Daily Hops 练习',
      'Daily Hops 루틴', 'Daily Hops-routine', 'Rotina Daily Hops', 'Routine Daily Hops', 'Rutina Daily Hops', 'Trening Daily Hops',
      'Ìlànà Daily Hops', 'Комплекс Daily Hops', 'روتين Daily Hops'
    ].sort())
  })
})
