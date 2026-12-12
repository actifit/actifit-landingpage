<template>
  <div class="arena-invite">
    <h2 class="arena-invite__h"><i class="fas fa-user-plus" aria-hidden="true"></i> {{ $t('Arena_Invite_Title') }}</h2>
    <p class="arena-invite__p">{{ $t('Arena_Invite_Copy') }}</p>
    <div class="arena-invite__row">
      <label class="sr-only" for="arena-invite-link">{{ $t('Arena_Invite_Link') }}</label>
      <input id="arena-invite-link" ref="link" class="arena-invite__link" type="text" readonly :value="copyLink" @focus="$event.target.select()" />
      <button type="button" class="arena-invite__copy" @click="copy">
        <i :class="copied ? 'fas fa-check' : 'far fa-copy'" aria-hidden="true"></i> {{ copied ? $t('Arena_Invite_Copied') : $t('Arena_Invite_Copy_Btn') }}
      </button>
    </div>
    <p class="sr-only" role="status">{{ copied ? $t('Arena_Invite_Copied') : '' }}</p>
    <div class="arena-invite__channels">
      <button v-if="canNativeShare" type="button" class="arena-invite__ch" @click="nativeShare">
        <i class="fas fa-share-alt" aria-hidden="true"></i> {{ $t('Arena_Invite_Share') }}
      </button>
      <a v-for="c in channels" :key="c.key" class="arena-invite__ch" :href="c.href" target="_blank" rel="noopener noreferrer" :aria-label="$t('Arena_Invite_Via', { app: c.label })">
        <i :class="c.icon" aria-hidden="true"></i> {{ c.label }}
      </a>
    </div>
  </div>
</template>

<script>
  import { INVITE_CHANNELS, buildInviteUrl } from '~/utils/arenaInvite'

  // "Join me in this challenge": the sharer's referral link to this challenge, to
  // copy or send. Shown only to a logged-in athlete while the challenge is open.
  export default {
    name: 'ArenaInvite',
    props: {
      challengeId: { type: String, required: true },
      title: { type: String, default: '' },
      username: { type: String, required: true }
    },
    data () {
      return { copied: false, canNativeShare: false }
    },
    computed: {
      text () {
        return this.$t('Arena_Invite_Text', { title: this.title || this.challengeId })
      },
      copyLink () {
        return buildInviteUrl(this.challengeId, this.username, 'copy')
      },
      channels () {
        return INVITE_CHANNELS.map(c => ({
          key: c.key,
          label: c.label,
          icon: c.icon,
          href: c.url(buildInviteUrl(this.challengeId, this.username, c.key), this.text)
        }))
      }
    },
    mounted () {
      this.canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
    },
    beforeDestroy () {
      clearTimeout(this.copiedTimer)
    },
    methods: {
      async copy () {
        let ok = false
        try {
          await navigator.clipboard.writeText(this.copyLink)
          ok = true
        } catch (e) {
          // no clipboard access (http, old browser): select the text so the user can copy it
          const el = this.$refs.link
          if (el) { el.focus(); el.select() }
          try { ok = document.execCommand('copy') } catch (err) { ok = false }
        }
        if (!ok) return
        this.copied = true
        clearTimeout(this.copiedTimer)
        this.copiedTimer = setTimeout(() => { this.copied = false }, 2500)
      },
      async nativeShare () {
        try {
          await navigator.share({ title: this.title || this.challengeId, text: this.text, url: buildInviteUrl(this.challengeId, this.username, 'native') })
        } catch (e) { /* the user closed the share sheet */ }
      }
    }
  }
</script>

<style scoped>
  .arena-invite { background: #fff; border: 1px solid #f0e6e9; border-radius: 12px; padding: 16px; margin-top: 16px; }
  .arena-invite__h { font-size: 1rem; font-weight: 800; color: #1f2937; margin: 0 0 6px; }
  .arena-invite__h i { color: #e31337; margin-right: 4px; }
  .arena-invite__p { font-size: 0.85rem; color: #4b5563; margin: 0 0 10px; }
  .arena-invite__row { display: flex; gap: 6px; margin-bottom: 10px; }
  .arena-invite__link { flex: 1 1 auto; min-width: 0; border: 1px solid #d1d5db; border-radius: 8px; padding: 6px 8px; font-size: 0.8rem; color: #374151; background: #faf7f8; }
  .arena-invite__copy { flex: 0 0 auto; background: #e31337; border: 0; color: #fff; font-weight: 700; padding: 6px 12px; border-radius: 8px; font-size: 0.85rem; }
  .arena-invite__channels { display: flex; flex-wrap: wrap; gap: 6px; }
  .arena-invite__ch { display: inline-flex; align-items: center; gap: 5px; background: #fff; border: 1px solid #d1d5db; color: #374151; font-weight: 600; font-size: 0.8rem; padding: 5px 10px; border-radius: 999px; text-decoration: none; }
  .arena-invite__ch:hover { border-color: #e31337; color: #e31337; text-decoration: none; }
  .arena-invite__copy:focus-visible, .arena-invite__ch:focus-visible, .arena-invite__link:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
</style>
