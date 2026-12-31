<template>
  <div class="rp-backdrop" role="dialog" aria-modal="true" :aria-label="$t('Arena_Routine_Player')" @click.self="$emit('close')" @keydown.esc="$emit('close')">
    <div class="rp" ref="dialog" tabindex="-1" @keydown.tab="trapTab">
      <div class="rp__top">
        <button type="button" class="rp__close" :aria-label="$t('Arena_Routine_Close')" @click="$emit('close')">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
        <span class="rp__count">{{ $t('Arena_Routine_Move_Of', { n: index + 1, total: moves.length }) }}</span>
        <span class="rp__left">{{ $t('Arena_Routine_Min_Left', { n: minutesLeft, min: minutesLeftText }) }}</span>
      </div>

      <div class="rp__bar" aria-hidden="true">
        <span v-for="(m, i) in moves" :key="m.key" class="rp__seg" :class="{ 'is-done': i < index, 'is-on': i === index }"></span>
      </div>

      <div class="rp__art">
        <picture>
          <source :srcset="artUrl(move)" media="(prefers-reduced-motion: reduce)" />
          <img :src="loopUrl(move)" :alt="move.name" />
        </picture>
      </div>

      <!-- English routine text stays LTR inside RTL pages; a translated routine
           (served by the bot, #203) follows the page direction -->
      <div class="rp__content" :dir="lang === 'en' ? 'ltr' : null" :lang="lang">
        <p class="rp__focus">{{ move.focus }}</p>
        <h2 class="rp__name">{{ move.name }}</h2>
        <p class="rp__reps">{{ doseLabel }}</p>
      </div>

      <!-- Hold timer: for a timed hold (dose.type 'hold'). Same plan on web,
           Android and iOS (#203): a per-side hold is side 1, a 5 s switch, side 2;
           the next set starts by itself, after the rest if there is one. -->
      <div v-if="isHold" class="rp__timer">
        <p class="rp__timer-phase">{{ phaseLabel }}</p>
        <p class="rp__timer-left" :class="{ 'is-rest': phase === 'rest' || phase === 'switch' }" aria-live="off">{{ secondsLeft }}<small>s</small></p>
        <p class="sr-only" aria-live="polite">{{ timerAnnouncement }}</p>
        <div class="rp__timer-actions">
          <button v-if="(!running || phase === 'rest') && phase !== 'done'" type="button" class="rp__timer-btn" @click="startTimer">
            <i class="fas fa-play" aria-hidden="true"></i> {{ phase === 'rest' ? $t('Arena_Timer_Skip_Rest') : $t('Arena_Timer_Start') }}
          </button>
          <button v-else-if="running" type="button" class="rp__timer-btn" @click="pauseTimer">
            <i class="fas fa-pause" aria-hidden="true"></i> {{ $t('Arena_Timer_Pause') }}
          </button>
          <p v-else class="rp__timer-done"><i class="fas fa-check" aria-hidden="true"></i> {{ $t('Arena_Timer_Done') }}</p>
          <button v-if="phase !== 'hold' || running || secondsLeft !== holdSeconds || set > 1 || side > 1" type="button" class="rp__timer-reset" @click="resetTimer">{{ $t('Arena_Timer_Reset') }}</button>
        </div>
      </div>

      <div class="rp__content" :dir="lang === 'en' ? 'ltr' : null" :lang="lang">
        <ul class="rp__cues">
          <li v-for="c in move.cues" :key="c">{{ c }}</li>
        </ul>
        <p v-if="routine.safety" class="rp__safety"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> {{ routine.safety }}</p>
      </div>

      <div class="rp__actions">
        <button type="button" class="rp__back" :disabled="index === 0" @click="index--">
          <i class="fas fa-arrow-left rp__dir" aria-hidden="true"></i> {{ $t('Arena_Routine_Back') }}
        </button>
        <button v-if="!isLast" type="button" class="rp__next" @click="index++">
          {{ $t('Arena_Routine_Next') }} <i class="fas fa-arrow-right rp__dir" aria-hidden="true"></i>
        </button>
        <button v-else-if="canCheckIn" type="button" class="rp__next" @click="$emit('finish')">
          <i class="fas fa-check" aria-hidden="true"></i> {{ $t('Arena_Routine_Finish_Checkin') }}
        </button>
        <button v-else type="button" class="rp__next" @click="$emit('close')">
          {{ $t('Arena_Routine_Finish') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
  import { formatUnit } from '~/utils/arenaCatalog'
  import { moveArtUrl, moveLoopUrl, doseText } from '~/utils/arenaRoutine'

  // Pause between the two sides of a per-side hold (same on Android and iOS).
  const SWITCH_SECONDS = 5

  // Guided routine player (Trello #189, design "Mobile 2"). Purely client-side:
  // stepping through moves records nothing. On the last move the primary button
  // hands off to the check-in (`finish`) when the athlete can check in today.
  export default {
    props: {
      routine: { type: Object, required: true },
      startIndex: { type: Number, default: 0 },
      canCheckIn: { type: Boolean, default: false }
    },
    data () {
      return {
        index: Math.min(Math.max(this.startIndex, 0), this.routine.moves.length - 1),
        // hold timer state (timed holds only)
        phase: 'hold',     // 'hold' | 'switch' | 'rest' | 'done'
        set: 1,
        side: 1,           // per-side holds: 1 then 2
        running: false,
        secondsLeft: 0,
        endsAt: 0,
        leftMs: 0,         // kept on pause, so resuming doesn't round up
        timer: null,
        timerAnnouncement: ''
      }
    },
    computed: {
      moves () { return this.routine.moves },
      move () { return this.moves[this.index] },
      isLast () { return this.index === this.moves.length - 1 },
      lang () { return this.routine.lang || 'en' },
      doseLabel () { return doseText(this.move, (k, v) => this.$t(k, v)) },
      isHold () { return !!(this.move.dose && this.move.dose.type === 'hold' && this.move.dose.value > 0) },
      holdSeconds () { return this.isHold ? this.move.dose.value : 0 },
      sets () { return (this.move.dose && this.move.dose.sets > 1) ? this.move.dose.sets : 1 },
      restSeconds () { return (this.move.dose && this.move.dose.rest_s >= 0) ? this.move.dose.rest_s : 0 },
      perSide () { return !!(this.move.dose && this.move.dose.per_side) },
      phaseLabel () {
        if (this.phase === 'rest') return this.$t('Arena_Timer_Rest')
        if (this.phase === 'switch') return this.$t('Arena_Timer_Switch')
        const parts = []
        if (this.sets > 1) parts.push(this.$t('Arena_Timer_Set', { n: Math.min(this.set, this.sets), total: this.sets }))
        if (this.perSide && this.phase === 'hold') parts.push(this.$t('Arena_Timer_Side', { n: this.side }))
        return parts.join(' · ')
      },
      // "6 minutes" for texts whose noun changes with the number (Arabic)
      minutesLeftText () {
        return formatUnit(this.minutesLeft, 'minute', this.$i18n && this.$i18n.locale)
      },
      minutesLeft () {
        const per = this.routine.minutes / this.moves.length
        return Math.max(1, Math.round(per * (this.moves.length - this.index)))
      }
    },
    watch: {
      // a new move, or a different hold (level/language change), starts fresh
      index () { this.resetTimer() },
      holdSeconds () { this.resetTimer() }
    },
    created () {
      this.secondsLeft = this.holdSeconds
      this.leftMs = this.holdSeconds * 1000
      // remember what had focus so closing returns the user there
      this.opener = (typeof document !== 'undefined') ? document.activeElement : null
    },
    mounted () {
      // Render on <body> so no ancestor stacking context (page wrappers) can put
      // the fixed navbar above the backdrop.
      if (typeof document !== 'undefined' && this.$el && this.$el.parentNode !== document.body) document.body.appendChild(this.$el)
      if (this.$refs.dialog) this.$refs.dialog.focus()
    },
    beforeDestroy () {
      this.stopTick()
      if (this.$el && this.$el.parentNode) this.$el.parentNode.removeChild(this.$el)
      if (this.opener && typeof this.opener.focus === 'function' && document.body.contains(this.opener)) this.opener.focus()
    },
    methods: {
      // Wall-clock based, so a throttled background tab still ends on time.
      startTimer () {
        if (this.phase === 'rest') { this.beginSet(); return }
        this.running = true
        this.endsAt = Date.now() + this.leftMs
        this.stopTick()
        this.timer = setInterval(this.tick, 250)
      },
      pauseTimer () {
        this.running = false
        this.stopTick()
        this.leftMs = Math.max(0, this.endsAt - Date.now())
      },
      resetTimer () {
        this.stopTick()
        this.running = false
        this.phase = 'hold'
        this.set = 1
        this.side = 1
        this.secondsLeft = this.holdSeconds
        this.leftMs = this.holdSeconds * 1000
        this.timerAnnouncement = ''
      },
      beginSet () {
        this.stopTick()
        this.phase = 'hold'
        this.side = 1
        this.secondsLeft = this.holdSeconds
        this.leftMs = this.holdSeconds * 1000
        // same text as the visible phase label, e.g. "Set 2 of 3 · Side 1"
        if (this.sets > 1) this.timerAnnouncement = this.phaseLabel
        this.startTimer()
      },
      stopTick () {
        if (this.timer) clearInterval(this.timer)
        this.timer = null
      },
      tick () {
        this.leftMs = Math.max(0, this.endsAt - Date.now())
        const left = Math.ceil(this.leftMs / 1000)
        this.secondsLeft = left
        if (left > 0) return
        this.stopTick()
        try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(200) } catch (e) { /* no vibration */ }
        if (this.phase === 'rest') { this.beginSet(); return }
        if (this.phase === 'switch') {
          // switch over: side 2 starts by itself
          this.phase = 'hold'
          this.secondsLeft = this.holdSeconds
          this.leftMs = this.holdSeconds * 1000
          this.timerAnnouncement = this.$t('Arena_Timer_Side', { n: 2 })
          this.startTimer()
          return
        }
        if (this.perSide && this.side === 1) {
          this.side = 2
          this.phase = 'switch'
          this.timerAnnouncement = this.$t('Arena_Timer_Switch')
          this.secondsLeft = SWITCH_SECONDS
          this.endsAt = Date.now() + SWITCH_SECONDS * 1000
          this.timer = setInterval(this.tick, 250)
          return
        }
        if (this.set < this.sets) {
          this.set++
          if (this.restSeconds > 0) {
            this.timerAnnouncement = this.$t('Arena_Timer_Rest') + ' ' + this.restSeconds + 's'
            this.phase = 'rest'
            this.secondsLeft = this.restSeconds
            this.endsAt = Date.now() + this.restSeconds * 1000
            this.timer = setInterval(this.tick, 250)
          } else {
            this.beginSet() // no rest: straight into the next set (announced)
          }
          return
        }
        this.running = false
        this.phase = 'done'
        this.timerAnnouncement = this.$t('Arena_Timer_Done')
      },
      artUrl: moveArtUrl,
      loopUrl: moveLoopUrl,
      // aria-modal: keep Tab / Shift+Tab inside the dialog
      trapTab (e) {
        const els = Array.from(this.$refs.dialog.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'))
        if (!els.length) return
        const first = els[0]
        const last = els[els.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === this.$refs.dialog)) {
          e.preventDefault(); last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus()
        }
      }
    }
  }
</script>

<style scoped>
  .rp-backdrop {
    position: fixed;
    inset: 0;
    z-index: 2000;
    background: rgba(20, 16, 22, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .rp {
    background: #fff;
    border-radius: 18px;
    width: 100%;
    max-width: 440px;
    max-height: 100%;
    overflow-y: auto;
    padding: 18px 22px 20px;
    outline: none;
  }
  .rp__top { display: flex; align-items: center; justify-content: space-between; gap: 8px; position: sticky; top: -18px; background: #fff; padding-top: 4px; z-index: 1; }
  .rp__close { border: 0; background: none; font-size: 1.2rem; color: #4a4f5a; padding: 4px 6px; }
  .rp__count { font-weight: 700; }
  .rp__left { color: #6b7280; font-size: 0.9rem; }
  .rp__bar { display: flex; gap: 6px; margin: 12px 0 14px; }
  .rp__seg { flex: 1; height: 6px; border-radius: 3px; background: #eceef2; }
  .rp__seg.is-done { background: #e31337; }
  .rp__seg.is-on { background: linear-gradient(90deg, #e31337 40%, #f9c9d1 40%); }
  .rp__art { background: #fdecef; border-radius: 16px; display: flex; justify-content: center; padding: 18px; }
  .rp__art img { width: 200px; height: 200px; }
  .rp__focus { color: #e31337; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; font-size: 0.8rem; margin: 16px 0 2px; }
  .rp__name { font-size: 1.5rem; font-weight: 800; margin: 0 0 2px; }
  .rp__reps { font-weight: 700; margin: 0 0 10px; }
  .rp__cues { padding-left: 20px; color: #333; margin-bottom: 12px; }
  .rp__cues li { margin-bottom: 4px; }
  .rp__timer { background: #f6f7f9; border-radius: 14px; padding: 12px; text-align: center; margin: 0 0 12px; }
  .rp__timer-phase { min-height: 1.2em; margin: 0; font-weight: 700; color: #4a4f5a; font-size: 0.9rem; }
  .rp__timer-left { font-size: 2.6rem; font-weight: 800; margin: 0; font-variant-numeric: tabular-nums; color: #e31337; }
  .rp__timer-left.is-rest { color: #4a4f5a; }
  .rp__timer-left small { font-size: 1rem; margin-left: 2px; }
  .rp__timer-actions { display: flex; justify-content: center; align-items: center; gap: 10px; }
  .rp__timer-btn { border: 2px solid #e31337; background: #e31337; color: #fff; border-radius: 12px; padding: 8px 18px; font-weight: 700; }
  .rp__timer-reset { border: 0; background: none; color: #4a4f5a; text-decoration: underline; padding: 8px 4px; }
  .rp__timer-done { margin: 0; font-weight: 700; color: #1d7a3a; }
  .rp__timer-btn:focus-visible, .rp__timer-reset:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .rp__safety { background: #fff4d6; border-radius: 12px; padding: 10px 12px; margin: 0 0 16px; font-size: 0.92rem; }
  .rp__safety i { color: #c25e00; margin-right: 4px; }
  .rp__actions { display: flex; gap: 10px; position: sticky; bottom: -20px; background: #fff; padding: 10px 0 4px; }
  [dir="rtl"] .rp__dir { transform: scaleX(-1); }
  .rp__back, .rp__next { border-radius: 12px; padding: 12px 14px; font-weight: 700; }
  .rp__back { flex: 0 0 38%; background: #fff; color: #e31337; border: 2px solid #e31337; }
  .rp__back:disabled { opacity: 0.4; }
  .rp__next { flex: 1; background: #e31337; color: #fff; border: 2px solid #e31337; }
  .rp__next:hover { background: #c00f2d; }
  .rp__close:focus-visible, .rp__back:focus-visible, .rp__next:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  /* Dark mode (`.dark-mode` on <html>) */
  .dark-mode .rp,
  .dark-mode .rp__top,
  .dark-mode .rp__actions { background: #2a2a2a; color: #f3f4f6; }
  .dark-mode .rp__close,
  .dark-mode .rp__timer-phase,
  .dark-mode .rp__timer-left.is-rest,
  .dark-mode .rp__timer-reset { color: #d1d5db; }
  .dark-mode .rp__left { color: #9ca3af; }
  .dark-mode .rp__seg { background: #4b4b4b; }
  .dark-mode .rp__seg.is-done { background: #e31337; }
  .dark-mode .rp__seg.is-on { background: linear-gradient(90deg, #e31337 40%, #6b2a35 40%); }
  .dark-mode .rp__focus,
  .dark-mode .rp__timer-left { color: #ff5a6e; }
  .dark-mode .rp__cues { color: #d1d5db; }
  .dark-mode .rp__timer { background: #333; }
  .dark-mode .rp__timer-done { color: #4ade80; }
  .dark-mode .rp__safety { background: #33290f; color: #e7dcc0; }
  .dark-mode .rp__back { background: transparent; color: #ff5a6e; border-color: #ff5a6e; }
</style>
