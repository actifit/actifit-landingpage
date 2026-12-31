<template>
  <div>
    <NavbarBrand />

    <div class="container pt-5 mt-5 pb-5">
      <ListHeadingSection :textualDisplay="$t('Arena_Title')" />
      <p class="text-center text-muted mb-4 arena-subtitle">{{ $t('Arena_Subtitle') }}</p>
      <p class="text-center mb-5">
        <nuxt-link to="/arena/create" class="arena-create-cta">
          <i class="fas fa-plus-circle" aria-hidden="true"></i> {{ $t('Arena_Create_CTA') }}
        </nuxt-link>
      </p>

      <div v-if="loading" class="text-center py-5" role="status" aria-label="Loading challenges">
        <i class="fas fa-spin fa-spinner fa-2x text-brand" aria-hidden="true"></i>
      </div>

      <div v-else-if="!arenaChallenges.length" class="text-center text-muted py-5">
        <i class="fas fa-trophy fa-2x mb-3 d-block text-muted" aria-hidden="true"></i>
        {{ $t('Arena_No_Challenges') }}
      </div>

      <template v-else>
      <nuxt-link v-if="featured" :to="`/arena/${featured.id}`" class="arena-feature mb-5">
        <div class="arena-feature__media">
          <img :src="artUrl(featured)" alt="" />
          <span class="arena-card__state" :class="'is-' + arenaState(featured)">{{ arenaStateLabel(featured) }}</span>
        </div>
        <div class="arena-feature__body">
          <span class="arena-feature__eyebrow"><i class="fas fa-star" aria-hidden="true"></i> {{ $t('Arena_Featured_Event') }}</span>
          <h2 class="arena-feature__title">{{ featured.title || featured.id }}</h2>
          <p class="arena-feature__tagline">{{ tagline(featured) }}</p>
          <ul class="arena-card__meta">
            <li v-if="duration(featured)"><i class="fas fa-hourglass-half" aria-hidden="true"></i> {{ duration(featured) }}</li>
            <li v-if="arenaState(featured) === 'upcoming' && starts(featured)"><i class="fas fa-play" aria-hidden="true"></i> {{ $t('Arena_Starts') }} {{ starts(featured) }}</li>
            <li v-if="ends(featured)"><i class="fas fa-flag-checkered" aria-hidden="true"></i> {{ $t('Arena_Ends') }} {{ ends(featured) }}</li>
          </ul>
          <p v-if="arenaCountdown(featured)" class="arena-countdown"><i class="far fa-clock" aria-hidden="true"></i> {{ arenaCountdown(featured) }}</p>
          <p class="arena-card__prizes"><i class="fas fa-trophy" aria-hidden="true"></i> {{ cat(featured).prizes }}</p>
          <span class="arena-feature__cta">{{ $t('Arena_Participate') }} <i class="fas fa-arrow-right" aria-hidden="true"></i></span>
        </div>
      </nuxt-link>

      <div class="row">
        <div class="col-md-6 col-lg-4 mb-4 d-flex" v-for="ch in otherChallenges" :key="ch.id">
          <nuxt-link :to="`/arena/${ch.id}`" class="arena-card">
            <div class="arena-card__media">
              <img :src="artUrl(ch)" :alt="ch.title || humanize(ch.type)" loading="lazy" />
              <span class="arena-card__type">{{ humanize(ch.type) }}</span>
              <span v-if="isRoutine(ch)" class="arena-card__routine">{{ $t('Arena_Routine') }}</span>
              <span class="arena-card__state" :class="'is-' + arenaState(ch)">{{ arenaStateLabel(ch) }}</span>
            </div>

            <div class="arena-card__body">
              <h2 class="arena-card__title">{{ ch.title || ch.id }}</h2>
              <p class="arena-card__tagline">{{ tagline(ch) }}</p>

              <ul class="arena-card__meta">
                <li><i class="fas fa-sync-alt" aria-hidden="true"></i> {{ recurrence(ch) }}</li>
                <li v-if="duration(ch)"><i class="fas fa-hourglass-half" aria-hidden="true"></i> {{ duration(ch) }}</li>
                <li v-if="arenaState(ch) === 'upcoming' && starts(ch)"><i class="fas fa-play" aria-hidden="true"></i> {{ $t('Arena_Starts') }} {{ starts(ch) }}</li>
                <li v-if="ends(ch)"><i class="fas fa-flag-checkered" aria-hidden="true"></i> {{ $t('Arena_Ends') }} {{ ends(ch) }}</li>
              </ul>
              <p v-if="arenaCountdown(ch)" class="arena-countdown"><i class="far fa-clock" aria-hidden="true"></i> {{ arenaCountdown(ch) }}</p>

              <p class="arena-card__prizes"><i class="fas fa-trophy" aria-hidden="true"></i> {{ cat(ch).prizes }}</p>

              <span class="arena-card__cta">{{ $t('Arena_Participate') }} <i class="fas fa-arrow-right" aria-hidden="true"></i></span>
            </div>
          </nuxt-link>
        </div>
      </div>
      </template>
    </div>

    <Footer />
  </div>
</template>

<script>
  import { mapGetters } from 'vuex'
  import NavbarBrand from '~/components/NavbarBrand'
  import Footer from '~/components/Footer'
  import ListHeadingSection from '~/components/ListHeadingSection'
  import { catalogFor, artUrl, formatDuration, formatDate, humanize, featuredEvent, recurrenceKey } from '~/utils/arenaCatalog'
  import { isRoutineChallenge } from '~/utils/arenaRoutine'
  import { holdStrongCopy } from '~/utils/arenaHoldStrong'
  import arenaClock from '~/mixins/arenaClock'

  export default {
    mixins: [arenaClock],
    head () {
      return {
        title: 'The Arena — Fitness Challenges | Actifit.io',
        meta: [
          { hid: 'description', name: 'description', content: 'Discover and join fitness challenges, leagues and seasons on Actifit — earn rewards for staying active.' },
          { hid: 'ogtitle', property: 'og:title', content: 'The Arena — Actifit Fitness Challenges' },
          { hid: 'ogdescription', property: 'og:description', content: 'Discover and join fitness challenges, leagues and seasons on Actifit.' },
          { hid: 'ogimage', property: 'og:image', content: 'https://actifit.io/img/arena/step-league.webp' }
        ]
      }
    },
    components: {
      NavbarBrand,
      Footer,
      ListHeadingSection
    },
    data () {
      return {
        loading: true
      }
    },
    computed: {
      ...mapGetters(['arenaChallenges']),
      // The official challenge running now (else the next to start), shown wide above the grid and not again in it.
      featured () {
        return featuredEvent(this.arenaChallenges, this.now || Date.now())
      },
      otherChallenges () {
        const f = this.featured
        return f ? this.arenaChallenges.filter(c => c.id !== f.id) : this.arenaChallenges
      }
    },
    async mounted () {
      try {
        await this.$store.dispatch('fetchArenaChallenges', { state: 'open' })
      } catch (e) {
        // read API not yet live / empty — render the empty state
      } finally {
        this.loading = false
      }
    },
    methods: {
      isRoutine: isRoutineChallenge,
      humanize,
      artUrl,
      cat (ch) {
        return catalogFor(ch)
      },
      tagline (ch) {
        return holdStrongCopy(ch, 'Arena_HS_Tagline', catalogFor(ch).tagline, (k, l) => this.$t(k, l))
      },
      recurrence (ch) {
        const value = catalogFor(ch).recurrence
        if (isRoutineChallenge(ch) && value === 'Seasonal') return this.$t('Arena_Every_2_Weeks')
        const key = recurrenceKey(value)
        return key ? this.$t(key) : value
      },
      duration (ch) {
        return formatDuration(ch && ch.window, this.$i18n && this.$i18n.locale)
      },
      starts (ch) {
        return formatDate(ch && ch.window && ch.window.start, this.$i18n && this.$i18n.locale)
      },
      ends (ch) {
        return formatDate(ch && ch.window && ch.window.end, this.$i18n && this.$i18n.locale, true)
      }
    }
  }
</script>

<style scoped>
  .arena-subtitle {
    max-width: 640px;
    margin-left: auto;
    margin-right: auto;
    font-size: 1.05rem;
  }

  .arena-create-cta {
    display: inline-block;
    font-weight: 700;
    font-size: 0.95rem;
    color: #e31337;
    border: 1px solid #f4c2cc;
    background: #fdf1f3;
    border-radius: 10px;
    padding: 9px 18px;
    text-decoration: none;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .arena-create-cta:hover,
  .arena-create-cta:focus-visible {
    background: #fbe3e8;
    border-color: #e31337;
    text-decoration: none;
  }
  .arena-create-cta i { margin-right: 6px; }

  .arena-card {
    display: flex;
    flex-direction: column;
    width: 100%;
    background: #fff;
    border: 1px solid #eee;
    border-radius: 14px;
    overflow: hidden;
    text-decoration: none;
    color: inherit;
    box-shadow: 0 2px 10px rgba(20, 20, 40, 0.05);
    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  }
  .arena-card:hover,
  .arena-card:focus {
    transform: translateY(-4px);
    box-shadow: 0 14px 30px rgba(227, 19, 55, 0.16);
    border-color: #f4c2cc;
    text-decoration: none;
    color: inherit;
  }

  .arena-card__media {
    position: relative;
    aspect-ratio: 16 / 9;
    background: #fafafa;
    overflow: hidden;
  }
  .arena-card__media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .arena-card__type,
  .arena-card__state {
    position: absolute;
    top: 10px;
    font-size: 0.66rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 4px 9px;
    border-radius: 20px;
    backdrop-filter: blur(2px);
  }
  .arena-card__type {
    left: 10px;
    background: rgba(227, 19, 55, 0.92);
    color: #fff;
  }
  .arena-card__state {
    right: 10px;
    background: rgba(255, 255, 255, 0.92);
    color: #444;
  }
  .arena-card__state.is-open { color: #1a8f4c; }
  .arena-card__state.is-upcoming { color: #2f6fd1; }
  .arena-card__state.is-ending_soon { color: #c25e00; }
  .arena-card__state.is-resolved,
  .arena-card__state.is-closed { color: #8a8a8a; }

  .arena-card__body {
    display: flex;
    flex-direction: column;
    flex: 1;
    padding: 18px 18px 20px;
  }
  .arena-card__title {
    font-size: 1.22rem;
    font-weight: 700;
    margin: 0 0 6px;
    line-height: 1.25;
    color: #1f2430;
  }
  .arena-card__tagline {
    font-size: 0.92rem;
    color: #5c6270;
    margin: 0 0 14px;
    line-height: 1.45;
  }

  .arena-card__meta {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 0.8rem;
    color: #6b7280;
  }
  .arena-card__meta li i {
    color: #e31337;
    margin-right: 4px;
  }

  .arena-countdown {
    display: inline-block;
    align-self: flex-start;
    font-size: 0.8rem;
    font-weight: 700;
    color: #3a3f4b;
    background: #f1f3f7;
    border-radius: 20px;
    padding: 3px 10px;
    margin: 0 0 12px;
    font-variant-numeric: tabular-nums;
  }
  .arena-countdown i { margin-right: 4px; color: #e31337; }

  .arena-card__prizes {
    font-size: 0.85rem;
    color: #3a3f4b;
    background: #fdf1f3;
    border-radius: 8px;
    padding: 9px 11px;
    margin: 0 0 16px;
    line-height: 1.4;
  }
  .arena-card__prizes i {
    color: #e0a100;
    margin-right: 5px;
  }

  .arena-card__cta {
    margin-top: auto;
    align-self: flex-start;
    font-weight: 700;
    font-size: 0.9rem;
    color: #e31337;
  }
  .arena-card__cta i {
    transition: transform 0.18s ease;
  }
  .arena-card:hover .arena-card__cta i {
    transform: translateX(4px);
  }
  .arena-card__routine {
    position: absolute;
    top: 44px;
    left: 12px;
    background: #fff;
    color: #e31337;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 20px;
  }
  /* Dark mode (`.dark-mode` on <html>). The media strip stays light: the art is drawn on white. */
  .dark-mode .arena-create-cta { background: #3a2228; color: #ff5a6e; }
  .dark-mode .arena-create-cta:hover,
  .dark-mode .arena-create-cta:focus-visible { background: #3a2228; border-color: #ff7a8a; color: #ff7a8a; }
  .dark-mode .arena-card { background: #2a2a2a; border-color: #3a3a3a; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35); }
  .dark-mode .arena-card:hover,
  .dark-mode .arena-card:focus { border-color: #6b2a35; box-shadow: 0 14px 30px rgba(0, 0, 0, 0.45); }
  .dark-mode .arena-card__title { color: #f3f4f6; }
  .dark-mode .arena-card__tagline { color: #d1d5db; }
  .dark-mode .arena-card__meta { color: #9ca3af; }
  .dark-mode .arena-card__meta li i,
  .dark-mode .arena-countdown i,
  .dark-mode .arena-card__cta { color: #ff5a6e; }
  .dark-mode .arena-countdown { background: #333; color: #e5e7eb; }
  .dark-mode .arena-card__prizes { background: #3a2228; color: #e5e7eb; }
  /* Featured challenge: wide above the grid (see featuredEvent). */
  .arena-feature {
    display: flex;
    width: 100%;
    background: #fff;
    border: 1px solid #f4c2cc;
    border-radius: 16px;
    overflow: hidden;
    text-decoration: none;
    color: inherit;
    box-shadow: 0 6px 24px rgba(227, 19, 55, 0.10);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
  }
  .arena-feature:hover,
  .arena-feature:focus {
    transform: translateY(-3px);
    box-shadow: 0 16px 36px rgba(227, 19, 55, 0.18);
    text-decoration: none;
    color: inherit;
  }
  .arena-feature__media {
    position: relative;
    flex: 0 0 58%;
    aspect-ratio: 12 / 5;
    background: #fafafa;
  }
  .arena-feature__media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .arena-feature__body {
    display: flex;
    flex-direction: column;
    flex: 1;
    padding: 24px 26px;
  }
  .arena-feature__eyebrow {
    align-self: flex-start;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #e31337;
    background: #fdf1f3;
    border-radius: 20px;
    padding: 4px 10px;
    margin-bottom: 10px;
  }
  .arena-feature__eyebrow i { margin-right: 4px; }
  .arena-feature__title {
    font-size: 1.75rem;
    font-weight: 800;
    margin: 0 0 8px;
    line-height: 1.2;
    color: #1f2430;
  }
  .arena-feature__tagline {
    font-size: 1rem;
    color: #5c6270;
    margin: 0 0 14px;
    line-height: 1.45;
  }
  .arena-feature__cta {
    margin-top: auto;
    align-self: flex-start;
    font-weight: 700;
    color: #fff;
    background: #e31337;
    border-radius: 10px;
    padding: 9px 18px;
  }
  .arena-feature__cta i { margin-left: 4px; transition: transform 0.18s ease; }
  .arena-feature:hover .arena-feature__cta i { transform: translateX(4px); }
  @media (max-width: 991.98px) {
    .arena-feature { flex-direction: column; }
    .arena-feature__media { flex-basis: auto; }
    .arena-feature__body { padding: 18px 18px 20px; }
    .arena-feature__title { font-size: 1.4rem; }
  }
  .dark-mode .arena-feature { background: #2a2a2a; border-color: #6b2a35; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.4); }
  .dark-mode .arena-feature__title { color: #f3f4f6; }
  .dark-mode .arena-feature__tagline { color: #d1d5db; }
  .dark-mode .arena-feature__eyebrow { background: #3a2228; color: #ff5a6e; }
</style>
