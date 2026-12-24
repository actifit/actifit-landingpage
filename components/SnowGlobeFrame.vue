<template>
  <span v-if="active" class="snow-globe-frame" :class="'snow-globe-frame--' + size"
    v-bind="a11y">
    <span class="snow-globe-flake snow-globe-flake--a" aria-hidden="true">&#10052;</span>
    <span v-if="size !== 'small'" class="snow-globe-flake snow-globe-flake--b" aria-hidden="true">&#10052;</span>
    <span v-if="size === 'large'" class="snow-globe-badge" aria-hidden="true">&#10052;</span>
  </span>
</template>

<script>
// Frosty ring drawn over a round avatar for owners of the Snow Globe gadget.
// The parent avatar must be position: relative; the ring is absolutely placed, so it
// never moves the layout. It renders nothing until the API says the user owns one, and
// it only fetches in the browser (mounted), so the server render is unchanged.
// It sits under anything the parent stacks above z-index 1 (the profile edit button),
// and clicks on it reach the parent (it is a child), so a wrapping link still works.
import { fetchActiveCosmetics, hasActiveFrame, SNOW_GLOBE_ID } from '~/utils/cosmetics'

export default {
  name: 'SnowGlobeFrame',
  props: {
    username: { type: String, default: '' },
    size: {
      type: String,
      default: 'large',
      validator: v => ['large', 'medium', 'small'].indexOf(v) !== -1
    }
  },
  data () {
    return { active: false }
  },
  computed: {
    label () {
      return this.$t('snow_globe_frame_label')
    },
    // Only the profile frame (large) is named. The medium and small ones sit inside the
    // author link or heading, where a name would be read as part of it and a title
    // tooltip would cover the hover card, so there they are decoration only.
    a11y () {
      return this.size === 'large'
        ? { role: 'img', 'aria-label': this.label, title: this.label }
        : { 'aria-hidden': 'true' }
    }
  },
  watch: {
    username () { this.load() }
  },
  mounted () {
    this.load()
  },
  methods: {
    async load () {
      const name = this.username
      this.active = false
      const list = await fetchActiveCosmetics(name)
      // a newer username may have arrived while this one was loading
      if (name !== this.username) return
      this.active = hasActiveFrame(list, SNOW_GLOBE_ID)
    }
  }
}
</script>

<style scoped>
.snow-globe-frame {
  position: absolute;
  top: -6px; right: -6px; bottom: -6px; left: -6px;
  border-radius: 50%;
  border: 3px solid #e6f6ff;
  box-shadow:
    0 0 0 2px #8fd0f5,
    0 0 10px 3px rgba(159, 214, 255, 0.85),
    inset 0 0 8px 2px rgba(220, 242, 255, 0.7);
  background: radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 45%);
  z-index: 1;
}
.snow-globe-frame--small {
  top: -3px; right: -3px; bottom: -3px; left: -3px;
  border-width: 2px;
  box-shadow: 0 0 0 1px #8fd0f5, 0 0 5px 1px rgba(159, 214, 255, 0.85);
}
.snow-globe-flake {
  position: absolute;
  color: #ffffff;
  text-shadow: 0 0 4px #7cc4f0, 0 0 1px #3a8fc8;
  line-height: 1;
  font-size: 18px;
  animation: snow-globe-twinkle 3s ease-in-out infinite;
}
.snow-globe-flake--a { top: -4px; right: 14%; }
.snow-globe-flake--b { top: 22%; left: -6px; font-size: 13px; animation-delay: 1.5s; }
.snow-globe-badge {
  position: absolute;
  bottom: 2px;
  left: 2px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, #f3fbff, #a9dcf7);
  color: #2b7fb8;
  font-size: 16px;
  line-height: 28px;
  text-align: center;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}
.snow-globe-frame--medium {
  top: -4px; right: -4px; bottom: -4px; left: -4px;
  border-width: 2px;
  box-shadow: 0 0 0 1px #8fd0f5, 0 0 7px 2px rgba(159, 214, 255, 0.85);
}
.snow-globe-frame--medium .snow-globe-flake { font-size: 12px; }
.snow-globe-frame--medium .snow-globe-flake--a { top: -5px; right: 6%; }
.snow-globe-frame--medium .snow-globe-flake--b { font-size: 9px; left: -5px; }
.snow-globe-frame--small .snow-globe-flake { font-size: 9px; }
.snow-globe-frame--small .snow-globe-flake--a { top: -4px; right: -2px; }

@keyframes snow-globe-twinkle {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.55; transform: scale(0.85); }
}
@media (prefers-reduced-motion: reduce) {
  .snow-globe-flake { animation: none; }
}
</style>
