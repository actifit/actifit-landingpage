<template>
  <div class="arena-share">
    <p v-if="replyUrl" class="arena-share__ok" role="status">
      <i class="fas fa-check-circle" aria-hidden="true"></i> {{ $t('Arena_Share_Done') }}
      <a :href="replyUrl" target="_blank" rel="noopener noreferrer">{{ $t('Arena_Share_View') }}</a>
    </p>
    <template v-else-if="!shared">
      <button v-if="!open" type="button" class="arena-share__btn" @click="openComposer">
        <i class="fas fa-share-alt" aria-hidden="true"></i> {{ $t('Arena_Share_Checkin') }}
      </button>
      <form v-else class="arena-share__form" @submit.prevent="post">
        <label class="arena-share__label" for="arena-share-container">{{ $t('Arena_Share_Where') }}</label>
        <select id="arena-share-container" v-model="container" class="arena-share__select" :disabled="posting">
          <option v-for="c in containers" :key="c.account" :value="c.account">{{ c.label }}</option>
        </select>
        <label class="arena-share__label" for="arena-share-text">{{ $t('Arena_Share_Message') }}</label>
        <textarea id="arena-share-text" v-model="text" class="arena-share__text" rows="4" maxlength="2000" :disabled="posting"></textarea>
        <p v-if="error" class="arena-share__error" role="alert">{{ error }}</p>
        <div class="arena-share__actions">
          <button type="button" class="arena-share__cancel" :disabled="posting" @click="cancel">{{ $t('Arena_Share_Cancel') }}</button>
          <button type="submit" class="arena-share__post" :disabled="posting || !text.trim()">
            <i v-if="posting" class="fas fa-circle-notch fa-spin" aria-hidden="true"></i>
            {{ posting ? $t('Arena_Share_Posting') : $t('Arena_Share_Post') }}
          </button>
        </div>
      </form>
    </template>
  </div>
</template>

<script>
  import hive from '@hiveio/hive-js'
  import {
    SHARE_CONTAINERS, DEFAULT_SHARE_CONTAINER, shareProgress, shareRoutineLabel, buildShareText,
    buildShareMeta, sharePermlink, buildShareComment, shareReplyUrl, sharedStorageKey, pickContainerPost
  } from '~/utils/arenaShare'

  // Optional "Share your check-in" for a routine challenge (shown only after a
  // confirmed check-in). Posts a reply under the latest post of a short-content
  // container account, signed through the same $processTrxFunc path the page's
  // check-in uses. It never touches check-in state: failures stay in here.
  export default {
    name: 'ArenaCheckinShare',
    props: {
      ch: { type: Object, required: true },
      cells: { type: Array, default: () => [] },     // the athlete's routineCells
      routine: { type: Object, default: null },
      scheduled: { type: Boolean, default: false },
      username: { type: String, required: true },
      day: { type: String, required: true }          // today's UTC day (YYYY-MM-DD)
    },
    data () {
      return {
        containers: SHARE_CONTAINERS,
        container: DEFAULT_SHARE_CONTAINER,
        open: false,
        text: '',
        posting: false,
        error: '',
        replyUrl: '',
        shared: false,
        // One reply per composer: a retry re-sends the same permlink under the same
        // parent (an edit on chain, never a duplicate). Reset when the container changes.
        permlink: '',
        parent: null
      }
    },
    computed: {
      // $processTrxFunc signs as this.user (Keychain / HiveAuth branches)
      user () {
        return this.$store.getters['steemconnect/user']
      },
      progress () {
        return shareProgress(this.cells)
      },
      storageKey () {
        return sharedStorageKey(this.ch.id, this.username, this.day)
      },
      defaultText () {
        const t = (k, p) => this.$t(k, p)
        return buildShareText({
          n: this.progress.n,
          total: this.progress.total,
          title: this.ch.title || this.ch.id,
          routineLabel: shareRoutineLabel(this.routine, t),
          scheduled: this.scheduled
        }, t)
      }
    },
    watch: {
      container () {
        this.permlink = sharePermlink(this.container, Date.now())
        this.parent = null
      },
      // a new UTC day (or another round) starts with a fresh share button
      storageKey () {
        this.open = false
        this.error = ''
        this.replyUrl = ''
        this.readShared()
      }
    },
    mounted () {
      this.readShared()
    },
    methods: {
      // The stored value is the reply URL, so a reload still offers "View your post".
      readShared () {
        let saved = null
        try { saved = localStorage.getItem(this.storageKey) } catch (e) { saved = null }
        this.shared = !!saved
        this.replyUrl = saved && /^https:\/\//.test(saved) ? saved : ''
      },
      openComposer () {
        this.text = this.defaultText
        this.error = ''
        this.permlink = sharePermlink(this.container, Date.now())
        this.parent = null
        this.open = true
      },
      cancel () {
        this.open = false
        this.error = ''
      },
      // The container's current thread among its newest root posts.
      async latestContainerPost (account) {
        const posts = await hive.api.callAsync('bridge.get_account_posts', { sort: 'posts', account, limit: 5 })
        return pickContainerPost(posts, account)
      },
      async post () {
        if (this.posting || !this.text.trim()) return
        this.error = ''
        // Keychain session with no Keychain: the shared notice explains it
        if (this.$keychainMissing && this.$keychainMissing()) { this.error = this.$t('Arena_Share_Failed'); return }
        this.posting = true
        const container = this.container
        const permlink = this.permlink || sharePermlink(container, Date.now())
        this.permlink = permlink
        try {
          if (!this.parent) {
            const parent = await this.latestContainerPost(container)
            if (!parent) { this.error = this.$t('Arena_Share_No_Thread'); return }
            this.parent = parent
          }
          const version = this.$config && this.$config.appVersion
          const params = buildShareComment({
            author: this.username,
            parent: this.parent,
            body: this.text.trim(),
            meta: buildShareMeta(this.ch, this.progress.n, this.day, version),
            permlink
          })
          const res = await this.$processTrxFunc('comment', params, false)
          if (res && res.success) {
            this.replyUrl = shareReplyUrl(container, this.username, permlink)
            this.open = false
            this.shared = true
            try { localStorage.setItem(this.storageKey, this.replyUrl) } catch (e) { /* remembered for this view only */ }
            return
          }
          if (res && res.cancelled) return
          this.error = (res && typeof res.error === 'string' && res.error) || this.$t('Arena_Share_Failed')
        } catch (e) {
          this.error = this.$t('Arena_Share_Failed')
        } finally {
          this.posting = false
        }
      }
    }
  }
</script>

<style scoped>
  .arena-share { margin-top: 10px; }
  .arena-share__btn { display: block; width: 100%; padding: 10px; border-radius: 10px; background: #fff; border: 2px solid #e31337; color: #e31337; font-weight: 700; }
  .arena-share__btn:hover { background: #fdecef; }
  .arena-share__form { background: #faf7f8; border: 1px solid #f0e6e9; border-radius: 10px; padding: 12px; }
  .arena-share__label { display: block; font-size: 0.8rem; font-weight: 700; color: #4b5563; margin: 0 0 4px; }
  .arena-share__select, .arena-share__text { display: block; width: 100%; border: 1px solid #d1d5db; border-radius: 8px; padding: 6px 8px; font-size: 0.9rem; margin-bottom: 10px; }
  .arena-share__text { resize: vertical; }
  .arena-share__error { background: #fdecef; color: #b0102b; border-radius: 8px; padding: 8px 10px; font-size: 0.85rem; margin: 0 0 10px; }
  .arena-share__actions { display: flex; gap: 8px; justify-content: flex-end; }
  .arena-share__cancel { background: transparent; border: 1px solid #d1d5db; color: #6b7280; font-weight: 600; padding: 7px 14px; border-radius: 8px; }
  .arena-share__post { background: #e31337; border: 0; color: #fff; font-weight: 700; padding: 7px 14px; border-radius: 8px; }
  .arena-share__post:disabled, .arena-share__cancel:disabled { opacity: 0.6; }
  .arena-share__btn:focus-visible, .arena-share__post:focus-visible, .arena-share__cancel:focus-visible, .arena-share__ok a:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-share__ok { background: #e9f7ef; color: #1a8f4c; border-radius: 10px; padding: 10px 12px; font-size: 0.9rem; margin: 0; }
  .arena-share__ok a { color: #1a8f4c; font-weight: 700; text-decoration: underline; margin-left: 4px; }
  /* Dark mode (`.dark-mode` on <html>) */
  .dark-mode .arena-share__btn { background: transparent; border-color: #ff5a6e; color: #ff5a6e; }
  .dark-mode .arena-share__btn:hover { background: #3a2228; }
  .dark-mode .arena-share__form { background: #333; border-color: #3a3a3a; }
  .dark-mode .arena-share__label { color: #d1d5db; }
  .dark-mode .arena-share__select,
  .dark-mode .arena-share__text { background: #212121; border-color: #4b4b4b; color: #f3f4f6; color-scheme: dark; }
  .dark-mode .arena-share__text::placeholder { color: #9ca3af; }
  .dark-mode .arena-share__error { background: #3a2228; color: #ffb3bf; }
  .dark-mode .arena-share__cancel { border-color: #4b4b4b; color: #d1d5db; }
  .dark-mode .arena-share__ok { background: #16301f; color: #4ade80; }
  .dark-mode .arena-share__ok a { color: #4ade80; }
</style>
