<template>
  <div>
    <NavbarBrand />

    <div class="container pt-5 mt-5 pb-5 arena-page">
      <nuxt-link to="/arena" class="arena-back">
        <i class="fas fa-arrow-left" aria-hidden="true"></i> {{ $t('Arena_Back') }}
      </nuxt-link>

      <div v-if="notFound || !ch" class="text-center text-muted py-5">
        <i class="fas fa-trophy fa-2x mb-3 d-block text-muted" aria-hidden="true"></i>
        {{ $t('Arena_Not_Found') }}
      </div>

      <div v-else class="arena-detail">
        <!-- Hold Strong: photo hero and the four holds, in place of the generic hero -->
        <ArenaHoldStrong v-if="holdStrong" :ch="ch" :routine="routine" :is-logged-in="isLoggedIn" :joined="joined" :joinable="joinable" :acting="acting" :join-label="joinLabel" :signup-path="signupPath" :promo-code="gaPromo" :free-open="freeOpen" :notes="joinNotes" :action-msg="actionMsg" @join="joinChallenge" @login="openLogin" @start="openPlayer(0)" @level="setLevel" @open="openMove" />
        <!-- Hero -->
        <div v-else class="arena-hero">
          <img :src="artUrl(ch)" :alt="ch.title || humanize(ch.type)" class="arena-hero__img" />
          <div class="arena-hero__overlay">
            <div class="arena-hero__badges">
              <span class="badge-pill is-type">{{ humanize(ch.type) }}</span>
              <span v-if="isRoutine" class="badge-pill is-routine">{{ $t('Arena_Routine') }}</span>
              <span class="badge-pill is-recur">{{ recurrenceLabel }}</span>
              <span class="badge-pill is-state" :class="'state-' + arenaState(ch)">{{ arenaStateLabel(ch) }}</span>
              <span v-if="arenaCountdown(ch)" class="badge-pill is-countdown"><i class="far fa-clock" aria-hidden="true"></i> {{ arenaCountdown(ch) }}</span>
            </div>
            <h1 class="arena-hero__title">{{ ch.title || ch.id }}</h1>
            <p class="arena-hero__tagline">{{ tagline }}</p>
          </div>
        </div>

        <div v-if="currentRoundId" class="arena-round-note" role="status">
          <span>{{ ch.state === 'cancelled' ? $t('Arena_Round_Cancelled') : $t('Arena_Round_Ended') }}</span>
          <nuxt-link :to="'/arena/' + currentRoundId" class="arena-round-note__link">{{ $t('Arena_See_Current_Round') }} <i class="fas fa-arrow-right" aria-hidden="true"></i></nuxt-link>
        </div>

        <div v-if="showSpotlight" ref="spotlight">
          <ArenaSpotlightShare :ch="ch" :username="myUsername" :highlight="spotlightHint" />
        </div>
        <div v-else-if="spotlightHint && !isLoggedIn" class="arena-round-note" role="status">
          <a href="#" class="arena-round-note__link" @click.prevent="openLogin">{{ $t('Arena_Spotlight_Login') }} <i class="fas fa-arrow-right" aria-hidden="true"></i></a>
        </div>

        <!-- Campaign block for logged-out visitors an ad or post sent here -->
        <ArenaCampaign v-if="showCampaign" :campaign="campaign" :ch="ch" :signup-path="signupPath" :promo-code="gaPromo" :free-open="freeOpen" :has-routine="!!routine" @login="openLogin" />

        <div class="row mt-4">
          <!-- Main column -->
          <div class="col-lg-8" :class="{ 'order-2 order-lg-1': isRoutine }">
            <!-- Key facts -->
            <ul class="arena-facts">
              <li>
                <span class="arena-facts__k"><i class="fas fa-sync-alt" aria-hidden="true"></i> {{ $t('Arena_Recurrence') }}</span>
                <span class="arena-facts__v">{{ recurrenceLabel }}</span>
              </li>
              <li v-if="duration">
                <span class="arena-facts__k"><i class="fas fa-hourglass-half" aria-hidden="true"></i> {{ $t('Arena_Length') }}</span>
                <span class="arena-facts__v">{{ duration }}</span>
              </li>
              <li v-if="starts">
                <span class="arena-facts__k"><i class="fas fa-play" aria-hidden="true"></i> {{ $t('Arena_Starts') }}</span>
                <span class="arena-facts__v">{{ starts }}</span>
              </li>
              <li v-if="ends">
                <span class="arena-facts__k"><i class="fas fa-flag-checkered" aria-hidden="true"></i> {{ $t('Arena_Ends') }}</span>
                <span class="arena-facts__v">{{ ends }}</span>
              </li>
              <li>
                <span class="arena-facts__k"><i class="fas fa-bullseye" aria-hidden="true"></i> {{ $t('Arena_Scored_By') }}</span>
                <span class="arena-facts__v">{{ scoredBy }}</span>
              </li>
            </ul>

            <!-- How it works -->
            <section class="arena-block">
              <h2 class="arena-block__h">{{ $t('Arena_How_It_Works') }}</h2>
              <p>{{ howItWorks }}</p>
            </section>

            <!-- Today's routine (routine challenges only) -->
            <section v-if="routine" id="arena-routine" class="arena-block">
              <h2 class="arena-block__h">
                {{ isScheduled ? $t('Arena_Session_Routine') : $t('Arena_Todays_Routine') }}
                <span class="arena-block__sub">· {{ $t('Arena_Routine_Meta', { n: routine.minutes, min: routineMinutes }) }}</span>
              </h2>
              <!-- Level picker (served routines with more than one level, #203) -->
              <div v-if="routine.levels && routine.levels.length > 1" class="arena-levels" role="group" aria-labelledby="arena-level-label">
                <span id="arena-level-label" class="arena-levels__label">{{ $t('Arena_Level') }}</span>
                <button v-for="l in routine.levels" :key="l" type="button" class="arena-levels__btn" :class="{ 'is-on': l === routine.level }" :aria-pressed="l === routine.level ? 'true' : 'false'" @click="setLevel(l)">{{ $t('Arena_Level_' + l) }}</button>
              </div>
              <ol class="arena-moves">
                <li v-for="(m, i) in routine.moves" :key="m.key">
                  <button type="button" class="arena-move" @click="openPlayer(i)">
                    <span class="arena-move__img"><picture><source :srcset="moveArtUrl(m)" media="(prefers-reduced-motion: reduce)" /><img :src="moveLoopUrl(m, 'sm')" :alt="''" loading="lazy" /></picture></span>
                    <b :dir="contentDir" :lang="contentLang">{{ i + 1 }}. {{ m.name }}</b>
                    <span :dir="contentDir" :lang="contentLang">{{ doseLabel(m) }}</span>
                  </button>
                </li>
              </ol>
              <p v-if="routine.safety" class="arena-safety"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> <span :dir="contentDir" :lang="contentLang">{{ routine.safety }}</span></p>
            </section>
            <section v-else-if="isRoutine && ch.routine_id && routineFailed" class="arena-block" role="status">
              <button type="button" class="arena-routine-retry" @click="retryRoutine">
                <i class="fas fa-redo" aria-hidden="true"></i> {{ $t('Arena_Routine_Unavailable') }}
              </button>
            </section>

            <!-- Prizes -->
            <section class="arena-block">
              <h2 class="arena-block__h">{{ $t('Arena_Prizes') }}</h2>
              <div v-if="isRoutine" class="arena-routine-prize">
                <span class="arena-routine-prize__medal" aria-hidden="true"><i class="fas fa-medal"></i></span>
                <div>
                  <p class="arena-routine-prize__main">{{ routinePrizeText }}</p>
                  <p class="arena-routine-prize__why">{{ $t('Arena_Routine_Prize_Why') }}</p>
                </div>
              </div>
              <p v-else class="arena-prizes"><i class="fas fa-trophy" aria-hidden="true"></i> {{ cat.prizes }}</p>
              <!-- Collectible badge(s) this challenge awards -->
              <div v-if="offeredBadges.length && !isRoutine" class="arena-badge-offer">
                <span class="arena-badge-offer__label">{{ $t('Arena_Badge_Award') }}</span>
                <span v-for="b in offeredBadges" :key="b" class="arena-badge">
                  <i class="fas fa-medal" aria-hidden="true"></i> {{ badgeLabel(b) }}
                </span>
              </div>
              <p class="arena-fairplay"><i class="fas fa-shield-alt" aria-hidden="true"></i> {{ isRoutine ? $t('Arena_Routine_Fair_Play') : $t('Arena_Fair_Play') }}</p>
            </section>

            <!-- Standings -->
            <section class="arena-block">
              <h2 class="arena-block__h">
                {{ $t('Arena_Standings') }}
                <span v-if="isRoutine" class="arena-block__sub">· {{ isScheduled ? $t('Arena_Ranked_By_Sessions') : $t('Arena_Ranked_By_Days') }}</span>
              </h2>
              <div v-if="isRoutine && routineRows.length" class="arena-standings-wrap">
                <table class="arena-standings">
                  <thead>
                    <tr>
                      <th class="c-rank">{{ $t('Arena_Rank') }}</th>
                      <th>{{ $t('Arena_Athlete') }}</th>
                      <th class="c-cal">{{ isScheduled ? $t('Arena_Sessions_N', { n: windowCells.length }) : $t('Arena_Last_Days', { n: windowCells.length }) }}</th>
                      <th class="c-score">{{ $t('Arena_Streak') }}</th>
                      <th class="c-score">{{ isScheduled ? $t('Arena_Sessions') : $t('Arena_Days') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="r in routineRows" :key="r.entity" :class="{ 'is-top': r.displayRank <= 3, 'is-me': r.entity === myUsername }">
                      <td class="c-rank">{{ r.displayRank }}</td>
                      <td>
                        {{ r.entity }}<span v-if="r.entity === myUsername"> ({{ $t('Arena_You') }})</span>
                        <span v-for="b in earnedBadgesFor(r.entity)" :key="b" class="arena-badge arena-badge--sm" :title="$t('Arena_Badge_Earned')">
                          <i class="fas fa-medal" aria-hidden="true"></i> {{ badgeLabel(b) }}
                        </span>
                      </td>
                      <td class="c-cal">
                        <span class="mini-cal" aria-hidden="true">
                          <i v-for="c in r.cells" :key="c.day" :class="'is-' + c.state"></i>
                        </span>
                      </td>
                      <td class="c-score"><span v-if="r.streak">🔥 {{ r.streak }}</span><span v-else>–</span></td>
                      <td class="c-score">{{ r.score }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else-if="!isRoutine && rows.length" class="arena-standings-wrap">
                <table class="arena-standings">
                  <thead>
                    <tr>
                      <th class="c-rank">{{ $t('Arena_Rank') }}</th>
                      <th>{{ $t('Arena_Athlete') }}</th>
                      <th class="c-score">{{ $t('Arena_Score') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="r in rows" :key="r.entity" :class="{ 'is-top': r.rank <= 3 }">
                      <td class="c-rank">{{ r.rank }}</td>
                      <td>
                        {{ r.entity }}
                        <span v-for="b in earnedBadgesFor(r.entity)" :key="b" class="arena-badge arena-badge--sm" :title="$t('Arena_Badge_Earned')">
                          <i class="fas fa-medal" aria-hidden="true"></i> {{ b }}
                        </span>
                      </td>
                      <td class="c-score">{{ r.score }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p v-else class="text-muted">{{ $t('Arena_No_Standings') }}</p>
            </section>
          </div>

          <!-- Sidebar: participate -->
          <div class="col-lg-4" :class="{ 'order-1 order-lg-2 mb-4 mb-lg-0': isRoutine }">
            <!-- sticky as one block, so the invite panel never slides under the card -->
            <div class="arena-side">
            <!-- Routine challenge, joined: "Your progress" (design states B-E) -->
            <div v-if="isRoutine && joined" class="arena-participate arena-progress">
              <h2 class="arena-participate__h">{{ $t('Arena_Your_Progress') }}</h2>
              <p class="arena-progress__sub">
                <template v-if="isScheduled && todayIndex > 0">{{ $t('Arena_Progress_Session', { n: todayIndex, total: windowCells.length }) }}</template>
                <template v-else-if="todayIndex > 0">{{ $t('Arena_Progress_Day', { n: todayIndex, total: windowCells.length }) }}</template>
                <template v-else-if="starts">{{ $t('Arena_Progress_Starts', { date: starts }) }}</template>
                <template v-if="myRank"> · {{ $t('Arena_Progress_Rank', { rank: myRank }) }}</template>
              </p>
              <ol class="day-grid" :aria-label="isScheduled ? $t('Arena_Sessions_N', { n: myCells.length }) : $t('Arena_Last_Days', { n: myCells.length })">
                <li v-for="c in myCells" :key="c.day" :class="['is-' + c.state, { 'is-spin': recording && c.state === 'today' }]" :title="c.day">
                  <i v-if="c.state === 'done'" class="fas fa-check" aria-hidden="true"></i>
                  <span v-else-if="c.state === 'missed'">·</span>
                  <span v-else>{{ c.n }}</span>
                </li>
              </ol>
              <div class="progress-stats">
                <div><b>{{ myDaysDone }}</b><span>{{ isScheduled ? $t('Arena_Sessions_Done') : $t('Arena_Days_Done') }}</span></div>
                <div><b>🔥 {{ myStreak }}</b><span>{{ $t('Arena_Streak') }}</span></div>
                <div><b>{{ myDaysLeft }}</b><span>{{ isScheduled ? $t('Arena_Sessions_Left') : (checkedInToday ? $t('Arena_Days_To_Go') : $t('Arena_Days_Left')) }}</span></div>
              </div>

              <!-- a check-in that failed after the session closed must still be reported -->
              <p v-if="checkinFailed && !recording && !checkinOpen" class="arena-checkin-error" role="alert"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> {{ $t('Arena_Checkin_Failed') }}</p>
              <!-- a check-in still confirming keeps its spinner even if the session closes meanwhile -->
              <button v-if="recording" type="button" class="arena-checkin is-recording" disabled>
                <i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i> {{ $t('Arena_Recording') }}
              </button>
              <template v-else-if="checkinOpen">
                <template v-if="checkedInToday">
                  <p class="arena-checkin is-done"><i class="fas fa-check" aria-hidden="true"></i> {{ $t('Arena_Done_Today') }}</p>
                  <p v-if="isScheduled && (!everyDaySchedule || !nextSessionLabel)" class="arena-progress__hint">{{ nextSessionLabel ? $t('Arena_Next_Session', { date: nextSessionLabel }) : $t('Arena_Last_Session_Done') }}</p>
                  <p v-else class="arena-progress__hint">{{ $t('Arena_Next_Checkin', { time: '\u2068' + resetTime + '\u2069' }) }}</p>
                  <!-- optional, only once today's check-in is confirmed; never part of the check-in -->
                  <ArenaCheckinShare v-if="canShareCheckin" :ch="ch" :cells="myCells" :routine="routine" :scheduled="isScheduled" :username="myUsername" :day="todayUtc" />
                </template>
                <template v-else>
                  <p v-if="checkinFailed" class="arena-checkin-error" role="alert"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> {{ $t('Arena_Checkin_Failed') }}</p>
                  <button type="button" class="arena-checkin" :disabled="acting" @click="checkIn">
                    <template v-if="checkinFailed"><i class="fas fa-redo" aria-hidden="true"></i> {{ $t('Arena_Try_Again') }}</template>
                    <template v-else><i class="fas fa-check" aria-hidden="true"></i> {{ $t('Arena_Mark_Today_Done') }}</template>
                  </button>
                  <!-- a missed session can't be made up the next day (a rest day) -->
                  <p v-if="!checkinFailed && isScheduled" class="arena-progress__hint">{{ $t('Arena_Session_Closes', { time: '\u2068' + resetTime + ' (00:00 UTC)\u2069' }) }}</p>
                  <p v-else-if="!checkinFailed" class="arena-progress__hint">{{ $t('Arena_Not_Checked_In', { time: '\u2068' + resetTime + ' (00:00 UTC)\u2069' }) }}</p>
                </template>
              </template>
              <template v-else-if="sessionClosing">
                <p v-if="checkedInToday" class="arena-checkin is-done"><i class="fas fa-check" aria-hidden="true"></i> {{ $t('Arena_Done_Today') }}</p>
                <p class="arena-progress__hint">{{ checkedInToday ? (nextSessionLabel ? $t('Arena_Next_Session', { date: nextSessionLabel }) : $t('Arena_Last_Session_Done')) : $t('Arena_Session_Closed') }}</p>
              </template>
              <p v-else-if="isScheduled && windowOpen" class="arena-progress__hint">{{ nextSessionLabel ? $t('Arena_Rest_Day', { date: nextSessionLabel }) : $t('Arena_No_More_Sessions') }}</p>
              <p v-else class="arena-progress__hint">{{ $t('Arena_Not_Started') }}</p>

              <button v-if="routine" type="button" class="arena-guided" @click="openPlayer(0)">
                <i class="fas fa-play" aria-hidden="true"></i> {{ $t('Arena_Routine_Start') }}
              </button>
              <button v-if="joinable" type="button" class="arena-participate__leave" :disabled="leaveDisabled" @click="leaveChallenge">{{ $t('Arena_Leave') }}</button>
              <p class="arena-participate__note"><i class="fas fa-shield-alt" aria-hidden="true"></i> {{ $t('Arena_Routine_Fair_Play') }}</p>
            </div>

            <div v-else class="arena-participate">
              <h2 class="arena-participate__h">{{ $t('Arena_Participate') }}</h2>
              <p class="arena-participate__p">{{ isRoutine && routine ? (isScheduled && !everyDaySchedule ? $t('Arena_Sessions_Join_Copy', { n: routine.minutes, min: routineMinutes, days: scheduleDaysLabel, sessions: windowCells.length }) : $t('Arena_Routine_Join_Copy', { n: routine.minutes, min: routineMinutes, days: windowCells.length })) : howItWorks }}</p>

              <!-- said before joining; the Hold Strong hero says it next to its own button -->
              <template v-if="!holdStrong">
                <p v-for="n in joinNotes" :key="n" class="arena-participate__terms">{{ n }}</p>
              </template>

              <!-- Already a participant (show even after close; Leave only while joinable) -->
              <template v-if="joined">
                <p class="arena-participate__joined"><i class="fas fa-check-circle" aria-hidden="true"></i> {{ $t('Arena_Joined') }}</p>
                <button v-if="joinable" type="button" class="arena-participate__leave" :disabled="acting" @click="leaveChallenge">{{ $t('Arena_Leave') }}</button>
              </template>

              <!-- Not joined, and the challenge is still open/active -->
              <template v-else-if="joinable">
                <button v-if="isLoggedIn" ref="joinBtn" type="button" class="arena-participate__cta arena-participate__btn" :disabled="acting" @click="joinChallenge">
                  <i class="fas fa-bolt" aria-hidden="true"></i>
                  {{ acting ? joinLabel + '…' : joinLabel }}
                </button>
                <template v-else>
                  <p v-if="invitedBy" class="arena-participate__invited"><i class="fas fa-user-friends" aria-hidden="true"></i> {{ $t('Arena_Invited_By', { user: '\u2068@' + invitedBy + '\u2069' }) }}</p>
                  <!-- free places open right now: a free account is the main way in -->
                  <template v-if="freeOpen">
                    <nuxt-link :to="signupPath" no-prefetch class="arena-participate__cta">
                      {{ $t('Arena_Join_Free') }} <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </nuxt-link>
                    <a href="#" @click.prevent="openLogin" class="arena-participate__signup">{{ $t('Arena_Have_Account') }}</a>
                  </template>
                  <template v-else>
                    <a href="#" @click.prevent="openLogin" class="arena-participate__cta">
                      {{ $t('Arena_Login_To_Join') }} <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </a>
                    <nuxt-link :to="signupPath" no-prefetch class="arena-participate__signup">{{ $t('Arena_Invite_Signup') }}</nuxt-link>
                    <p class="arena-participate__terms">{{ $t('Arena_Signup_Cost') }}</p>
                  </template>
                </template>
              </template>
              <!-- closed & not joined: no CTA, except for an invited visitor, who can still sign up with the referrer -->
              <template v-else-if="invitedBy && !isLoggedIn">
                <p class="arena-participate__invited"><i class="fas fa-user-friends" aria-hidden="true"></i> {{ $t('Arena_Invited_By', { user: '\u2068@' + invitedBy + '\u2069' }) }}</p>
                <nuxt-link :to="signupPath" no-prefetch class="arena-participate__signup">{{ $t('Arena_Invite_Signup') }}</nuxt-link>
              </template>

              <p v-if="actionMsg" class="arena-participate__msg" role="status">{{ actionMsg }}</p>

              <!-- Off-chain AFIT balance for the logged-in athlete. Hidden (not
                   shown as 0) when the lookup fails, so a failed fetch never
                   tells an athlete they hold nothing. -->
              <div v-if="isLoggedIn && afitBalance !== null && !isRoutine" class="arena-merits">
                <span class="arena-merits__label">{{ $t('Arena_Your_Afit') }}</span>
                <span class="arena-merits__value">{{ afitBalance }}</span>
              </div>

              <p class="arena-participate__note"><i class="fas fa-shield-alt" aria-hidden="true"></i> {{ isRoutine ? $t('Arena_Routine_Fair_Play') : $t('Arena_Fair_Play') }}</p>
            </div>

            <!-- "Join me in this challenge": the athlete's referral link to it (#208) -->
            <ArenaInvite v-if="canInvite" :challenge-id="inviteId" :title="ch.title || ''" :username="myUsername" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <ArenaRoutinePlayer v-if="routine && playerOpen" :key="playerStart" :routine="routine" :start-index="playerStart" :can-check-in="joined && checkinOpen && !checkedInToday && !recording" @close="playerOpen = false" @finish="finishPlayer" />

    <LoginModal v-if="showLoginModal" @close="showLoginModal = false" @login-successful="onLoggedIn" />

    <Footer />
  </div>
</template>

<script>
  import { mapGetters } from 'vuex'
  import NavbarBrand from '~/components/NavbarBrand'
  import Footer from '~/components/Footer'
  import LoginModal from '~/components/LoginModal'
  import ArenaRoutinePlayer from '~/components/ArenaRoutinePlayer'
  import { catalogFor, artUrl, formatDuration, formatDate, formatUnit, scoredByLabel, recurrenceKey, metricKey, humanize, seriesIdOf, currentRound, isRoundOver, isSeriesChallenge, isOfficialChallenge } from '~/utils/arenaCatalog'
  import { routineFor, isRoutineChallenge, isScheduledChallenge, isScheduledDay, inSessionCutoff, fromServedRoutine, doseText, routineCells, currentSessionStreak, moveArtUrl, moveLoopUrl, dayCells, dayIndex, currentStreak, sharedRanks, clockLocale, localResetTime, utcDay, streakClock, lastUsefulStart } from '~/utils/arenaRoutine'

  // Check-in confirmation: the tailer indexes irreversible blocks, so poll the
  // status route every few seconds and give up (error state) after about a minute.
  const POLL_MS = 3000
  const POLL_LIMIT_MS = 60000
  import arenaClock from '~/mixins/arenaClock'
  import ArenaCheckinShare from '~/components/ArenaCheckinShare'
  import ArenaSpotlightShare from '~/components/ArenaSpotlightShare'
  import { pendingSpotlightWinner } from '~/utils/arenaSpotlight'
  import ArenaInvite from '~/components/ArenaInvite'
  import ArenaCampaign from '~/components/ArenaCampaign'
  import { campaignFor } from '~/utils/arenaCampaigns'
  import ArenaHoldStrong from '~/components/ArenaHoldStrong'
  import { isHoldStrong, holdStrongCopy } from '~/utils/arenaHoldStrong'
  import { cleanReferrer, cleanPromo, inviteSignupPath, buildInviteUrl, rememberReferrer } from '~/utils/arenaInvite'
  import { fetchSignupOffer } from '~/utils/signupOffer'
  import { countStep } from '~/utils/signupSteps'

  export default {
    mixins: [arenaClock],
    head () {
      const ch = this.ch
      const title = ch ? `${ch.title || ch.id} — The Arena | Actifit.io` : 'The Arena | Actifit.io'
      const desc = ch ? this.tagline : 'A fitness challenge on Actifit.'
      return {
        title,
        meta: [
          { hid: 'description', name: 'description', content: desc },
          { hid: 'ogtitle', property: 'og:title', content: ch ? (ch.title || ch.id) : 'The Arena' },
          { hid: 'ogdescription', property: 'og:description', content: desc },
          { hid: 'ogimage', property: 'og:image', content: 'https://actifit.io' + artUrl(ch) }
        ]
      }
    },
    components: {
      NavbarBrand,
      Footer,
      LoginModal,
      ArenaRoutinePlayer,
      ArenaCheckinShare,
      ArenaSpotlightShare,
      ArenaInvite,
      ArenaCampaign,
      ArenaHoldStrong
    },
    // Fetch server-side so head() emits per-challenge title/description/og:image
    // for crawlers and social shares, and so navigating between challenges always
    // refetches (asyncData re-runs on route change; mounted would not). Standings
    // are reset first so a fetch error can never leak the previous challenge's board.
    async asyncData ({ store, params, error, redirect, route }) {
      store.commit('setArenaStandings', null)
      let notFound = false
      let currentRoundId = null
      let ch = null
      try {
        const res = await store.dispatch('fetchArenaChallenge', params.id)
        ch = res && res.challenge
      } catch (e) {
        store.commit('setArenaChallenge', null)
        // the API said there is no such challenge: answer 404. Any other failure
        // (network, 5xx) keeps the in-page message.
        if (e && e.status === 404 && typeof error === 'function') {
          error({ statusCode: 404, message: 'Challenge not found' })
          return { notFound: true }
        }
        notFound = true
      }
      // Series links: a bare recurring id (no '@date') goes to the series' current
      // round, so links shared once keep working as rounds roll over. A round that
      // is over (cancelled, settled or past its end) links to the current one.
      const isSeriesLink = !String(params.id).includes('@')
      if (isSeriesChallenge(ch) && (isSeriesLink || isRoundOver(ch))) {
        const rounds = await store.dispatch('fetchArenaSeriesRounds', seriesIdOf(ch))
        const cur = currentRound(rounds)
        // the rounds carry the series owner, so a challenge from anyone else (one
        // naming the series as its parent_id) keeps its own page
        const sameOwner = cur && cur.created_by === ch.created_by && cur.origin_tier === ch.origin_tier
        if (sameOwner && cur.id !== ch.id) {
          if (isSeriesLink && typeof redirect === 'function') {
            redirect(302, '/arena/' + cur.id, (route && route.query) || {})
            return { notFound: false, currentRoundId: null }
          }
          if (isRoundOver(ch)) currentRoundId = cur.id
        }
      }
      if (!notFound) {
        // standings are optional — absence is a normal (empty) state
        try {
          await store.dispatch('fetchArenaStandings', params.id)
        } catch (e) {
          store.commit('setArenaStandings', null)
        }
      }
      return { notFound, currentRoundId }
    },
    data () {
      return {
        notFound: false,
        currentRoundId: null, // set when this round is over and the series has a newer one
        acting: false,        // a join/leave broadcast is in flight
        actionMsg: '',        // status line under the CTA
        localJoined: null,    // optimistic override after a join/leave (null = use server state)
        showLoginModal: false, // in-place login modal (opened from the join CTA)
        afitBalance: null,    // off-chain AFIT balance; null = unknown/not fetched
        // Routine challenges (#189)
        checkin: null,        // GET /arena/challenges/:id/checkins/:user payload
        recording: false,     // a check-in is broadcast and we are waiting for the index
        checkinFailed: false, // broadcast rejected or not confirmed in time
        pollTimer: null,
        pollRun: 0,           // bumped to cancel an in-flight poll (navigation/destroy)
        todayKey: null,       // current UTC day; changes once a day, not every second
        playerOpen: false,
        playerStart: 0,
        // Served routine content (#203): GET /arena/routines/:id for ch.routine_id
        servedRoutine: null,
        routineFailed: false,
        routineLevel: null,
        signupOffer: null,    // the bot's answer on free signups; null = not known (never "free")
        // Arena Spotlight (GET /arena/spotlight/:id): the draw for this settled round
        spotlight: null,
        spotlightRun: 0       // bumped to drop a response for a page we left

      }
    },
    computed: {
      ...mapGetters(['arenaChallenge', 'arenaStandings']),
      ...mapGetters('steemconnect', ['user']),
      ch () {
        return this.arenaChallenge && this.arenaChallenge.challenge
      },
      isLoggedIn () {
        return !!(this.user && this.user.account && this.user.account.name)
      },
      myUsername () {
        return this.isLoggedIn ? this.user.account.name : null
      },
      participants () {
        return (this.arenaChallenge && Array.isArray(this.arenaChallenge.participants)) ? this.arenaChallenge.participants : []
      },
      // Server-observed membership: a participant row for me that isn't 'left'.
      serverJoined () {
        if (!this.myUsername) return false
        return this.participants.some(p => p.entity === this.myUsername && p.state !== 'left')
      },
      joined () {
        return this.localJoined === null ? this.serverJoined : this.localJoined
      },
      joinable () {
        return !!(this.ch && ['open', 'active'].includes(this.ch.state))
      },
      campaign () {
        return campaignFor(this.ch)
      },
      holdStrong () {
        return isHoldStrong(this.ch)
      },
      // the campaign block is the way in for newcomers: logged out, challenge still open.
      // Not under the Hold Strong hero, which already has the title and the free signup
      // (it sends the same arena_campaign_cta event, with cta hero_signup / hero_login)
      showCampaign () {
        return !!(this.campaign && !this.isLoggedIn && this.joinable && !this.holdStrong)
      },
      // the id an invite links to: the series for a recurring challenge, so the link
      // still works after this round ends (a bare series id opens its current round
      // and keeps the query); the challenge itself otherwise. A parent_id is followed
      // only for a real round of it or an official challenge: anyone can name one.
      inviteId () {
        const ch = this.ch
        if (!ch) return ''
        const id = String(ch.id)
        const borrowed = ch.parent_id && !id.startsWith(ch.parent_id + '@') && !isOfficialChallenge(ch)
        return isSeriesChallenge(ch) && !borrowed ? seriesIdOf(ch) : id
      },
      // "join me": only an athlete in the challenge, while it can still be joined
      canInvite () {
        return !!(this.isLoggedIn && this.joined && this.joinable && buildInviteUrl(this.inviteId, this.myUsername, 'copy'))
      },
      // the account that shared the link this visitor opened (?referrer=), if well formed
      invitedBy () {
        return cleanReferrer(this.$route && this.$route.query && this.$route.query.referrer)
      },
      // a campaign promo code from an ad's link (?promo=): the free signup is the main way in
      promoCode () {
        return cleanPromo(this.$route && this.$route.query && this.$route.query.promo)
      },
      signupPath () {
        // a link's own code stays on the way to signup even when closed: signup says why
        return inviteSignupPath(this.inviteId, this.invitedBy, this.gaPromo)
      },
      // free signups are open for this visitor right now (asked in loadSignupOffer)
      freeOpen () {
        return !!(this.signupOffer && this.signupOffer.open)
      },
      gaPromo () {
        return this.freeOpen ? this.signupOffer.code : this.promoCode
      },
      // Scheduled challenges, before joining: the last day to start for the badge, and
      // when a session closes for this visitor (local time, so only in the browser).
      joinNotes () {
        if (!this.isScheduled || this.joined || !this.joinable) return []
        const notes = []
        const last = lastUsefulStart(this.ch, this.now || Date.now())
        if (last) notes.push(last.passed ? this.$t('Arena_Start_Too_Late') : this.$t('Arena_Start_By', { date: this.sessionLabel(last.day) }))
        if (this.now) notes.push(this.$t('Arena_Each_Session_Closes', { time: '\u2068' + this.resetTime + ' (00:00 UTC)\u2069' }))
        return notes
      },
      cat () {
        return catalogFor(this.ch)
      },
      tagline () {
        return holdStrongCopy(this.ch, 'Arena_HS_Tagline', this.cat.tagline, (k, l) => this.$t(k, l))
      },
      howItWorks () {
        return holdStrongCopy(this.ch, 'Arena_HS_How', this.cat.howItWorks, (k, l) => this.$t(k, l))
      },
      // "15 minutes" for texts whose noun changes with the number (Arabic)
      routineMinutes () {
        return formatUnit(this.routine.minutes, 'minute', this.$i18n && this.$i18n.locale)
      },
      rows () {
        return (this.arenaStandings && Array.isArray(this.arenaStandings.rows)) ? this.arenaStandings.rows : []
      },
      duration () {
        return formatDuration(this.ch && this.ch.window, this.$i18n && this.$i18n.locale)
      },
      starts () {
        return formatDate(this.ch && this.ch.window && this.ch.window.start, this.$i18n && this.$i18n.locale)
      },
      ends () {
        return formatDate(this.ch && this.ch.window && this.ch.window.end, this.$i18n && this.$i18n.locale, true)
      },
      scoredBy () {
        const key = metricKey(this.ch)
        return key ? this.$t(key) : scoredByLabel(this.ch)
      },
      // Collectible badge(s) this challenge awards its winners, from the challenge's
      // own rewards (a friendly/badge-only challenge carries rewards.badges).
      isRoutine () {
        return isRoutineChallenge(this.ch)
      },
      isScheduled () {
        return isScheduledChallenge(this.ch)
      },
      // A schedule on all seven days (Daily Hops): the copy says "every day" and
      // "next check-in" instead of listing weekdays and naming the next session.
      everyDaySchedule () {
        const days = this.schedule && this.schedule.days
        return Array.isArray(days) && ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].every(d => days.includes(d))
      },
      schedule () {
        return (this.ch && this.ch.schedule) || null
      },
      // Bundled Mobility for the pre-#203 daily challenges; otherwise the routine
      // the bot serves for ch.routine_id (null until it has loaded).
      routine () {
        if (this.ch && this.ch.routine_id) {
          return fromServedRoutine(this.servedRoutine, { level: this.routineLevel, locale: this.$i18n && this.$i18n.locale })
        }
        return routineFor(this.ch)
      },
      // The language the routine text is in: English (LTR) unless translated.
      contentLang () {
        return (this.routine && this.routine.lang) || 'en'
      },
      contentDir () {
        return this.contentLang === 'en' ? 'ltr' : null
      },
      // "Mon, Wed, Fri" in the viewer's language (schedule days are UTC weekdays).
      scheduleDaysLabel () {
        const days = (this.schedule && Array.isArray(this.schedule.days)) ? this.schedule.days : []
        const ref = { sun: 4, mon: 5, tue: 6, wed: 7, thu: 8, fri: 9, sat: 10 } // 1970-01-04 was a Sunday
        const loc = (this.$i18n && this.$i18n.locale) || undefined
        const names = days.filter(d => ref[d]).sort((a, b) => ref[a] - ref[b]).map(d => {
          try { return new Date(Date.UTC(1970, 0, ref[d])).toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' }) } catch (e) { return d }
        })
        try {
          if (typeof Intl !== 'undefined' && Intl.ListFormat) return new Intl.ListFormat(loc, { style: 'long', type: 'conjunction' }).format(names)
        } catch (e) { /* older browser: plain list */ }
        return names.join(', ')
      },
      recurrenceLabel () {
        // Seasonal = the engine's 14-day cadence; say it plainly on routine pages.
        const value = this.cat.recurrence
        if (this.isRoutine && value === 'Seasonal') return this.$t('Arena_Every_2_Weeks')
        const key = recurrenceKey(value)
        return key ? this.$t(key) : value
      },
      joinLabel () {
        return this.isRoutine ? this.$t('Arena_Routine_Join') : this.$t('Arena_Join')
      },
      routinePrizeText () {
        const threshold = Number(this.ch && this.ch.scoring && this.ch.scoring.threshold) || 0
        const badge = this.offeredBadges.length ? this.badgeLabel(this.offeredBadges[0]) : this.$t('Arena_Routine')
        return this.$t(this.isScheduled ? 'Arena_Sessions_Prize' : 'Arena_Routine_Prize', { badge, threshold, days: this.windowCells.length })
      },
      // Day-granular clock for everything routine: it only changes when the UTC
      // day does, so the calendars and standings are not recomputed every second.
      clockMs () {
        const day = this.todayKey || utcDay(this.now || Date.now())
        return Date.parse(day) + 12 * 3600000
      },
      // One cell per UTC day, or per scheduled session on a routine_sessions challenge.
      windowCells () {
        return routineCells(this.ch, [], this.clockMs)
      },
      myCompletedDays () {
        if (this.checkin && Array.isArray(this.checkin.completed_days)) return this.checkin.completed_days
        const p = this.participants.find(x => x.entity === this.myUsername)
        return (p && p.score && Array.isArray(p.score.completed_days)) ? p.score.completed_days : []
      },
      myCells () {
        return routineCells(this.ch, this.myCompletedDays, this.clockMs)
      },
      // Day n of the window; on a scheduled challenge, the session number of the
      // latest session on or before today (0 before the first).
      todayIndex () {
        if (isScheduledChallenge(this.ch)) {
          const today = utcDay(this.clockMs)
          return routineCells(this.ch, [], this.clockMs).filter(c => c.day <= today).length
        }
        return dayIndex(this.ch && this.ch.window, this.clockMs)
      },
      // Derived from the day list, never from a stored flag: a flag fetched before
      // 00:00 UTC would keep saying "done" into the next day.
      checkedInToday () {
        return this.myCompletedDays.includes(utcDay(this.clockMs))
      },
      myDaysDone () {
        return this.myCompletedDays.length
      },
      myStreak () {
        const sClock = streakClock(this.ch && this.ch.window, this.clockMs)
        return isScheduledChallenge(this.ch)
          ? currentSessionStreak(routineCells(this.ch, this.myCompletedDays, this.clockMs), sClock)
          : currentStreak(this.myCompletedDays, sClock)
      },
      // Days still to do: the rest of the window, plus today while it is not done.
      myDaysLeft () {
        return this.myCells.filter(c => c.state === 'future' || c.state === 'today').length
      },
      // Inside the window and the challenge is live.
      windowOpen () {
        const w = this.ch && this.ch.window
        const t = this.now || Date.now() // exact time: a window may start mid-day
        return !!(w && this.joinable && Date.parse(w.start) <= t && t < Date.parse(w.end))
      },
      // Check-ins count only inside the window, and on a scheduled challenge only on
      // a session day (the bot refuses the rest).
      checkinOpen () {
        const w = this.ch && this.ch.window
        const t = this.now || Date.now() // exact time: a window may start mid-day
        const inWindow = !!(w && this.joinable && Date.parse(w.start) <= t && t < Date.parse(w.end))
        if (!inWindow) return false
        if (!isScheduledChallenge(this.ch)) return true
        return isScheduledDay(this.ch.schedule, t) && !inSessionCutoff(t)
      },
      // The last minute of a session day on a scheduled challenge: check-ins are
      // closed (see inSessionCutoff). Daily routines have no cutoff.
      sessionClosing () {
        const t = this.now || Date.now()
        return !!(this.windowOpen && isScheduledChallenge(this.ch) && isScheduledDay(this.ch.schedule, t) && inSessionCutoff(t))
      },
      // The next session after today, in the viewer's language ("Wed, 6 Jan"), or ''.
      nextSessionLabel () {
        const today = utcDay(this.clockMs)
        const next = this.windowCells.find(c => c.day > today)
        return next ? this.sessionLabel(next.day) : ''
      },
      resetTime () {
        return localResetTime(this.clockMs, clockLocale(this.$i18n && this.$i18n.locale))
      },
      // Routine standings from participant scores (days completed, streak, day
      // list). Ties share a rank. My own row uses the live check-in status, which
      // is fresher than the periodically materialized score.
      routineRows () {
        if (!this.isRoutine) return []
        const sClock = streakClock(this.ch.window, this.clockMs)
        const rows = this.participants
          // our own test accounts only show to themselves
          .filter(p => p.state !== 'left' && (!p.internal || p.entity === this.myUsername))
          .map(p => {
            const mine = p.entity === this.myUsername && this.checkin && Array.isArray(this.checkin.completed_days)
            const days = mine ? this.checkin.completed_days : ((p.score && Array.isArray(p.score.completed_days)) ? p.score.completed_days : [])
            const hasDays = mine || (p.score && Array.isArray(p.score.completed_days))
            const score = hasDays ? days.length : (Number(p.score && p.score.verified) || 0)
            const cells = routineCells(this.ch, days, this.clockMs)
            const streak = isScheduledChallenge(this.ch) ? currentSessionStreak(cells, sClock) : currentStreak(days, sClock)
            return { entity: p.entity, score, streak, cells }
          })
          .sort((a, b) => (b.score - a.score) || (a.entity < b.entity ? -1 : 1))
        return sharedRanks(rows)
      },
      myRank () {
        const r = this.routineRows.find(x => x.entity === this.myUsername)
        return r && r.score > 0 ? r.displayRank : null
      },
      // No leaving while a broadcast is in flight or a check-in is being confirmed.
      leaveDisabled () {
        return !!(this.acting || this.recording)
      },
      offeredBadges () {
        const r = this.ch && this.ch.rewards
        return (r && Array.isArray(r.badges)) ? r.badges.filter(b => typeof b === 'string' && b.trim()) : []
      },
      // "Share your check-in" appears only after today's check-in is confirmed
      // (indexed), never while it is still recording or after it failed.
      canShareCheckin () {
        return !!(this.isLoggedIn && this.joined && this.checkedInToday && !this.recording && !this.checkinFailed)
      },
      // A drawn Spotlight winner still waiting for their vote gets the composer.
      showSpotlight () {
        return !!(this.isLoggedIn && this.ch && this.spotlight && pendingSpotlightWinner(this.spotlight, this.myUsername))
      },
      // From the bot's "you've been drawn" notification (?spotlight=1): scroll to it.
      spotlightHint () {
        return !!(this.$route && this.$route.query && this.$route.query.spotlight === '1')
      },
      todayUtc () {
        return utcDay(this.clockMs)
      }
    },
    watch: {
      now (v) {
        const d = utcDay(v || Date.now())
        if (d !== this.todayKey) this.todayKey = d
      },
      // Same-component nav (/arena/A → /arena/B) re-runs asyncData but not data(),
      // so clear the optimistic membership + status so B never shows A's state.
      '$route.params.id' () {
        this.localJoined = null
        this.actionMsg = ''
        this.stopPolling()
        this.checkin = null
        this.recording = false
        this.checkinFailed = false
        this.playerOpen = false
        this.servedRoutine = null
        this.routineFailed = false
        this.routineLevel = null
        this.signupOffer = null
        this.loadSignupOffer()
        this.loadRoutine()
        if (this.isLoggedIn && this.isRoutine) this.loadCheckinStatus()
        this.loadSpotlight()
      }
    },
    beforeDestroy () {
      this.stopPolling()
    },
    async mounted () {
      // an invite's referrer outlives this page: signup falls back to it (#208).
      // Not for someone already logged in: they are not signing up.
      if (!this.isLoggedIn) rememberReferrer(this.invitedBy)
      // Rehydrate the session from localStorage FIRST — this page is a primary
      // deep-link / social-share entry point, so on a fresh load the steemconnect
      // user isn't restored yet (other pages do this in their own mounted). Without
      // it a logged-in visitor would see the logged-out UI. Then fetch their AFIT.
      this.loadRoutine() // public content: don't wait for the session
      this.loadSignupOffer() // before the login below, which never finishes for a logged-out visitor
      try { await this.$store.dispatch('steemconnect/login') } catch (e) { /* not logged in */ }
      if (this.isLoggedIn) this.loadAfitBalance()
      if (this.isLoggedIn && this.isRoutine) this.loadCheckinStatus()
      this.loadSpotlight()
      // back from signup (?join=1): bring the Join button into view; joining stays a tap
      if (this.$route.query.join === '1' && this.isLoggedIn && this.joinable && !this.joined) {
        this.$nextTick(() => {
          const btn = this.$refs.joinBtn
          if (btn && btn.scrollIntoView) btn.scrollIntoView({ behavior: 'smooth', block: 'center' })
          if (btn && btn.focus) btn.focus({ preventScroll: true })
        })
      }
    },
    methods: {
      // Only a settled round can have a Spotlight draw, and only a logged-in winner
      // sees anything, so nothing is fetched otherwise. 404 = no draw for this round.
      async loadSpotlight () {
        const run = ++this.spotlightRun
        this.spotlight = null
        if (!this.isLoggedIn || !this.ch || !['settled', 'archived'].includes(this.ch.state)) return
        let doc = null
        try {
          const res = await fetch(process.env.actiAppUrl + 'arena/spotlight/' + encodeURIComponent(this.ch.id))
          doc = res.ok ? await res.json() : null
        } catch (e) { doc = null }
        if (run !== this.spotlightRun) return
        this.spotlight = doc && doc.round_id === this.ch.id ? doc : null
        if (this.showSpotlight && this.spotlightHint) {
          this.$nextTick(() => {
            const el = this.$refs.spotlight
            if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          })
        }
      },
      // Whether a newcomer can sign up free: a link's own code first, else the code the
      // bot offers for a campaign challenge.
      async loadSignupOffer () {
        const ch = this.ch
        if (this.isLoggedIn || !this.joinable || !(this.promoCode || this.campaign)) return
        const offer = await fetchSignupOffer(this.promoCode ? { code: this.promoCode } : { page: seriesIdOf(ch) })
        // ignore a late answer for a challenge we have navigated away from
        if (!this.ch || this.ch.id !== ch.id) return
        this.signupOffer = offer
        if (offer.open) countStep(offer.code, 'challenge')
      },
      // "Wed, 6 Jan" in the viewer's language, for a UTC session day
      sessionLabel (day) {
        try {
          return new Date(day + 'T00:00:00Z').toLocaleDateString((this.$i18n && this.$i18n.locale) || undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
        } catch (e) { return day }
      },
      artUrl,
      humanize,
      moveArtUrl,
      moveLoopUrl,
      // 'mobility_14d' → 'Mobility 14', 'daily_hops' → 'Daily Hops' (each word capitalised,
      // like the badge names in the challenge copy)
      badgeLabel (b) {
        return String(b || '').replace(/_?(\d+)d$/, ' $1').replace(/_/g, ' ').trim()
          .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
      },
      doseLabel (m) {
        return doseText(m, (k, v) => this.$t(k, v))
      },
      // Routine content served by the bot for ch.routine_id (#203). The level the
      // athlete picked is remembered per routine in this browser.
      async loadRoutine () {
        const ch = this.ch
        if (!ch || !ch.routine_id || !isRoutineChallenge(ch)) return
        const id = ch.routine_id
        try {
          const saved = localStorage.getItem('arena_level_' + id)
          if (saved) this.routineLevel = saved
        } catch (e) { /* storage blocked: default level */ }
        try {
          const res = await fetch(process.env.actiAppUrl + 'arena/routines/' + encodeURIComponent(id))
          if (!res.ok) throw new Error('HTTP ' + res.status)
          const json = await res.json()
          // ignore a late answer for a challenge we have navigated away from
          if (this.ch && this.ch.routine_id === id) { this.servedRoutine = json; this.routineFailed = false }
        } catch (e) {
          if (this.ch && this.ch.routine_id === id) this.routineFailed = true
        }
      },
      retryRoutine () {
        this.routineFailed = false
        this.loadRoutine()
      },
      setLevel (l) {
        this.routineLevel = l
        try { localStorage.setItem('arena_level_' + this.ch.routine_id, l) } catch (e) { /* not remembered */ }
      },
      openPlayer (i) {
        if (!this.routine) return // a served routine still loading (or failed)
        this.playerStart = i || 0
        this.playerOpen = true
      },
      // a Hold Strong card: the guided player at that move
      openMove (key) {
        const i = this.routine ? this.routine.moves.findIndex(m => m.key === key) : -1
        if (i >= 0) this.openPlayer(i)
      },
      finishPlayer () {
        this.playerOpen = false
        this.checkIn()
      },
      // Live check-in status for the signed-in athlete (routine challenges).
      async loadCheckinStatus () {
        if (!this.ch || !this.myUsername) return null
        const challengeId = this.ch.id
        try {
          const url = process.env.actiAppUrl + 'arena/challenges/' + encodeURIComponent(challengeId) +
            '/checkins/' + encodeURIComponent(this.myUsername)
          const res = await fetch(url, { cache: 'no-store' })
          if (!res.ok) return null
          const json = await res.json()
          // ignore a late answer for a challenge we have navigated away from
          if (json && !json.error && this.ch && this.ch.id === challengeId) this.checkin = json
          return json
        } catch (e) {
          return null
        }
      },
      stopPolling () {
        if (this.pollTimer) clearTimeout(this.pollTimer)
        this.pollTimer = null
        this.pollRun++ // an in-flight status request must not re-arm the poll
      },
      // Sign + broadcast today's `checkin` op, then poll the status route until the
      // tailer has indexed it (checked_in_today) or we give up. A repeat on the same
      // UTC day is a no-op on the backend, so "Try again" is always safe.
      async checkIn () {
        if (!this.isLoggedIn) { this.openLogin(); return }
        if (this.recording || this.acting || !this.checkinOpen) return
        this.checkinFailed = false
        const sentAt = Date.now() // before signing: the UTC day the check-in is for
        const ok = await this.broadcastArenaOp('checkin', 'Arena_Checkin_Pending')
        if (!ok) { this.checkinFailed = true; return }
        this.actionMsg = ''
        this.recording = true
        const run = ++this.pollRun
        const challengeId = this.ch.id
        const started = Date.now()
        const tick = async () => {
          const st = await this.loadCheckinStatus()
          // cancelled (navigated away / destroyed / a newer check-in) while in flight
          if (run !== this.pollRun || this._isDestroyed) return
          // Confirmed when the status shows the day the check-in was SENT (or today): a
          // check-in signed seconds before 00:00 UTC is indexed on the next day's poll.
          const days = Array.isArray(st && st.completed_days) ? st.completed_days : []
          if (st && (st.checked_in_today || days.includes(utcDay(sentAt)) || days.includes(utcDay(started)))) {
            this.recording = false
            this.stopPolling()
            // refresh the board in the background; my row already uses live status
            this.$store.dispatch('fetchArenaChallenge', challengeId).catch(() => {})
            return
          }
          if (Date.now() - started >= POLL_LIMIT_MS) {
            this.recording = false
            this.checkinFailed = true
            this.stopPolling()
            return
          }
          this.pollTimer = setTimeout(tick, POLL_MS)
        }
        this.pollTimer = setTimeout(tick, POLL_MS)
      },
      // Off-chain AFIT balance — the same source the create wizard funds from
      // (token_transactions/user_tokens), NOT the retired Merit ledger. On failure
      // we leave it null so the pill hides rather than claiming a balance of 0.
      async loadAfitBalance () {
        try {
          const tokens = await this.$store.dispatch('fetchUserTokensReturn', this.myUsername)
          this.afitBalance = Number.isFinite(Number(tokens)) ? Number(tokens) : null
        } catch (e) {
          this.afitBalance = null
        }
      },
      // Badges a finisher actually earned, recorded on their participant result at
      // settlement (result.reward.badges). Empty until the challenge is settled.
      earnedBadgesFor (entity) {
        const p = this.participants.find(x => x.entity === entity)
        const badges = p && p.result && p.result.reward && p.result.reward.badges
        return Array.isArray(badges) ? badges.filter(b => typeof b === 'string' && b.trim()) : []
      },
      // Open the shared login modal in place (no navigation), so the user lands
      // right back on this challenge logged in — matching how the rest of the app
      // gates login (mirrors the referrals/settings pages' Bootstrap-modal pattern).
      openLogin () {
        // render the modal first (v-if), then show it once it is in the DOM
        this.showLoginModal = true
        this.$nextTick(() => {
          if (typeof $ !== 'undefined' && $ && typeof $.fn.modal === 'function') {
            $('#loginModal').modal('show')
          }
        })
      },
      // Fired by LoginModal on a successful login (SPA — no reload): isLoggedIn
      // flips reactively so the CTA becomes the Join button; also pull the balance.
      onLoggedIn () {
        this.showLoginModal = false
        if (this.isLoggedIn) this.loadAfitBalance()
        if (this.isLoggedIn && this.isRoutine) this.loadCheckinStatus()
        this.loadSpotlight()
      },
      // Chain-first: the client signs + broadcasts the actifit_arena op; the bot's
      // tailer indexes it. We optimistically flip the UI and note that indexing
      // takes a few blocks (a later visit reflects the on-chain truth).
      arenaOp (op) {
        return {
          required_auths: [],
          required_posting_auths: [this.myUsername],
          id: 'actifit_arena',
          json: JSON.stringify({ op, v: 1, challenge_id: this.ch.id })
        }
      },
      async broadcastArenaOp (op, pendingKey) {
        // Keychain session with no Keychain: say so, rather than ask for a typed active key
        if (this.$keychainMissing && this.$keychainMissing()) return false
        this.acting = true
        this.actionMsg = ''
        try {
          const res = await this.$processTrxFunc('custom_json', this.arenaOp(op), false)
          if (res && res.success) {
            this.actionMsg = this.$t(pendingKey || 'Arena_Join_Pending')
            return true
          }
          this.actionMsg = this.$t('Arena_Action_Failed')
          return false
        } catch (e) {
          this.actionMsg = this.$t('Arena_Action_Failed')
          return false
        } finally {
          this.acting = false
        }
      },
      async joinChallenge () {
        if (!this.isLoggedIn || this.acting) return
        if (await this.broadcastArenaOp('join')) {
          this.localJoined = true
          if (this.isRoutine) this.loadCheckinStatus()
        }
      },
      async leaveChallenge () {
        if (!this.isLoggedIn || this.acting || this.recording) return
        if (await this.broadcastArenaOp('leave')) this.localJoined = false
      }
    }
  }
</script>

<style scoped>
  /* less empty space under the navbar on small phones (over pt-5); wider ones can have a
     two-row navbar that would cover the back link */
  @media (max-width: 392px) {
    .arena-page { padding-top: 1.5rem !important; }
  }
  .arena-back {
    display: inline-block;
    margin-bottom: 18px;
    font-weight: 600;
    color: #e31337;
    text-decoration: none;
  }
  .arena-back:hover,
  .arena-back:focus-visible { text-decoration: underline; }
  .arena-back:focus-visible,
  .arena-participate__cta:focus-visible {
    outline: 2px solid #e31337;
    outline-offset: 2px;
  }

  /* Hero */
  /* the "See the routine" link lands below the fixed navbar */
  #arena-routine { scroll-margin-top: 90px; }
  .arena-hero {
    position: relative;
    border-radius: 16px;
    overflow: hidden;
    min-height: 260px;
  }
  .arena-hero__img {
    width: 100%;
    height: 100%;
    max-height: 380px;
    object-fit: cover;
    display: block;
  }
  .arena-hero__overlay {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 26px 26px 22px;
    background: linear-gradient(to top, rgba(20, 16, 22, 0.82) 0%, rgba(20, 16, 22, 0.45) 45%, rgba(20, 16, 22, 0) 100%);
    color: #fff;
  }
  .arena-hero__badges {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .badge-pill {
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 20px;
  }
  .badge-pill.is-type { background: #e31337; color: #fff; }
  .badge-pill.is-recur { background: rgba(255, 255, 255, 0.92); color: #333; }
  .badge-pill.is-state { background: rgba(255, 255, 255, 0.92); color: #444; }
  .badge-pill.is-state.state-open { color: #1a8f4c; }
  .badge-pill.is-state.state-upcoming { color: #2f6fd1; }
  .badge-pill.is-state.state-ending_soon { color: #c25e00; }
  .badge-pill.is-countdown { background: rgba(20, 16, 22, 0.7); color: #fff; text-transform: none; font-variant-numeric: tabular-nums; }
  .badge-pill.is-countdown i { margin-right: 4px; }
  .arena-round-note { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; justify-content: space-between; margin-top: 16px; padding: 12px 16px; border-radius: 10px; background: #fff4e5; color: #6b4300; border: 1px solid #f5d29a; }
  .arena-round-note__link { font-weight: 600; color: #e31337; white-space: nowrap; }
  .arena-hero__title {
    font-size: 2rem;
    font-weight: 800;
    margin: 0 0 6px;
    line-height: 1.15;
    text-wrap: balance;
  }
  .arena-hero__tagline {
    font-size: 1.05rem;
    margin: 0;
    opacity: 0.95;
    max-width: 640px;
  }

  /* Key facts */
  .arena-facts {
    list-style: none;
    padding: 0;
    margin: 0 0 8px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
  }
  .arena-facts li {
    display: flex;
    flex-direction: column;
    gap: 3px;
    background: #faf7f8;
    border: 1px solid #f0e6e9;
    border-radius: 10px;
    padding: 11px 13px;
  }
  .arena-facts__k {
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #8a8a94;
    font-weight: 700;
  }
  .arena-facts__k i { color: #e31337; margin-right: 4px; }
  .arena-facts__v {
    font-size: 0.98rem;
    font-weight: 600;
    color: #2a2f3a;
    display: block;
  }
  /* the first letter only: dates such as "4 de jan. de 2027" keep their own case */
  .arena-facts__v::first-letter { text-transform: uppercase; }

  /* Content blocks */
  .arena-block {
    margin-top: 28px;
  }
  .arena-block__h {
    font-size: 1.15rem;
    font-weight: 700;
    color: #1f2430;
    margin-bottom: 10px;
    padding-bottom: 8px;
    border-bottom: 2px solid #f3e3e7;
  }
  .arena-block p { color: #4a4f5a; line-height: 1.6; }
  .arena-prizes {
    background: #fdf1f3;
    border-radius: 8px;
    padding: 12px 14px;
  }
  .arena-prizes i { color: #e0a100; margin-right: 6px; }
  .arena-fairplay {
    font-size: 0.85rem;
    color: #6b7280;
    margin-top: 8px;
  }
  .arena-fairplay i { color: #1a8f4c; margin-right: 5px; }

  /* Collectible badges */
  .arena-badge-offer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
  }
  .arena-badge-offer__label {
    font-size: 0.85rem;
    font-weight: 600;
    color: #6b7280;
  }
  .arena-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.85rem;
    font-weight: 700;
    color: #8a6d00;
    background: linear-gradient(135deg, #fff5d6, #ffe9a8);
    border: 1px solid #f0d47a;
    border-radius: 999px;
    padding: 4px 11px;
  }
  .arena-badge i { color: #e0a100; }
  .arena-badge--sm {
    font-size: 0.72rem;
    padding: 2px 8px;
    margin-left: 6px;
    vertical-align: middle;
  }

  /* Standings */
  .arena-standings-wrap { overflow-x: auto; }
  .arena-standings {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }
  .arena-standings th, .arena-standings td {
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1px solid #eee;
  }
  .arena-standings th {
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #8a8a94;
  }
  .arena-standings .c-rank { width: 64px; }
  .arena-standings .c-score { text-align: right; font-variant-numeric: tabular-nums; }
  .arena-standings th.c-score { text-align: right; }
  .arena-standings tr.is-top td { font-weight: 700; color: #1f2430; }
  .arena-standings tr.is-top .c-rank { color: #e31337; }

  /* Participate sidebar */
  .arena-participate {
    background: #fff;
    border: 1px solid #f0e6e9;
    border-radius: 14px;
    padding: 20px;
    box-shadow: 0 6px 20px rgba(227, 19, 55, 0.07);
  }
  /* never taller than the window, so the invite panel stays reachable while sticky */
  .arena-side { position: sticky; top: 90px; max-height: calc(100vh - 100px); overflow-y: auto; }
  .arena-participate__h {
    font-size: 1.15rem;
    font-weight: 800;
    color: #1f2430;
    margin: 0 0 8px;
  }
  .arena-participate__p {
    font-size: 0.9rem;
    color: #5c6270;
    line-height: 1.5;
    margin-bottom: 16px;
  }
  .arena-participate__cta {
    display: block;
    text-align: center;
    background: #e31337;
    color: #fff;
    font-weight: 700;
    padding: 12px 16px;
    border-radius: 10px;
    text-decoration: none;
    transition: background 0.16s ease;
  }
  .arena-participate__cta:hover { background: #c00f2d; color: #fff; text-decoration: none; }
  .arena-participate__cta i { margin-left: 4px; }
  /* Join button reuses the CTA look but is a real <button>. */
  .arena-participate__btn {
    width: 100%;
    border: none;
    cursor: pointer;
    font-size: 1rem;
  }
  .arena-participate__btn:disabled { opacity: 0.6; cursor: default; }
  .arena-participate__btn i { margin: 0 6px 0 0; }
  .arena-participate__signup {
    display: block;
    text-align: center;
    margin-top: 10px;
    font-size: 0.85rem;
    font-weight: 600;
    color: #e31337;
    text-decoration: none;
  }
  .arena-participate__signup:hover { text-decoration: underline; }
  .arena-participate__invited { background: #fdecef; color: #b0102b; border-radius: 8px; padding: 8px 10px; font-size: 0.85rem; font-weight: 600; margin: 0 0 10px; }
  .arena-participate__terms { font-size: 0.85rem; line-height: 1.45; margin: 8px 0; }
  .arena-participate__invited i { margin-right: 4px; }
  .arena-participate__joined {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    color: #1a8f4c;
    margin: 0 0 10px;
  }
  .arena-participate__leave {
    display: block;
    width: 100%;
    background: transparent;
    border: 1px solid #d1d5db;
    color: #6b7280;
    font-weight: 600;
    padding: 9px 16px;
    border-radius: 10px;
    cursor: pointer;
    transition: border-color 0.16s ease, color 0.16s ease;
  }
  .arena-participate__leave:hover { border-color: #e31337; color: #e31337; }
  .arena-participate__leave:disabled { opacity: 0.6; cursor: default; }
  .arena-participate__msg {
    font-size: 0.8rem;
    color: #4b5563;
    margin: 12px 0 0;
    line-height: 1.45;
  }
  .arena-merits {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid #eef0f3;
  }
  .arena-merits__label { font-size: 0.85rem; color: #6b7280; font-weight: 600; }
  .arena-merits__value { font-size: 1.35rem; font-weight: 800; color: #111827; font-variant-numeric: tabular-nums; }
  .arena-participate__note {
    font-size: 0.78rem;
    color: #6b7280;
    margin: 14px 0 0;
    line-height: 1.45;
  }
  .arena-participate__note i { color: #1a8f4c; margin-right: 5px; }

  @media (max-width: 991px) {
    .arena-side { position: static; max-height: none; overflow: visible; }
    .arena-participate { margin-top: 24px; }
    .arena-hero__title { font-size: 1.6rem; }
  }

  /* Routine challenges (#189) */
  .badge-pill.is-routine { background: #fff; color: #e31337; }
  .arena-block__sub { font-size: 0.9rem; font-weight: 400; color: #6b7280; }
  .arena-moves {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 12px;
  }
  .arena-move {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 10px 10px 14px;
    background: #fff;
    border: 1px solid #eceef2;
    border-radius: 14px;
    text-align: center;
    color: #1f2430;
  }
  .arena-move:hover { border-color: #e31337; }
  .arena-move:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-move__img { background: #fdecef; border-radius: 10px; width: 100%; display: flex; justify-content: center; padding: 6px 0; margin-bottom: 6px; }
  .arena-move__img img { width: 84px; height: 84px; }
  .arena-move span { color: #6b7280; font-size: 0.88rem; }
  .arena-safety { margin-top: 12px; font-size: 0.92rem; }
  .arena-safety i { color: #c25e00; margin-right: 4px; }
  .arena-routine-retry { border: 0; background: none; color: #e31337; font-weight: 700; padding: 0; text-align: start; }
  .arena-routine-retry:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-levels { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 12px; }
  .arena-levels__label { font-weight: 700; font-size: 0.9rem; margin-right: 4px; }
  .arena-levels__btn { border: 2px solid #e31337; background: #fff; color: #e31337; border-radius: 999px; padding: 4px 14px; font-weight: 700; font-size: 0.88rem; }
  .arena-levels__btn.is-on { background: #e31337; color: #fff; }
  .arena-levels__btn:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-routine-prize { display: flex; gap: 14px; align-items: center; background: #fdecef; border-radius: 14px; padding: 14px 16px; }
  .arena-routine-prize p { margin: 0; }
  .arena-routine-prize__medal { flex: 0 0 48px; height: 48px; border-radius: 50%; background: #e31337; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 1.3rem; }
  .arena-routine-prize__main { font-weight: 700; color: #1f2430 !important; }
  .arena-routine-prize__why { font-size: 0.88rem; }
  .arena-standings .c-cal { white-space: nowrap; }
  .arena-standings tr.is-me td { background: #fdf2f4; }
  .mini-cal { display: inline-flex; gap: 3px; vertical-align: middle; }
  .mini-cal i { width: 9px; height: 9px; border-radius: 2px; background: #eceef2; }
  .mini-cal i.is-done { background: #e31337; }
  .arena-progress__sub { color: #6b7280; margin-bottom: 12px; }
  .day-grid { list-style: none; padding: 0; margin: 0 0 12px; display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .day-grid li { aspect-ratio: 1 / 1; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-size: 0.78rem; border: 1px solid #e3e5ea; color: #6b7280; }
  .day-grid li.is-done { background: #e31337; border-color: #e31337; color: #fff; }
  .day-grid li.is-missed { background: #f3f4f6; border-color: #f3f4f6; }
  .day-grid li.is-today { border: 2px solid #e31337; color: #e31337; font-weight: 700; }
  .day-grid li.is-spin { animation: arena-pulse 1s ease-in-out infinite; }
  @keyframes arena-pulse { 50% { background: #fdecef; } }
  @media (prefers-reduced-motion: reduce) { .day-grid li.is-spin { animation: none; background: #fdecef; } }
  .progress-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
  .progress-stats div { background: #f6f7f9; border-radius: 10px; padding: 8px 10px; }
  .progress-stats b { display: block; font-size: 1.2rem; }
  .progress-stats span { font-size: 0.8rem; color: #6b7280; }
  .arena-checkin { display: block; width: 100%; padding: 12px; border-radius: 10px; border: 0; background: #e31337; color: #fff; font-weight: 700; text-align: center; margin: 0; }
  .arena-checkin:hover:not(:disabled):not(.is-done) { background: #c00f2d; }
  .arena-checkin:disabled { opacity: 0.6; }
  .arena-checkin.is-recording { background: #fdecef; color: #e31337; opacity: 1; }
  .arena-checkin.is-done { background: #e9f7ef; color: #1a8f4c; }
  .arena-checkin:focus-visible, .arena-guided:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-checkin-error { background: #fdecef; color: #b0102b; border-radius: 10px; padding: 10px 12px; font-size: 0.9rem; margin-bottom: 10px; }
  .arena-progress__hint { text-align: center; color: #6b7280; font-size: 0.85rem; margin: 8px 0 0; }
  .arena-guided { display: block; width: 100%; margin-top: 12px; padding: 10px; border-radius: 10px; background: #fff; border: 2px solid #e31337; color: #e31337; font-weight: 700; }
  .arena-guided:hover { background: #fdecef; }
  .arena-progress .arena-participate__leave { margin-top: 8px; }
  /* Dark mode: the site toggles `.dark-mode` on <html> (plugins/dark-mode.js). */
  .dark-mode .arena-back,
  .dark-mode .arena-round-note__link,
  .dark-mode .arena-participate__signup,
  .dark-mode .arena-routine-retry { color: #ff5a6e; }
  .dark-mode .arena-round-note { background: #33260f; color: #f5d29a; border-color: #6b4a14; }
  .dark-mode .arena-facts li { background: #2a2a2a; border-color: #3a3a3a; }
  .dark-mode .arena-facts__k { color: #9ca3af; }
  .dark-mode .arena-facts__v { color: #f3f4f6; }
  .dark-mode .arena-block__h { color: #f3f4f6; border-bottom-color: #3a3a3a; }
  .dark-mode .arena-block p,
  .dark-mode .arena-safety { color: #d1d5db; }
  .dark-mode .arena-block__sub,
  .dark-mode .arena-badge-offer__label { color: #9ca3af; }
  .dark-mode .arena-prizes,
  .dark-mode .arena-routine-prize { background: #3a2228; }
  .dark-mode .arena-routine-prize__main { color: #f3f4f6 !important; }
  .dark-mode .arena-standings th { color: #9ca3af; }
  .dark-mode .arena-standings th,
  .dark-mode .arena-standings td { border-bottom-color: #3a3a3a; }
  .dark-mode .arena-standings td,
  .dark-mode .arena-standings tr.is-top td { color: #e5e7eb; }
  .dark-mode .arena-standings tr.is-top .c-rank { color: #ff5a6e; }
  .dark-mode .arena-standings tr.is-me td { background: #3a2228; }
  .dark-mode .mini-cal i { background: #4b4b4b; }
  .dark-mode .mini-cal i.is-done { background: #e31337; }
  .dark-mode .arena-participate { background: #2a2a2a; border-color: #3a3a3a; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35); }
  .dark-mode .arena-participate__h,
  .dark-mode .arena-merits__value { color: #f3f4f6; }
  .dark-mode .arena-participate__p,
  .dark-mode .arena-participate__msg { color: #d1d5db; }
  .dark-mode .arena-participate__note,
  .dark-mode .arena-merits__label,
  .dark-mode .arena-progress__sub,
  .dark-mode .arena-progress__hint { color: #9ca3af; }
  .dark-mode .arena-merits { border-top-color: #3a3a3a; }
  .dark-mode .arena-participate__joined { color: #4ade80; }
  .dark-mode .arena-participate__leave { border-color: #4b4b4b; color: #d1d5db; }
  .dark-mode .arena-participate__leave:hover { border-color: #ff5a6e; color: #ff5a6e; }
  .dark-mode .arena-participate__invited { background: #3a2228; color: #ffb3bf; }
  .dark-mode .day-grid li { border-color: #4b4b4b; color: #d1d5db; }
  .dark-mode .day-grid li.is-done { background: #e31337; border-color: #e31337; color: #fff; }
  .dark-mode .day-grid li.is-missed { background: #333; border-color: #333; }
  .dark-mode .day-grid li.is-today { border-color: #ff5a6e; color: #ff5a6e; }
  .dark-mode .progress-stats div { background: #333; }
  .dark-mode .progress-stats b { color: #f3f4f6; }
  .dark-mode .progress-stats span { color: #9ca3af; }
  .dark-mode .arena-checkin.is-recording { background: #3a2228; color: #ff5a6e; }
  .dark-mode .arena-checkin.is-done { background: #16301f; color: #4ade80; }
  .dark-mode .arena-checkin-error { background: #3a2228; color: #ffb3bf; }
  .dark-mode .arena-guided { background: transparent; border-color: #ff5a6e; color: #ff5a6e; }
  .dark-mode .arena-guided:hover { background: #3a2228; }
  .dark-mode .arena-move { background: #2a2a2a; border-color: #3a3a3a; color: #f3f4f6; }
  .dark-mode .arena-move:hover { border-color: #ff5a6e; }
  .dark-mode .arena-move span { color: #9ca3af; }
  .dark-mode .arena-levels__label { color: #f3f4f6; }
  .dark-mode .arena-levels__btn { background: transparent; border-color: #ff5a6e; color: #ff5a6e; }
  .dark-mode .arena-levels__btn.is-on { background: #e31337; border-color: #e31337; color: #fff; }
  @keyframes arena-pulse-dark { 50% { background: #3a2228; } }
  .dark-mode .day-grid li.is-spin { animation-name: arena-pulse-dark; }
  @media (prefers-reduced-motion: reduce) { .dark-mode .day-grid li.is-spin { background: #3a2228; } }
</style>
