import { mount } from '@vue/test-utils'
import ArenaRoutinePlayer from '~/components/ArenaRoutinePlayer.vue'
import { MOBILITY_ROUTINE } from '~/utils/arenaRoutine'

// Trello #203: served routines with timed holds get a countdown in the player.
const routine = {
  minutes: 8, safety: 'Breathe.', lang: 'en',
  moves: [
    { key: 'plank', name: 'Plank', focus: 'Core', dose: { type: 'hold', value: 3, sets: 2, rest_s: 2 }, cues: ['Tight'], art: null },
    { key: 'squat', name: 'Wall sit', focus: 'Legs', dose: { type: 'hold', value: 5 }, cues: ['Back flat'], art: null },
    { key: 'bridge', name: 'Bridge', focus: 'Glutes', dose: { type: 'reps', value: 10 }, cues: ['Squeeze'], art: null }
  ]
}
const make = (props = {}) => mount(ArenaRoutinePlayer, {
  propsData: { routine, ...props },
  mocks: { $t: (k, p) => k + (p ? JSON.stringify(p) : '') },
  attachTo: document.body
})

describe('components/ArenaRoutinePlayer hold timer (#203)', () => {
  let now
  beforeEach(() => {
    jest.useFakeTimers()
    now = 1e12
    jest.spyOn(Date, 'now').mockImplementation(() => now)
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    document.body.innerHTML = ''
  })
  const advance = async (w, ms) => { now += ms; jest.advanceTimersByTime(ms); await w.vm.$nextTick() }

  it('counts a hold down, rests between sets, then finishes', async () => {
    const w = make()
    expect(w.find('.rp__reps').text()).toBe('Arena_Dose_Sets{"sets":2,"dose":"Arena_Dose_Hold{\\"n\\":3}"}')
    expect(w.find('.rp__timer-left').text()).toBe('3s')
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":1,"total":2}')
    await w.find('.rp__timer-btn').trigger('click')
    await advance(w, 1000)
    expect(w.find('.rp__timer-left').text()).toBe('2s')
    await advance(w, 2000)
    // set 1 done → rest
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Rest')
    expect(w.find('.rp__timer-btn').text()).toContain('Arena_Timer_Skip_Rest')
    await advance(w, 2000)
    // rest over → set 2 starts by itself
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":2,"total":2}')
    await advance(w, 3000)
    expect(w.find('.rp__timer-done').exists()).toBe(true)
    w.destroy()
  })

  it('pause keeps the time; skipping rest starts the next set; reset starts over', async () => {
    const w = make()
    await w.find('.rp__timer-btn').trigger('click')
    await advance(w, 1000)
    await w.find('.rp__timer-btn').trigger('click') // pause
    await advance(w, 5000)
    expect(w.find('.rp__timer-left').text()).toBe('2s')
    await w.find('.rp__timer-btn').trigger('click') // resume
    await advance(w, 2000)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Rest')
    await w.find('.rp__timer-btn').trigger('click') // skip rest
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":2,"total":2}')
    expect(w.find('.rp__timer-left').text()).toBe('3s')
    await w.find('.rp__timer-reset').trigger('click')
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":1,"total":2}')
    expect(w.vm.running).toBe(false)
    w.destroy()
  })

  it('a new move gets a fresh timer; reps moves and the bundled routine show none', async () => {
    const w = make()
    await w.find('.rp__timer-btn').trigger('click')
    await advance(w, 1000)
    await w.find('.rp__next').trigger('click')
    expect(w.find('.rp__name').text()).toBe('Wall sit')
    expect(w.find('.rp__timer-left').text()).toBe('5s')
    expect(w.vm.running).toBe(false)
    await w.find('.rp__next').trigger('click')
    expect(w.find('.rp__timer').exists()).toBe(false)
    expect(w.find('.rp__reps').text()).toBe('Arena_Dose_Reps{"n":10}')
    w.destroy()
    const mob = make({ routine: MOBILITY_ROUTINE })
    expect(mob.find('.rp__timer').exists()).toBe(false)
    expect(mob.find('.rp__reps').text()).toBe('20 each side')
    expect(mob.find('.rp__content').attributes('lang')).toBe('en')
    mob.destroy()
  })

  it('review: pausing keeps the exact time left (no rounding up on resume)', async () => {
    const w = make()
    await w.find('.rp__timer-btn').trigger('click')
    await advance(w, 900) // 2.1 s left, shown as 3s
    await w.find('.rp__timer-btn').trigger('click') // pause
    expect(w.vm.leftMs).toBe(2100)
    await w.find('.rp__timer-btn').trigger('click') // resume
    await advance(w, 2100)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Rest')
    w.destroy()
  })

  it('parity: no rest → the next set starts by itself and is announced; a level change resets the timer', async () => {
    const noRest = { ...routine, moves: [{ ...routine.moves[0], dose: { type: 'hold', value: 2, sets: 2, rest_s: 0 } }] }
    const w = make({ routine: noRest })
    await w.find('.rp__timer-btn').trigger('click')
    await advance(w, 2000)
    expect(w.vm.running).toBe(true)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":2,"total":2}')
    expect(w.vm.timerAnnouncement).toBe('Arena_Timer_Set{"n":2,"total":2}')
    await advance(w, 1000)
    await w.setProps({ routine: { ...noRest, moves: [{ ...noRest.moves[0], dose: { type: 'hold', value: 9 } }] } })
    expect(w.vm.running).toBe(false)
    expect(w.find('.rp__timer-left').text()).toBe('9s')
    w.destroy()
  })

  it('parity: a per-side hold runs side 1, a 5 s switch, then side 2 by itself', async () => {
    const sides = { ...routine, moves: [{ ...routine.moves[0], dose: { type: 'hold', value: 3, per_side: true, sets: 2, rest_s: 2 } }] }
    const w = make({ routine: sides })
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":1,"total":2} · Arena_Timer_Side{"n":1}')
    await w.find('.rp__timer-btn').trigger('click')
    await advance(w, 3000)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Switch')
    expect(w.find('.rp__timer-left').text()).toBe('5s')
    expect(w.vm.timerAnnouncement).toBe('Arena_Timer_Switch')
    await advance(w, 5000)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":1,"total":2} · Arena_Timer_Side{"n":2}')
    expect(w.vm.running).toBe(true)
    await advance(w, 3000)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Rest')
    await advance(w, 2000)
    expect(w.find('.rp__timer-phase').text()).toBe('Arena_Timer_Set{"n":2,"total":2} · Arena_Timer_Side{"n":1}')
    // review: the new set announces its side too
    expect(w.vm.timerAnnouncement).toBe('Arena_Timer_Set{"n":2,"total":2} · Arena_Timer_Side{"n":1}')
    await advance(w, 3000) // side 1
    await advance(w, 5000) // switch
    await advance(w, 3000) // side 2
    expect(w.find('.rp__timer-done').exists()).toBe(true)
    w.destroy()
  })

  it('closing mid-hold stops the timer', () => {
    const w = make()
    w.find('.rp__timer-btn').trigger('click')
    expect(w.vm.timer).not.toBeNull()
    const vm = w.vm
    w.destroy()
    expect(vm.timer).toBeNull()
  })

  it('a translated routine is marked with its language and follows the page direction', () => {
    const w = make({ routine: { ...routine, lang: 'ar' } })
    const c = w.find('.rp__content')
    expect(c.attributes('lang')).toBe('ar')
    expect(c.attributes('dir')).toBeUndefined()
    w.destroy()
  })
})
