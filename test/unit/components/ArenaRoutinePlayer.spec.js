import { mount } from '@vue/test-utils'
import ArenaRoutinePlayer from '~/components/ArenaRoutinePlayer.vue'
import { MOBILITY_ROUTINE } from '~/utils/arenaRoutine'

const make = (props = {}) => mount(ArenaRoutinePlayer, {
  propsData: { routine: MOBILITY_ROUTINE, ...props },
  mocks: { $t: (k, p) => k + (p ? JSON.stringify(p) : '') },
  attachTo: document.body
})

describe('components/ArenaRoutinePlayer (#189)', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('starts on the requested move and steps through in order', async () => {
    const w = make({ startIndex: 2 })
    expect(w.find('.rp__name').text()).toBe('Seated windshield wipers')
    expect(w.find('.rp__count').text()).toBe('Arena_Routine_Move_Of{"n":3,"total":5}')
    await w.find('.rp__next').trigger('click')
    expect(w.find('.rp__name').text()).toBe('Couch hip lift')
    await w.find('.rp__back').trigger('click')
    await w.find('.rp__back').trigger('click')
    expect(w.find('.rp__name').text()).toBe('Figure-4 hip thrust')
    w.destroy()
  })

  it('clamps an out-of-range start and disables Back on the first move', () => {
    expect(make({ startIndex: 99 }).find('.rp__name').text()).toBe('Tabletop kicks')
    const first = make({ startIndex: -3 })
    expect(first.find('.rp__name').text()).toBe('Couch knee drop')
    expect(first.find('.rp__back').attributes('disabled')).toBe('disabled')
  })

  it('on the last move: finish hands off to check-in only when allowed', async () => {
    const can = make({ startIndex: 4, canCheckIn: true })
    expect(can.find('.rp__next').text()).toContain('Arena_Routine_Finish_Checkin')
    await can.find('.rp__next').trigger('click')
    expect(can.emitted().finish).toHaveLength(1)
    const cannot = make({ startIndex: 4, canCheckIn: false })
    expect(cannot.find('.rp__next').text()).toContain('Arena_Routine_Finish')
    await cannot.find('.rp__next').trigger('click')
    expect(cannot.emitted().finish).toBeUndefined()
    expect(cannot.emitted().close).toHaveLength(1)
  })

  it('shows the safety note on every move, closes on X, and mounts on <body>', async () => {
    const w = make()
    expect(w.find('.rp__safety').text()).toContain('comfortable range')
    expect(w.element.parentNode).toBe(document.body)
    await w.find('.rp__close').trigger('click')
    expect(w.emitted().close).toHaveLength(1)
  })

  it('review: Tab stays inside the dialog and focus returns to the opener on close', async () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const w = make({ startIndex: 1 })
    const buttons = w.findAll('button').wrappers.filter(b => !b.attributes('disabled'))
    const first = buttons[0].element
    const last = buttons[buttons.length - 1].element
    last.focus()
    await w.find('.rp').trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    first.focus()
    await w.find('.rp').trigger('keydown', { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    w.destroy()
    expect(document.activeElement).toBe(opener)
  })

  it('routine text is marked LTR English so it renders inside RTL pages', () => {
    const c = make().find('.rp__content')
    expect(c.attributes('dir')).toBe('ltr')
    expect(c.attributes('lang')).toBe('en')
  })

  it('review: plays the animated loop, with the still frame for reduced motion', () => {
    const w = make({ startIndex: 2 })
    const src = w.find('.rp__art picture source')
    expect(src.attributes('media')).toBe('(prefers-reduced-motion: reduce)')
    expect(src.attributes('srcset')).toBe('/img/arena/moves/seated-windshield-wipers.svg')
    expect(w.find('.rp__art picture img').attributes('src')).toBe('/img/arena/moves/seated-windshield-wipers.webp')
  })
})
