<template>
  <canvas ref="canvas" class="snowfall" aria-hidden="true"></canvas>
</template>

<script>
/* Light snow over a page while a winter event is on sale (same look as the Android market):
   six-armed crystal flakes on a canvas that takes no clicks. Nothing is drawn for users who
   ask for reduced motion, and it pauses while the tab is hidden. */
const LIGHT_FLAKE = 'rgba(127, 168, 209, 0.7)'
const DARK_FLAKE = 'rgba(255, 255, 255, 0.75)'

export default {
  name: 'SnowFall',
  mounted() {
    // animation state stays off Vue's reactivity: it changes every frame
    this.flakes = []
    this.frame = 0
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    this.ctx = this.$refs.canvas.getContext('2d')
    if (!this.ctx) return
    this.resize()
    window.addEventListener('resize', this.resize)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.frame = requestAnimationFrame(this.tick)
  },
  beforeDestroy() {
    cancelAnimationFrame(this.frame)
    window.removeEventListener('resize', this.resize)
    document.removeEventListener('visibilitychange', this.onVisibility)
  },
  methods: {
    resize() {
      const dpr = window.devicePixelRatio || 1
      this.width = window.innerWidth
      this.height = window.innerHeight
      const canvas = this.$refs.canvas
      canvas.width = this.width * dpr
      canvas.height = this.height * dpr
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.min(45, Math.round(this.width / 32))
      while (this.flakes.length < count) this.flakes.push(this.newFlake(Math.random() * this.height))
      this.flakes.length = count
    },
    newFlake(y) {
      const r = 3 + Math.random() * 4
      return {
        x: Math.random() * this.width,
        y,
        r,
        speed: 0.25 + r * 0.09,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.01,
        angle: Math.random() * Math.PI
      }
    },
    onVisibility() {
      cancelAnimationFrame(this.frame)
      if (!document.hidden) this.frame = requestAnimationFrame(this.tick)
    },
    drawFlake(f) {
      const c = this.ctx
      c.save()
      c.translate(f.x, f.y)
      c.rotate(f.angle)
      c.beginPath()
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3)
        c.moveTo(0, 0)
        c.lineTo(0, -f.r)
        // a small V-shaped branch on each arm
        c.moveTo(0, -f.r * 0.55)
        c.lineTo(-f.r * 0.3, -f.r * 0.8)
        c.moveTo(0, -f.r * 0.55)
        c.lineTo(f.r * 0.3, -f.r * 0.8)
      }
      c.stroke()
      c.restore()
    },
    tick() {
      const c = this.ctx
      c.clearRect(0, 0, this.width, this.height)
      c.strokeStyle = document.documentElement.classList.contains('dark-mode') ? DARK_FLAKE : LIGHT_FLAKE
      c.lineWidth = 1.2
      c.lineCap = 'round'
      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i]
        f.y += f.speed
        f.phase += 0.01
        f.x += Math.sin(f.phase) * 0.35
        f.angle += f.spin
        if (f.y - f.r > this.height) this.flakes[i] = this.newFlake(-f.r)
        else this.drawFlake(f)
      }
      this.frame = requestAnimationFrame(this.tick)
    }
  }
}
</script>

<style scoped>
.snowfall {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  pointer-events: none;
  z-index: 5;
}
</style>
