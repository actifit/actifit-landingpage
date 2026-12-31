<template>
  <!-- a div: the site's global `section` rule paints every section's background -->
  <div class="arena-campaign" role="region" :aria-labelledby="'arena-campaign-h-' + copy">
    <div class="arena-campaign__main">
      <p v-if="dates" class="arena-campaign__eyebrow">{{ $t('Arena_Campaign_' + copy + '_Eyebrow', { dates }) }}</p>
      <h2 :id="'arena-campaign-h-' + copy" class="arena-campaign__title">{{ $t('Arena_Campaign_' + copy + '_Title') }}</h2>
      <p class="arena-campaign__about">{{ $t('Arena_Campaign_About') }}</p>
      <div class="arena-campaign__actions">
        <nuxt-link :to="signupPath" no-prefetch class="arena-campaign__cta" @click.native="track('signup')">
          {{ $t(freeOpen ? 'Arena_Join_Free' : 'Arena_Invite_Signup') }} <i class="fas fa-arrow-right" aria-hidden="true"></i>
        </nuxt-link>
        <a href="#" class="arena-campaign__login" @click.prevent="login">{{ $t('Arena_Have_Account') }}</a>
      </div>
      <p v-if="!freeOpen" class="arena-campaign__terms">{{ $t('Arena_Signup_Cost') }}</p>
    </div>
    <ul class="arena-campaign__points">
      <li v-for="p in campaign.points" :key="p.key">
        <i :class="p.icon" aria-hidden="true"></i>
        <span>{{ $t('Arena_Campaign_' + copy + '_Point_' + p.key) }}</span>
      </li>
      <li v-if="hasRoutine" class="arena-campaign__more">
        <a href="#arena-routine" @click="track('routine')">{{ $t('Arena_Campaign_See_Routine') }} <i class="fas fa-arrow-down" aria-hidden="true"></i></a>
      </li>
    </ul>
  </div>
</template>

<script>
  import { campaignDates } from '~/utils/arenaCampaigns'
  import { gaEvent } from '~/utils/gaEvent'

  // The campaign block a logged-out visitor sees on a challenge an ad or post
  // links to (see utils/arenaCampaigns.js). The page decides when it shows.
  export default {
    props: {
      campaign: { type: Object, required: true },
      ch: { type: Object, required: true },
      signupPath: { type: String, required: true },
      promoCode: { type: String, default: '' },
      freeOpen: { type: Boolean, default: false }, // a free account is on offer right now
      hasRoutine: { type: Boolean, default: false }
    },
    computed: {
      copy () {
        return this.campaign.copy
      },
      // English, like the campaign copy until it is translated; it also keeps the
      // server's and the browser's ICU from rendering different text
      dates () {
        return campaignDates(this.ch.window, 'en')
      }
    },
    methods: {
      // GA4 event per campaign click, so the funnel shows which way in visitors take
      track (cta) {
        gaEvent('arena_campaign_cta', { challenge_id: String(this.ch.id), cta, promo: this.promoCode || '' })
      },
      login () {
        this.track('login')
        this.$emit('login')
      }
    }
  }
</script>

<style scoped>
  .arena-campaign {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 24px 32px;
    margin-top: 20px;
    padding: 24px 28px;
    background: #fdecef;
    border-radius: 16px;
  }
  .arena-campaign__terms { margin: 12px 0 0; font-size: 0.9rem; }
  .arena-campaign__eyebrow {
    margin: 0 0 6px;
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #b80f2c;
  }
  .arena-campaign__title {
    margin: 0 0 10px;
    font-size: 1.6rem;
    font-weight: 800;
    line-height: 1.2;
    color: #1f2430;
    text-wrap: balance;
  }
  .arena-campaign__about {
    margin: 0 0 18px;
    color: #4b5563;
    max-width: 60ch;
  }
  .arena-campaign__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 18px;
  }
  .arena-campaign__cta {
    display: inline-block;
    background: #e31337;
    color: #fff;
    font-weight: 700;
    padding: 12px 20px;
    border-radius: 10px;
    text-decoration: none;
    transition: background 0.16s ease;
  }
  .arena-campaign__cta:hover { background: #c00f2d; color: #fff; text-decoration: none; }
  .arena-campaign__cta i { margin-inline-start: 4px; }
  .arena-campaign__login { color: #b80f2c; font-weight: 600; }
  .arena-campaign__cta:focus-visible,
  .arena-campaign__login:focus-visible,
  .arena-campaign__more a:focus-visible {
    outline: 2px solid #e31337;
    outline-offset: 2px;
  }
  .arena-campaign__points {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-self: center;
  }
  .arena-campaign__points li {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    color: #1f2430;
  }
  .arena-campaign__points li > i {
    flex: 0 0 32px;
    height: 32px;
    border-radius: 50%;
    background: #fff;
    color: #e31337;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.9rem;
  }
  .arena-campaign__points li > span { padding-top: 5px; }
  .arena-campaign__more { padding-inline-start: 44px; }
  .arena-campaign__more a { color: #b80f2c; font-weight: 600; }

  @media (max-width: 991px) {
    .arena-campaign { grid-template-columns: minmax(0, 1fr); padding: 20px; }
    .arena-campaign__title { font-size: 1.35rem; }
    .arena-campaign__cta { display: block; width: 100%; text-align: center; }
    .arena-campaign__actions { flex-direction: column; align-items: stretch; text-align: center; }
  }

  /* Dark mode: the site toggles `.dark-mode` on <html> (plugins/dark-mode.js). */
  .dark-mode .arena-campaign { background: #3a2228; }
  .dark-mode .arena-campaign__eyebrow { color: #ff8a99; }
  .dark-mode .arena-campaign__title,
  .dark-mode .arena-campaign__points li { color: #f3f4f6; }
  .dark-mode .arena-campaign__about { color: #d1d5db; }
  .dark-mode .arena-campaign__points li > i { background: #2a2a2a; color: #ff5a6e; }
  .dark-mode .arena-campaign__login,
  .dark-mode .arena-campaign__more a { color: #ff5a6e; }
</style>
