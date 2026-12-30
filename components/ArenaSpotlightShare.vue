<template>
  <section class="arena-spot" :class="{ 'is-highlight': highlight }" aria-labelledby="arena-spot-title">
    <h2 id="arena-spot-title" class="arena-spot__title"><i class="fas fa-star" aria-hidden="true"></i> {{ $t('Arena_Spotlight_Title') }}</h2>
    <template v-if="replyUrl && !again">
      <p class="arena-spot__ok" role="status">
        <i class="fas fa-check-circle" aria-hidden="true"></i> {{ $t('Arena_Spotlight_Done') }}
        <a :href="replyUrl" target="_blank" rel="noopener noreferrer">{{ $t('Arena_Share_View') }}</a>
      </p>
      <button type="button" class="arena-spot__again" @click="postAnother">{{ $t('Arena_Spotlight_Again') }}</button>
    </template>
    <template v-else>
      <p class="arena-spot__body">{{ $t('Arena_Spotlight_Body') }}</p>
      <form class="arena-spot__form" @submit.prevent="post">
        <label class="arena-spot__label" for="arena-spot-container">{{ $t('Arena_Share_Where') }}</label>
        <select id="arena-spot-container" v-model="container" class="arena-spot__select" :disabled="posting">
          <option v-for="c in containers" :key="c.account" :value="c.account">{{ c.label }}</option>
        </select>
        <label class="arena-spot__label" for="arena-spot-text">{{ $t('Arena_Share_Message') }}</label>
        <textarea id="arena-spot-text" v-model="text" class="arena-spot__text" rows="4" maxlength="2000" :placeholder="$t('Arena_Spotlight_Placeholder')" :disabled="posting"></textarea>
        <p v-if="hint" class="arena-spot__hint">{{ $t(hintKey) }}</p>
        <p v-if="error" class="arena-spot__error" role="alert">{{ error }}</p>
        <div class="arena-spot__actions">
          <button type="submit" class="arena-spot__post" :disabled="posting || !passes">
            <i v-if="posting" class="fas fa-circle-notch fa-spin" aria-hidden="true"></i>
            {{ posting ? $t('Arena_Share_Posting') : $t('Arena_Share_Post') }}
          </button>
        </div>
      </form>
    </template>
  </section>
</template>

<script>
  import hive from '@hiveio/hive-js'
  import {
    SHARE_CONTAINERS, DEFAULT_SHARE_CONTAINER, sharePermlink, buildShareComment, shareReplyUrl, pickContainerPost
  } from '~/utils/arenaShare'
  import { spotlightHint, spotlightBody, buildSpotlightMeta, spotlightStorageKey } from '~/utils/arenaSpotlight'

  // The container's thread changes over time; a parent fetched longer ago is looked up again.
  const PARENT_MAX_AGE_MS = 60 * 60 * 1000
  const HINT_KEYS = { more: 'Arena_Spotlight_Hint_More', generic: 'Arena_Spotlight_Hint_Generic', real: 'Arena_Spotlight_Hint_Real' }

  // The Spotlight composer for a drawn winner (the page decides eligibility from
  // GET /arena/spotlight/:id). Same signing path and containers as the check-in
  // share; the text starts empty on purpose: the bot only votes a reply with the
  // winner's own words in it, and Post stays off until the text passes the same
  // quality check the bot applies (utils/arenaSpotlight qualityCheck, a port).
  export default {
    name: 'ArenaSpotlightShare',
    props: {
      ch: { type: Object, required: true },
      username: { type: String, required: true },
      highlight: { type: Boolean, default: false }
    },
    data () {
      return {
        containers: SHARE_CONTAINERS,
        container: DEFAULT_SHARE_CONTAINER,
        text: '',
        posting: false,
        error: '',
        replyUrl: '',
        again: false,         // "Post another reply" after a successful post
        // A retry re-sends the same permlink under the same parent (an edit, never a
        // duplicate). Reset when the container changes.
        permlink: '',
        parent: null,
        parentAt: 0
      }
    },
    computed: {
      // $processTrxFunc signs as this.user (Keychain / HiveAuth branches)
      user () {
        return this.$store.getters['steemconnect/user']
      },
      storageKey () {
        return spotlightStorageKey(this.ch.id, this.username)
      },
      // 'more' | 'generic' | 'real' while the bot would refuse the text; null once it passes
      quality () {
        return spotlightHint(this.text)
      },
      passes () {
        return this.quality === null
      },
      // nothing typed yet: the box text already says what to write
      hint () {
        return this.text.trim() ? this.quality : null
      },
      hintKey () {
        return HINT_KEYS[this.hint] || HINT_KEYS.more
      }
    },
    watch: {
      container () {
        this.permlink = ''
        this.parent = null
      },
      storageKey () {
        this.error = ''
        this.readPosted()
      }
    },
    mounted () {
      this.readPosted()
    },
    methods: {
      readPosted () {
        let saved = null
        try { saved = localStorage.getItem(this.storageKey) } catch (e) { saved = null }
        this.replyUrl = saved && /^https:\/\//.test(saved) ? saved : ''
        this.again = false
      },
      // The bot may still refuse a reply (e.g. it stopped being votable): let the
      // winner write another one.
      postAnother () {
        this.text = ''
        this.error = ''
        this.permlink = ''
        this.parent = null
        this.again = true
      },
      async latestContainerPost (account) {
        const posts = await hive.api.callAsync('bridge.get_account_posts', { sort: 'posts', account, limit: 5 })
        return pickContainerPost(posts, account)
      },
      async post () {
        if (this.posting || !this.passes) return
        this.error = ''
        if (this.$keychainMissing && this.$keychainMissing()) { this.error = this.$t('Arena_Spotlight_Failed'); return }
        this.posting = true
        const container = this.container
        // A stale parent is looked up again, and a new parent needs a new permlink
        // (Hive never moves a comment to another parent).
        if (this.parent && Date.now() - this.parentAt > PARENT_MAX_AGE_MS) { this.parent = null; this.permlink = '' }
        const permlink = this.permlink || sharePermlink(container, Date.now())
        this.permlink = permlink
        try {
          if (!this.parent) {
            const parent = await this.latestContainerPost(container)
            if (!parent) { this.error = this.$t('Arena_Share_No_Thread'); return }
            this.parent = parent
            this.parentAt = Date.now()
          }
          const version = this.$config && this.$config.appVersion
          const params = buildShareComment({
            author: this.username,
            parent: this.parent,
            body: spotlightBody(this.text),
            meta: buildSpotlightMeta(this.ch, version),
            permlink
          })
          const res = await this.$processTrxFunc('comment', params, false)
          if (res && res.success) {
            this.replyUrl = shareReplyUrl(container, this.username, permlink)
            this.again = false
            try { localStorage.setItem(this.storageKey, this.replyUrl) } catch (e) { /* remembered for this view only */ }
            this.$emit('posted', this.replyUrl)
            return
          }
          if (res && res.cancelled) return
          this.error = (res && typeof res.error === 'string' && res.error) || this.$t('Arena_Spotlight_Failed')
        } catch (e) {
          this.error = this.$t('Arena_Spotlight_Failed')
        } finally {
          this.posting = false
        }
      }
    }
  }
</script>

<style scoped>
  .arena-spot { margin-top: 16px; padding: 14px 16px; border-radius: 12px; background: #fff8e6; border: 2px solid #f5c04a; }
  .arena-spot.is-highlight { box-shadow: 0 0 0 4px rgba(227, 19, 55, 0.25); }
  .arena-spot__title { font-size: 1.05rem; font-weight: 800; color: #7a4b00; margin: 0 0 6px; }
  .arena-spot__title i { color: #e0a100; }
  .arena-spot__body { color: #4b3a14; font-size: 0.92rem; margin: 0 0 10px; }
  .arena-spot__label { display: block; font-size: 0.8rem; font-weight: 700; color: #4b5563; margin: 0 0 4px; }
  .arena-spot__select, .arena-spot__text { display: block; width: 100%; border: 1px solid #d1d5db; border-radius: 8px; padding: 6px 8px; font-size: 0.9rem; margin-bottom: 10px; background: #fff; }
  .arena-spot__text { resize: vertical; }
  .arena-spot__hint { font-size: 0.8rem; color: #6b7280; margin: -4px 0 10px; }
  .arena-spot__error { background: #fdecef; color: #b0102b; border-radius: 8px; padding: 8px 10px; font-size: 0.85rem; margin: 0 0 10px; }
  .arena-spot__actions { display: flex; justify-content: flex-end; }
  .arena-spot__post { background: #e31337; border: 0; color: #fff; font-weight: 700; padding: 7px 16px; border-radius: 8px; }
  .arena-spot__post:disabled { opacity: 0.6; }
  .arena-spot__post:focus-visible, .arena-spot__ok a:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-spot__ok { background: #e9f7ef; color: #1a8f4c; border-radius: 10px; padding: 10px 12px; font-size: 0.9rem; margin: 0; }
  .arena-spot__again { margin-top: 8px; background: transparent; border: 1px solid #d1d5db; color: #6b7280; font-weight: 600; padding: 6px 12px; border-radius: 8px; }
  .arena-spot__again:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-spot__ok a { color: #1a8f4c; font-weight: 700; text-decoration: underline; margin-left: 4px; }
  /* Dark mode (`.dark-mode` on <html>) */
  .dark-mode .arena-spot { background: #33290f; border-color: #8a6a1c; }
  .dark-mode .arena-spot__title { color: #fcd34d; }
  .dark-mode .arena-spot__body { color: #e7dcc0; }
  .dark-mode .arena-spot__label { color: #d1d5db; }
  .dark-mode .arena-spot__select,
  .dark-mode .arena-spot__text { background: #212121; border-color: #4b4b4b; color: #f3f4f6; color-scheme: dark; }
  .dark-mode .arena-spot__text::placeholder { color: #9ca3af; }
  .dark-mode .arena-spot__hint { color: #9ca3af; }
  .dark-mode .arena-spot__error { background: #3a2228; color: #ffb3bf; }
  .dark-mode .arena-spot__ok { background: #16301f; color: #4ade80; }
  .dark-mode .arena-spot__ok a { color: #4ade80; }
  .dark-mode .arena-spot__again { border-color: #4b4b4b; color: #d1d5db; }
</style>
