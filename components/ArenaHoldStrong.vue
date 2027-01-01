<template>
  <!-- divs, not sections: the site's global `section` rule paints every section's background -->
  <div class="hs" role="region" aria-labelledby="hs-title">
    <div class="hs-hero">
      <div class="hs-hero__media">
        <img :src="photo('hero')" :alt="$t('Arena_HS_Hero_Alt')" width="1920" height="1080" loading="eager" fetchpriority="high" decoding="async" class="hs-hero__img" />
      </div>
      <div class="hs-hero__text">
        <!-- live state and countdown, as on every other challenge page -->
        <p class="hs-hero__badges">
          <span class="hs-badge" :class="'state-' + arenaState(ch)">{{ arenaStateLabel(ch) }}</span>
          <span v-if="arenaCountdown(ch)" class="hs-badge is-countdown"><i class="far fa-clock" aria-hidden="true"></i> {{ arenaCountdown(ch) }}</span>
        </p>
        <p v-if="ch.title" class="hs-hero__eyebrow">{{ ch.title }}</p>
        <h1 id="hs-title" class="hs-hero__title">{{ $t('Arena_HS_Hero_Headline') }}</h1>
        <p class="hs-hero__meta">{{ $t('Arena_HS_Hero_Meta', { minutes, days }) }}</p>
        <p class="hs-hero__free">{{ dates ? $t('Arena_HS_Hero_Free', { dates }) : $t('Arena_HS_Free') }}</p>

        <!-- the page's own join flow: these only hand the click back to it -->
        <div class="hs-hero__actions">
          <template v-if="joined">
            <p class="hs-hero__joined"><i class="fas fa-check-circle" aria-hidden="true"></i> {{ $t('Arena_Joined') }}</p>
            <button v-if="routine" type="button" class="hs-cta" @click="$emit('start')">
              <i class="fas fa-play" aria-hidden="true"></i> {{ $t('Arena_Routine_Start') }}
            </button>
          </template>
          <template v-else-if="joinable">
            <button v-if="isLoggedIn" type="button" class="hs-cta" :disabled="acting" @click="$emit('join')">
              <i class="fas fa-bolt" aria-hidden="true"></i> {{ acting ? joinLabel + '…' : joinLabel }}
            </button>
            <template v-else>
              <nuxt-link :to="signupPath" no-prefetch class="hs-cta" @click.native="track('hero_signup')">
                {{ $t(freeOpen ? 'Arena_Join_Free' : 'Arena_HS_Join') }} <i class="fas fa-arrow-right" aria-hidden="true"></i>
              </nuxt-link>
              <a href="#" class="hs-hero__login" @click.prevent="login">{{ $t('Arena_Have_Account') }}</a>
            </template>
          </template>
          <p v-else class="hs-hero__ended">{{ ch.state === 'cancelled' ? $t('Arena_Round_Cancelled') : $t('Arena_Round_Ended') }}</p>
        </div>
        <!-- before joining: what an account costs unless a free one is on offer, then the session rules -->
        <p v-if="joinable && !joined && !isLoggedIn && !freeOpen" class="hs-hero__note">{{ $t('Arena_Signup_Cost') }}</p>
        <p v-for="n in notes" :key="n" class="hs-hero__note">{{ n }}</p>
        <!-- a join that failed or is pending: said here, not only in the sidebar far below on phones -->
        <p v-if="actionMsg" class="hs-hero__msg" role="status">{{ actionMsg }}</p>
      </div>
    </div>

    <div class="hs-cards">
      <div class="hs-cards__head">
        <h2 class="hs-cards__title">{{ $t('Arena_HS_Cards_Title') }}</h2>
        <div v-if="levels.length > 1" class="hs-levels" role="group" aria-labelledby="hs-level-label">
          <span id="hs-level-label" class="hs-levels__label">{{ $t('Arena_Level') }}</span>
          <button v-for="l in levels" :key="l" type="button" class="hs-levels__btn" :class="{ 'is-on': l === routine.level }" :aria-pressed="l === routine.level ? 'true' : 'false'" @click="$emit('level', l)">{{ $t('Arena_Level_' + l) }}</button>
        </div>
      </div>
      <ol class="hs-cards__list">
        <li v-for="(m, i) in moves" :key="m.key">
          <!-- a button once the routine has loaded: it opens the guided player at this hold -->
          <component :is="routine ? 'button' : 'div'" :type="routine ? 'button' : null" class="hs-card" @click="routine && $emit('open', m.key)">
            <span class="hs-card__media">
              <img :src="photo(m.key)" :alt="$t('Arena_HS_Alt_' + m.id)" width="1920" height="1080" loading="lazy" decoding="async" class="hs-card__photo" :style="{ objectPosition: m.pos }" />
              <img :src="'/img/arena/moves/' + m.key + '.svg'" alt="" aria-hidden="true" width="200" height="200" loading="lazy" class="hs-card__inset" :class="'is-' + m.corner" />
            </span>
            <b class="hs-card__name">{{ i + 1 }}. {{ $t('Arena_HS_Move_' + m.id) }}</b>
            <span class="hs-card__dose">{{ m.dose }}</span>
          </component>
        </li>
      </ol>
    </div>
  </div>
</template>

<script>
  import { HOLD_STRONG_MOVES, PHOTO_DIR, insetCorner, dosesByKey, scheduleDaysShort } from '~/utils/arenaHoldStrong'
  import { campaignDates } from '~/utils/arenaCampaigns'
  import { doseText } from '~/utils/arenaRoutine'
  import { gaEvent } from '~/utils/gaEvent'
  import arenaClock from '~/mixins/arenaClock'

  // The photo top section of the Hold Strong page (utils/arenaHoldStrong.js). The
  // page decides when it shows and owns joining; set times come from the routine.
  export default {
    mixins: [arenaClock],
    props: {
      ch: { type: Object, required: true },
      routine: { type: Object, default: null }, // fromServedRoutine(); null while loading
      isLoggedIn: { type: Boolean, default: false },
      joined: { type: Boolean, default: false },
      joinable: { type: Boolean, default: false },
      acting: { type: Boolean, default: false },
      joinLabel: { type: String, default: '' },
      signupPath: { type: String, required: true },
      promoCode: { type: String, default: '' },
      freeOpen: { type: Boolean, default: false }, // a free account is on offer right now
      notes: { type: Array, default: () => [] },
      actionMsg: { type: String, default: '' }
    },
    computed: {
      locale () {
        return (this.$i18n && this.$i18n.locale) || 'en'
      },
      // "4–31 January" from the challenge window, so the hero never disagrees with the API
      dates () {
        // a tight dash between two day numbers, as in the approved "4–31 January"
        return campaignDates(this.ch.window, this.locale === 'en' ? 'en-GB' : this.locale).replace(/(\d) – (\d)/, '$1–$2')
      },
      days () {
        return scheduleDaysShort(this.ch.schedule && this.ch.schedule.days, this.locale)
      },
      // the routine's length once it has loaded; 15, hold_strong_v1's, until then
      minutes () {
        return (this.routine && this.routine.minutes) || 15
      },
      levels () {
        return this.routine ? this.routine.levels : []
      },
      moves () {
        const doses = dosesByKey(this.routine)
        return HOLD_STRONG_MOVES.map(m => ({
          ...m,
          corner: insetCorner(m),
          dose: doses[m.key] ? doseText({ dose: doses[m.key] }, (k, v) => this.$t(k, v)) : '\u00a0'
        }))
      }
    },
    methods: {
      photo (name) {
        return PHOTO_DIR + name + '.webp'
      },
      track (cta) {
        gaEvent('arena_campaign_cta', { challenge_id: String(this.ch.id), cta, promo: this.promoCode || '' })
      },
      login () {
        this.track('hero_login')
        this.$emit('login')
      }
    }
  }
</script>

<style scoped>
  .hs { margin-bottom: 8px; }

  /* Hero: photo with the person on the left, text on the right over a dark gradient */
  .hs-hero {
    position: relative;
    aspect-ratio: 2 / 1;
    min-height: 380px;
    border-radius: 16px;
    overflow: hidden;
    background: #15171c;
    color: #fff;
  }
  .hs-hero__media { position: absolute; inset: 0; }
  .hs-hero__media::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, rgba(21, 23, 28, 0) 40%, rgba(21, 23, 28, 0.78) 58%, rgba(21, 23, 28, 0.94) 72%);
  }
  .hs-hero__img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 30% 40%;
  }
  .hs-hero__text {
    /* physical right, also in RTL: the person is on the photo's left */
    position: absolute;
    top: 0;
    bottom: 0;
    right: 0;
    width: 42%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 32px 40px 32px 8px;
    text-align: left;
  }
  /* physical values with a [dir] override: the build compiles logical ones to left/right */
  [dir="rtl"] .hs-hero__text { text-align: right; }
  .hs-hero__badges { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
  .hs-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
  }
  .hs-badge.is-countdown { text-transform: none; font-variant-numeric: tabular-nums; }
  .hs-badge.is-countdown i { margin-right: 4px; }
  [dir="rtl"] .hs-badge.is-countdown i { margin-right: 0; margin-left: 4px; }
  .hs-hero__ended { margin: 0; font-weight: 700; color: #ffd0d7; }
  .hs-hero__note { margin: 10px 0 0; font-size: 0.9rem; line-height: 1.45; color: #f1f1f4; }
  .hs-hero__msg { margin: 10px 0 0; font-size: 0.92rem; color: #ffd0d7; }
  .hs-hero__eyebrow {
    margin: 0 0 8px;
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #ff8a99;
  }
  .hs-hero__title {
    margin: 0 0 16px;
    font-size: 2.6rem;
    font-weight: 800;
    line-height: 1.1;
    text-wrap: balance;
    color: #fff;
  }
  .hs-hero__title::after {
    content: '';
    display: block;
    width: 56px;
    height: 4px;
    margin-top: 14px;
    border-radius: 2px;
    background: #e31337;
  }
  .hs-hero__meta,
  .hs-hero__free {
    margin: 0 0 6px;
    font-size: 1.1rem;
    color: #e5e7eb;
  }
  .hs-hero__free { font-weight: 700; color: #fff; margin-bottom: 22px; }
  .hs-hero__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 18px;
  }
  .hs-cta {
    display: inline-block;
    border: 0;
    background: #e31337;
    color: #fff;
    font-weight: 700;
    padding: 12px 20px;
    border-radius: 10px;
    text-decoration: none;
    transition: background 0.16s ease;
  }
  .hs-cta:hover { background: #c00f2d; color: #fff; text-decoration: none; }
  .hs-cta:disabled { opacity: 0.7; }
  .hs-cta i { margin-inline: 2px; }
  .hs-hero__login { color: #ffb3be; font-weight: 600; }
  .hs-hero__login:hover { color: #fff; }
  .hs-hero__joined { margin: 0; font-weight: 700; color: #7ee2a8; }
  /* white ring on the dark hero, red ring on the light cards */
  .hs-cta:focus-visible,
  .hs-hero__login:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 3px;
  }

  /* The four holds */
  .hs-cards { margin-top: 24px; }
  .hs-cards__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    margin-bottom: 14px;
  }
  .hs-cards__title { margin: 0; font-size: 1.35rem; font-weight: 800; color: #1f2430; }
  .hs-levels { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .hs-levels__label { font-weight: 700; font-size: 0.9rem; margin-right: 4px; color: #1f2430; }
  [dir="rtl"] .hs-levels__label { margin-right: 0; margin-left: 4px; }
  .hs-levels__btn { border: 2px solid #e31337; background: #fff; color: #e31337; border-radius: 999px; padding: 4px 14px; font-weight: 700; font-size: 0.88rem; }
  .hs-levels__btn.is-on { background: #e31337; color: #fff; }
  .hs-cards__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
  }
  .hs-card {
    display: block;
    width: 100%;
    height: 100%;
    padding: 10px 10px 14px;
    text-align: left;
    font: inherit;
    color: inherit;
    background: #fff;
    border: 1px solid #ececec;
    border-radius: 14px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.05);
  }
  button.hs-card { cursor: pointer; transition: box-shadow 0.16s ease, transform 0.16s ease; }
  button.hs-card:hover { box-shadow: 0 8px 22px rgba(0, 0, 0, 0.1); transform: translateY(-2px); }
  .hs-levels__btn:focus-visible,
  .hs-card:focus-visible {
    outline: 2px solid #e31337;
    outline-offset: 2px;
  }
  .hs-card__media {
    position: relative;
    display: block;
    aspect-ratio: 16 / 9;
    border-radius: 10px;
    overflow: hidden;
    background: #f1f1f1;
  }
  .hs-card__photo { display: block; width: 100%; height: 100%; object-fit: cover; }
  .hs-card__inset {
    position: absolute;
    /* physical right, also in RTL: the photos are not mirrored, so the corner kept clear is too */
    right: 8px;
    width: 22%;
    height: auto;
    aspect-ratio: 1;
    padding: 4px;
    border-radius: 10px;
    background: #fdecef;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  }
  .hs-card__inset.is-bottom-right { bottom: 8px; }
  .hs-card__inset.is-top-right { top: 8px; }
  [dir="rtl"] .hs-card { text-align: right; }
  .hs-card__name { display: block; margin: 12px 4px 2px; font-size: 1.02rem; color: #1f2430; }
  .hs-card__dose { display: block; margin: 0 4px; color: #6b7280; font-variant-numeric: tabular-nums; }

  @media (max-width: 991px) {
    .hs-hero { aspect-ratio: auto; min-height: 360px; }
    .hs-hero__text { width: 50%; padding-right: 24px; }
    .hs-hero__title { font-size: 2rem; }
    .hs-cards__list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  /* Phones: photo on top, text below. Kept short so the join button is on the first screen,
     above the cookie notice (Footer.vue), also at 360x640 and in the longer languages. */
  @media (max-width: 767px) {
    .hs-hero { min-height: 0; }
    .hs-hero__media { position: relative; aspect-ratio: 16 / 9; }
    .hs-hero__media::after { background: linear-gradient(to bottom, rgba(21, 23, 28, 0) 50%, rgba(21, 23, 28, 1) 100%); }
    .hs-hero__img { object-position: 26% 50%; }
    /* the badges sit on the photo's dark lower edge */
    .hs-hero__text { position: relative; width: auto; margin-top: -32px; padding: 0 16px 20px; }
    .hs-hero__badges { margin-bottom: 8px; }
    .hs-hero__eyebrow { margin-bottom: 4px; }
    .hs-hero__title { margin-bottom: 10px; font-size: 1.6rem; }
    .hs-hero__title::after { margin-top: 8px; }
    .hs-hero__meta,
    .hs-hero__free { font-size: 0.95rem; }
    .hs-hero__meta { margin-bottom: 2px; }
    .hs-hero__free { margin-bottom: 12px; }
    .hs-hero__actions { flex-direction: column; align-items: stretch; text-align: center; }
    .hs-cta { display: block; width: 100%; padding: 12px 10px; text-align: center; }
  }
  @media (max-width: 380px) {
    .hs-hero__media { aspect-ratio: 2 / 1; }
    .hs-hero__text { margin-top: -40px; }
    .hs-badge { padding: 3px 8px; font-size: 0.7rem; letter-spacing: 0; }
  }
  @media (max-width: 420px) {
    .hs-cards__list { grid-template-columns: minmax(0, 1fr); }
  }

  /* Dark mode: the site toggles `.dark-mode` on <html> (plugins/dark-mode.js). The hero is dark in both. */
  .dark-mode .hs-cards__title,
  .dark-mode .hs-levels__label,
  .dark-mode .hs-card__name { color: #f3f4f6; }
  .dark-mode .hs-card { background: #2a2a2a; border-color: #3a3a3a; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35); }
  .dark-mode .hs-card__media { background: #333; }
  .dark-mode .hs-card__dose { color: #9ca3af; }
  .dark-mode .hs-card__inset { background: #3a2228; }
  .dark-mode .hs-levels__btn { background: transparent; border-color: #ff5a6e; color: #ff5a6e; }
  .dark-mode .hs-levels__btn.is-on { background: #e31337; border-color: #e31337; color: #fff; }
  .dark-mode .hs-card:focus-visible,
  .dark-mode .hs-levels__btn:focus-visible { outline-color: #ff5a6e; }
</style>
