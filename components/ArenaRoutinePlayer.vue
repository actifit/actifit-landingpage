<template>
  <div class="rp-backdrop" role="dialog" aria-modal="true" :aria-label="$t('Arena_Routine_Player')" @click.self="$emit('close')" @keydown.esc="$emit('close')">
    <div class="rp" ref="dialog" tabindex="-1" @keydown.tab="trapTab">
      <div class="rp__top">
        <button type="button" class="rp__close" :aria-label="$t('Arena_Routine_Close')" @click="$emit('close')">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
        <span class="rp__count">{{ $t('Arena_Routine_Move_Of', { n: index + 1, total: moves.length }) }}</span>
        <span class="rp__left">{{ $t('Arena_Routine_Min_Left', { n: minutesLeft }) }}</span>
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

      <!-- routine content is English for now: keep it LTR inside RTL pages -->
      <div class="rp__content" dir="ltr" lang="en">
        <p class="rp__focus">{{ move.focus }}</p>
        <h2 class="rp__name">{{ move.name }}</h2>
        <p class="rp__reps">{{ move.reps }}</p>
        <ul class="rp__cues">
          <li v-for="c in move.cues" :key="c">{{ c }}</li>
        </ul>
        <p class="rp__safety"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> {{ routine.safety }}</p>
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
  import { moveArtUrl, moveLoopUrl } from '~/utils/arenaRoutine'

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
      return { index: Math.min(Math.max(this.startIndex, 0), this.routine.moves.length - 1) }
    },
    computed: {
      moves () { return this.routine.moves },
      move () { return this.moves[this.index] },
      isLast () { return this.index === this.moves.length - 1 },
      minutesLeft () {
        const per = this.routine.minutes / this.moves.length
        return Math.max(1, Math.round(per * (this.moves.length - this.index)))
      }
    },
    created () {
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
      if (this.$el && this.$el.parentNode) this.$el.parentNode.removeChild(this.$el)
      if (this.opener && typeof this.opener.focus === 'function' && document.body.contains(this.opener)) this.opener.focus()
    },
    methods: {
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
</style>
