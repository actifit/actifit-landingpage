<template>
  <div class="badge-families">
    <div class="badge-title"><i class="fas fa-award" aria-hidden="true"></i> {{ $t('Badges_achievements_title') }}</div>
    <div v-if="onchainNote" class="badge-families__note bf-onchain-note">{{ onchainNote }}</div>
    <div v-if="loadFailed" class="badge-families__note">{{ $t('Badges_load_failed') }}</div>
    <div v-else-if="!rows.length && !limitedRows.length" class="badge-families__note"><i class="fas fa-spin fa-spinner" aria-hidden="true"></i></div>

    <div v-for="row in limitedRows" :key="'lim-' + row.id" class="bf-row bf-row--limited">
      <div class="bf-art">
        <img v-if="!artFailed[row.badge]" :src="row.art" :alt="row.name" class="bf-img" :class="{ 'badge-unclaimed': !row.claimed }" @error="markArtFailed(row.badge)">
        <span v-else class="bf-placeholder bf-tier--limited" :class="{ 'badge-unclaimed': !row.claimed }" aria-hidden="true"><i class="fas fa-bolt"></i></span>
      </div>
      <div class="bf-body">
        <div class="bf-name">{{ row.name }} <span class="bf-tag">{{ $t('Badges_limited') }}</span></div>
        <div class="bf-desc">{{ row.desc }}</div>
        <div class="bf-when">{{ $t('Badges_limited_dates', { until: fmtDate(row.until), claimUntil: fmtDate(row.claim_until) }) }}</div>
        <div v-if="!row.claimed" class="bf-progress">
          <div class="bf-bar"><div class="bf-bar__fill" :style="{ width: pctOf(row.value, row.target) + '%' }"></div></div>
          <div class="bf-count">{{ fmtNum(row.value) }} / {{ fmtNum(row.target) }} {{ row.unit }}</div>
        </div>
        <div v-if="row.claimed" class="badge-status-claimed"><i class="fas fa-check" aria-hidden="true"></i> {{ $t('Claimed') }}</div>
        <button v-else-if="isOwner && row.claimable" class="btn btn-danger btn-sm" :disabled="!!claiming" @click="claim(row.badge)">
          {{ $t('Claim_badge') }} <i v-if="claiming === row.badge" class="fas fa-spin fa-spinner" aria-hidden="true"></i>
        </button>
        <div v-else-if="!row.claimOpen" class="badge-status-missed">{{ $t('Badges_limited_closed') }}</div>
        <div v-if="errors[row.badge]" class="bf-error" role="alert">{{ errors[row.badge] }}</div>
      </div>
    </div>

    <div v-for="row in rows" :key="row.id" class="bf-row">
      <div class="bf-body w-100">
        <div class="bf-name">{{ row.name }}</div>
        <div class="bf-desc">{{ row.desc }}</div>
        <div class="bf-tiers">
          <div v-for="t in row.tiers" :key="t.badge" class="bf-tier" :title="$t('Badges_level', { level: t.level }) + ' · ' + fmtNum(t.target) + ' ' + row.unit">
            <img v-if="!artFailed[t.badge]" :src="t.art" :alt="row.name + ' ' + t.level" class="bf-img-small" :class="{ 'badge-unclaimed': t.level > row.claimedLevel }" @error="markArtFailed(t.badge)">
            <span v-else class="bf-placeholder bf-placeholder--small" :class="['bf-tier--' + t.tier, { 'badge-unclaimed': t.level > row.claimedLevel }]" aria-hidden="true">{{ t.level }}</span>
          </div>
        </div>
        <template v-if="row.next">
          <div class="bf-progress">
            <div class="bf-bar"><div class="bf-bar__fill" :style="{ width: pctOf(row.value, row.next.target) + '%' }"></div></div>
            <div class="bf-count">{{ $t('Badges_level', { level: row.next.level }) }}: {{ fmtNum(row.value) }} / {{ fmtNum(row.next.target) }} {{ row.unit }}</div>
          </div>
          <button v-if="isOwner && row.next.claimable" class="btn btn-danger btn-sm" :disabled="!!claiming" @click="claim(row.next.badge)">
            {{ $t('Claim_badge') }} <i v-if="claiming === row.next.badge" class="fas fa-spin fa-spinner" aria-hidden="true"></i>
          </button>
          <div v-if="errors[row.next.badge]" class="bf-error" role="alert">{{ errors[row.next.badge] }}</div>
        </template>
        <div v-else class="badge-status-claimed"><i class="fas fa-check" aria-hidden="true"></i> {{ $t('Badges_all_levels') }}</div>
      </div>
    </div>

    <!-- the profile's older badges (rewarded activity, ISO, Doubled UP, charity, Arena), same rows -->
    <slot></slot>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { familyClaimableCount } from '~/utils/badgeClaims'

// Badges wave 1: the rules live on the bot (badges.js); this only shows
// GET /badgeCatalog + GET /badgeProgress/:user and claims via GET /claimBadge.
export default {
  name: 'BadgeFamilies',
  props: {
    username: { type: String, required: true },
    isOwner: { type: Boolean, default: false }
  },
  data () {
    return {
      catalog: null,
      progress: null,
      loadFailed: false,
      claiming: '',
      errors: {},
      artFailed: {},
      onchainNote: ''
    }
  },
  computed: {
    // $processTrxFunc signs as this.user.account.name (Keychain, HiveAuth, typed key)
    ...mapGetters('steemconnect', ['user']),
    rows () {
      if (!this.catalog || !this.progress) return []
      const byId = {}
      for (const p of this.progress.families || []) byId[p.id] = p
      return (this.catalog.families || []).filter(f => byId[f.id]).map(f => ({
        ...f,
        value: Number(byId[f.id].value) || 0,
        claimedLevel: Number(byId[f.id].claimedLevel) || 0,
        next: byId[f.id].next || null
      }))
    },
    limitedRows () {
      if (!this.catalog || !this.progress) return []
      const byId = {}
      for (const p of this.progress.limited || []) byId[p.id] = p
      const now = Date.now()
      return (this.catalog.limited || []).filter(l => byId[l.id]).map(l => ({
        ...l,
        value: Number(byId[l.id].value) || 0,
        claimed: !!byId[l.id].claimed,
        claimable: !!byId[l.id].claimable,
        claimOpen: now <= Date.parse(l.claim_until)
      }))
    }
  },
  watch: {
    username () {
      this.progress = null
      this.errors = {}
      this.onchainNote = ''
      this.loadFailed = false
      this.load()
    }
  },
  mounted () {
    this.load()
  },
  methods: {
    async load () {
      const user = this.username
      try {
        const [catalog, progress] = await Promise.all([
          this.catalog ? Promise.resolve(this.catalog) : fetch(process.env.actiAppUrl + 'badgeCatalog').then(r => r.json()),
          fetch(process.env.actiAppUrl + 'badgeProgress/' + encodeURIComponent(user)).then(r => r.json())
        ])
        if (user !== this.username) return
        if (!catalog || !Array.isArray(catalog.families) || !progress || progress.status !== 'success') {
          this.loadFailed = true
          return
        }
        this.catalog = catalog
        this.progress = progress
        this.loadFailed = false
        this.$emit('claimable', familyClaimableCount(progress, catalog))
      } catch (e) {
        if (user === this.username) this.loadFailed = true
      }
    },
    async claim (badge) {
      if (!this.isOwner || this.claiming) return
      const user = this.username
      this.claiming = badge
      this.onchainNote = ''
      this.$set(this.errors, badge, '')
      let outcome = null
      try {
        const token = localStorage.getItem('access_token')
        const res = await fetch(process.env.actiAppUrl + 'claimBadge/?user=' + encodeURIComponent(user) +
          '&badge=' + encodeURIComponent(badge), { headers: { 'x-acti-token': 'Bearer ' + token } })
        outcome = await res.json()
      } catch (e) {
        outcome = null
      }
      if (outcome && outcome.status === 'success') {
        // the on-chain record is best effort, as on Android: the claim is already stored
        if (!outcome.already) {
          let written = null
          try {
            written = await this.$processTrxFunc('custom_json', {
              required_auths: [],
              required_posting_auths: [user],
              id: 'actifit',
              json: JSON.stringify({ claimed_badge: badge })
            })
          } catch (e) {
            console.error(e)
          }
          // the helper reports a failed broadcast by its return value, not by throwing
          if (!written || written.success === false || written.error) {
            console.error('claimed_badge record not written', written)
            if (user === this.username) this.onchainNote = this.$t('Badges_onchain_note')
          }
        }
        this.$emit('claimed', { user, badge })
      } else {
        this.$set(this.errors, badge, this.claimError(outcome))
      }
      this.claiming = ''
      await this.load()
    },
    claimError (outcome) {
      if (outcome && (outcome.success === false || outcome.error)) return this.$t('Badges_claim_login')
      const reason = outcome && outcome.reason
      if (reason === 'requirements') return this.$t('badge_reqts_not_met')
      if (reason === 'previous_level') return this.$t('Badges_claim_previous')
      if (reason === 'closed') return this.$t('Badges_limited_closed')
      return this.$t('Badges_claim_failed')
    },
    markArtFailed (badge) {
      this.$set(this.artFailed, badge, true)
    },
    pctOf (value, target) {
      if (!target) return 0
      return Math.max(0, Math.min(100, Math.floor((value / target) * 100)))
    },
    fmtNum (n) {
      return Number(n || 0).toLocaleString()
    },
    fmtDate (iso) {
      const d = new Date(iso)
      if (isNaN(d)) return ''
      const opts = { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }
      try {
        return d.toLocaleDateString((this.$i18n && this.$i18n.locale) || undefined, opts)
      } catch (e) {
        return d.toLocaleDateString(undefined, opts)
      }
    }
  }
}
</script>

<style>
/* not scoped: the profile puts its older badges in the slot with the same bf-* rows */
.badge-families { margin-top: 1rem; }
.badge-families__note { padding: 0.5rem 0; opacity: 0.8; }
.bf-row { display: flex; gap: 1rem; padding: 0.75rem 0; border-top: 1px solid rgba(128, 128, 128, 0.2); }
.bf-row--limited { border: 1px solid #ff112d; border-radius: 8px; padding: 0.75rem; margin: 0.5rem 0; }
.bf-name { font-weight: 600; }
.bf-desc, .bf-when, .bf-count { font-size: 0.85rem; opacity: 0.85; }
.bf-tag { display: inline-block; font-size: 0.7rem; padding: 0 0.4rem; border-radius: 4px; background: #ff112d; color: #fff; margin-left: 0.25rem; vertical-align: middle; }
.bf-img { width: 72px; height: 72px; object-fit: contain; }
.bf-img-small { width: 44px; height: 44px; object-fit: contain; }
.bf-tiers { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.5rem 0; }
.bf-placeholder { display: inline-flex; align-items: center; justify-content: center; width: 72px; height: 72px; border-radius: 50%; color: #fff; font-weight: 700; font-size: 1.4rem; }
.bf-placeholder--small { width: 44px; height: 44px; font-size: 1rem; }
.bf-tier--bronze { background: #b0703c; }
.bf-tier--silver { background: #9aa3ad; }
.bf-tier--gold { background: #d4a017; }
.bf-tier--platinum { background: #5fb3b3; }
.bf-tier--diamond { background: #6a8dff; }
.bf-tier--limited { background: #ff112d; }
.bf-progress { margin: 0.25rem 0 0.5rem; }
.bf-bar { height: 6px; border-radius: 3px; background: rgba(128, 128, 128, 0.25); overflow: hidden; max-width: 320px; }
.bf-bar__fill { height: 100%; background: #ff112d; }
.bf-error { color: #dc3545; font-size: 0.85rem; margin-top: 0.25rem; }
</style>
