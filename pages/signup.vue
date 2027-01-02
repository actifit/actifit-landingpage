<template>
  <div>
    <NavbarBrand />

    <section class="intro" id="content">
      <div class="container pt-5 mt-5 pb-5">

        <!-- Hero -->
        <div class="signup-hero text-center mb-4" v-if="simpleForm && accountCreated">
          <h1 class="signup-headline">{{ $t('signup.free_ready').replace('_NAME_', '@' + quote.fields.new_account) }}</h1>
          <p class="signup-sub">{{ $t('signup.save_intro') }}</p>
        </div>
        <div class="signup-hero text-center mb-4" v-else>
          <!-- a free link (?promo=): free only once the server says it works right now -->
          <h1 class="signup-headline">{{ checkingLink ? $t('create_account') : $t(freeSignup ? 'signup.free_headline' : 'signup.headline') }}</h1>
          <p class="signup-sub">{{ checkingLink ? $t('signup.free_checking') : $t(freeSignup ? 'signup.free_sub' : 'signup.hero_sub') }}</p>
          <p class="signup-social-proof"><i class="fas fa-users text-brand mr-1"></i>{{ $t('signup.social_proof') }}</p>
        </div>

        <!-- Kill switch (utils/sessionActions.js): say so up front, before anyone sends a payment -->
        <div v-if="!signupAvailable" class="alert alert-warning text-center mb-4" role="alert">{{ $t('signup_unavailable') }}</div>

        <!-- the free link they opened gives no free account now: say why, and what one costs -->
        <div v-if="linkClosedText" class="alert alert-warning text-center mb-4" role="alert">{{ linkClosedText }} {{ $t('signup.free_closed_cost') }}</div>

        <!-- Step indicator -->
        <div class="signup-step-indicator mb-5">
          <template v-for="(label, n) in stepLabels">
            <div v-if="n" :key="'line' + n" class="signup-step-line"></div>
            <div :key="n" class="signup-step" :class="{ active: currentStep === n + 1, done: currentStep > n + 1 }">
              <div class="signup-step-circle">
                <i v-if="currentStep > n + 1" class="fas fa-check"></i>
                <span v-else>{{ n + 1 }}</span>
              </div>
              <small class="mt-1">{{ label }}</small>
            </div>
          </template>
        </div>

        <div class="row">

          <!-- Main form column -->
          <div class="col-12 col-md-7">

            <!-- Step 1: Account Details card -->
            <!-- hidden, not removed, once a free account exists: the saved file reads the password from it -->
            <div class="card signup-section-card mb-4" v-show="!(simpleForm && accountCreated)">
              <div class="card-header signup-card-header">
                <span class="signup-step-badge mr-2">1</span>
                <strong>{{ $t('signup.step1') }}</strong>
              </div>
              <div class="card-body">

                <div class="form-group mb-3">
                  <label for="account-username">{{ $t('Pick_Username') }}</label>
                  <input class="form-control form-control-lg" ref="account-username" id="account-username" :readonly="!!quote || quoting"
                    autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off"
                    @input="handleUsername($event.target.value.toLowerCase())" />
                  <p class="text-brand mt-1 mb-0" v-if="username_invalid"><b>{{ username_invalid }}</b></p>
                  <p class="text-brand mt-1 mb-0" v-if="username_exists"><b>{{ username_exists }}</b></p>
                </div>

                <div class="form-group mb-3">
                  <label for="account-password">{{ $t(simpleForm ? 'signup.your_password' : 'Your_Password') }}</label>
                  <input class="form-control form-control-lg" id="account-password" ref="account-password" :readonly="simpleForm || !!quote || quoting"
                    v-on:change="genPrivKey" />
                  <!-- a free link: the password made here is used as it is, and saved after the account exists -->
                  <p class="signup-muted mt-1 mb-0" v-if="simpleForm">{{ $t('signup.password_made') }}</p>
                  <template v-else>
                  <p class="signup-muted mt-1 mb-1">
                    <i class="fas fa-exclamation-triangle text-warning mr-1"></i>{{ $t('signup.keys_warning') }}
                  </p>
                  <button v-on:click="setPasswordVal" :disabled="!!quote || quoting" class="btn btn-brand btn-sm mr-2">{{ $t('Regenerate') }}</button>
                  <button v-on:click="copyContent" data-targetEl="account-password" class="btn btn-brand btn-sm">{{ $t('Copy_Password') }}</button>
                  </template>
                </div>

                <div class="form-group mb-3" v-if="!simpleForm">
                  <label for="account-password-confirm">{{ $t('confirm_password_copy') }}</label>
                  <input class="form-control form-control-lg" id="account-password-confirm" ref="account-password-confirm" :readonly="!!quote || quoting" />
                </div>

                <div class="form-group mb-3" v-if="!simpleForm">
                  <label for="posting-key">{{ $t('your_posting_key') }}</label>
                  <div class="input-group">
                    <input class="form-control form-control-lg" id="posting-key" readonly ref="posting-key" :value="privatePostKey" />
                    <div class="input-group-append">
                      <button v-on:click="copyContent" data-targetEl="posting-key" class="btn btn-brand">{{ $t('Copy_Posting_Key') }}</button>
                    </div>
                  </div>
                  <p class="signup-muted mt-1 mb-0"><i>{{ $t('posting_key_precaution') }}</i></p>
                </div>

                <div class="form-group mb-0">
                  <label for="account-email">{{ $t('email_optional') }}</label>
                  <input class="form-control form-control-lg" id="account-email" ref="account-email" v-model="email" :readonly="!!quote || quoting" />
                </div>

              </div>
            </div>

            <!-- Step 2: Activate card -->
            <div class="card signup-section-card mb-4">
              <div class="card-header signup-card-header" v-if="!simpleForm">
                <span class="signup-step-badge mr-2">2</span>
                <strong>{{ $t('signup.step2') }}</strong>
              </div>
              <div class="card-body">
                <div class="alert alert-warning py-2" role="alert" v-if="recaptchaUnavailable">{{ $t('captcha_unavailable') }}</div>

                <!-- Fee explanation micro-card (not for a free link) -->
                <div class="card signup-fee-card mb-3" v-if="showFee">
                  <div class="card-body py-3">
                    <h6 class="card-title mb-2 text-brand">{{ $t('signup.fee_card_title') }}</h6>
                    <ul class="mb-2 pl-4">
                      <li>{{ $t('signup.fee_card_item1') }}</li>
                      <li>{{ $t('signup.fee_card_item2') }}</li>
                      <li>{{ $t('signup.fee_card_item3') }}</li>
                    </ul>
                    <p class="signup-muted mb-2">{{ $t('signup.fee_card_footer') }}</p>
                    <a class="signup-collapse-toggle" data-toggle="collapse" href="#whyFeeCollapse" role="button"
                      aria-expanded="false" aria-controls="whyFeeCollapse">
                      <i class="fas fa-question-circle mr-1"></i>{{ $t('signup.why_fee_toggle') }}
                    </a>
                    <div class="collapse mt-2" id="whyFeeCollapse">
                      <div class="signup-why-fee-content py-2 px-3">
                        <strong class="d-block mb-1">{{ $t('signup.why_fee_title') }}</strong>
                        <p class="signup-muted mb-0">{{ $t('signup.why_fee_body') }}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div v-if="!signupAvailable" class="alert alert-warning mb-0" role="alert">{{ $t('signup_unavailable') }}</div>

                <!-- Payment address / memo / amount and the confirm buttons: only while signup works,
                     so nobody is told where to send funds that cannot be processed. The keys are made
                     in this browser; only the public keys go to the server, which answers with the
                     amount and a memo bound to these exact details (actifit-bot signup_with_keys.js). -->
                <template v-if="signupAvailable">
                <!-- Promo code toggle (a working free link needs no choice) -->
                <div class="form-group mb-3" v-if="showFee">
                  <div class="custom-control custom-checkbox">
                    <input type="checkbox" class="custom-control-input" id="promo-code-chkbx" v-model="promo_code_chkbx" :disabled="!!quote || quoting">
                    <label class="custom-control-label font-weight-normal" for="promo-code-chkbx">{{ $t('promo_code') }}</label>
                  </div>
                </div>

                <div v-if="promo_code_chkbx" v-show="showFee" class="form-group mb-3">
                  <label for="promo-code-val">{{ $t('promo_code') }}</label>
                  <input type="text" class="form-control form-control-lg" id="promo-code-val" ref="promo-code-val"
                    v-model="promo_code_val" :readonly="!!quote || quoting" />
                </div>

                <div v-else>
                  <div class="form-group mb-3">
                    <label for="invested-crypto">{{ $t('choose_cryto') }}</label>
                    <select v-model="transferType" id="invested-crypto" name="invested-crypto" :disabled="!!quote || quoting"
                      class="form-control form-control-lg" style="max-width:160px">
                      <option value="HIVE">{{ $t('HIVE') }}</option>
                      <option value="HBD">{{ $t('HBD') }}</option>
                    </select>
                  </div>

                  <!-- Shown only once the server has quoted these exact details -->
                  <div v-if="quote && quote.amount && !accountCreated && !ageRestricted">
                    <div class="alert alert-warning small">
                      <p class="mb-2">{{ $t('swk_keys_first') }}</p>
                      <button class="btn btn-brand btn-sm" @click="generateAndDownloadFile">
                        <i class="fas fa-download mr-1"></i>{{ $t('signup.download_keys_backup') }}
                      </button>
                    </div>

                    <p class="mb-3">{{ $t('swk_send_exactly').replace('_AMOUNT_', quote.amount).replace('_CUR_', quote.currency) }}</p>

                    <div class="form-group mb-3">
                      <label for="invested-amount">{{ quote.currency }}</label>
                      <div class="input-group">
                        <input class="form-control form-control-lg" id="invested-amount" ref="invested-amount" readonly :value="quote.amount" />
                        <div class="input-group-append">
                          <button v-on:click="copyContent" data-targetEl="invested-amount" class="btn btn-brand">{{ $t('copy_amount') }}</button>
                        </div>
                      </div>
                    </div>

                    <div class="form-group mb-3">
                      <label for="actifit-address">{{ $t('Address') }}</label>
                      <div class="input-group">
                        <input class="form-control form-control-lg" id="actifit-address" ref="actifit-address" readonly :value="quote.account" />
                        <div class="input-group-append">
                          <button v-on:click="copyContent" data-targetEl="actifit-address" class="btn btn-brand">{{ $t('Copy_Address') }}</button>
                        </div>
                      </div>
                    </div>

                    <div class="form-group mb-3">
                      <label for="actifit-memo">{{ $t('Memo') }}</label>
                      <div class="input-group">
                        <input class="form-control form-control-lg" id="actifit-memo" ref="actifit-memo" readonly :value="quote.memo" />
                        <div class="input-group-append">
                          <button v-on:click="copyContent" data-targetEl="actifit-memo" class="btn btn-brand">{{ $t('Copy_Memo') }}</button>
                        </div>
                      </div>
                    </div>

                    <div class="form-group mb-3" v-if="quote.afit_reward > 0">
                      <label for="matching-afit">{{ $t('matching_rew_afit') }}</label>
                      <input class="form-control form-control-lg" id="matching-afit" readonly :value="quote.afit_reward" />
                    </div>

                    <p class="signup-muted mb-3">{{ $t('send_process_verf') }}</p>
                  </div>
                </div>

                <p class="signup-muted mb-3" v-if="promo_code_chkbx && !ageRestricted && (!simpleForm || checkingFunds)">{{ $t('send_process_promo_verf') }}</p>

                <!-- a free link: the key and one save button, then the way on. Also when it is unclear whether
                     the account was made: these keys would be the only way in -->
                <div v-if="simpleForm && (accountCreated || createUnclear)" id="keys-block" class="mb-3">
                  <p class="mb-1">{{ $t('signup.your_key') }}</p>
                  <div class="alert alert-warning small"><strong class="d-block" id="new-account-key">{{ privatePostKey }}</strong></div>
                  <button type="button" class="btn btn-lg w-100 mb-3" :class="keysSaved ? 'btn-outline-secondary' : 'btn-brand'" id="save-key" @click="saveKeys">
                    <i class="fas fa-download mr-1"></i>{{ $t('signup.save_button') }}
                  </button>
                  <div v-if="keysSaved" role="status">
                    <p>{{ $t('signup.saved_' + keysSaved) }}</p>
                    <!-- a browser can drop a download without a word, so the page never takes it for granted -->
                    <div v-if="!keysSafe">
                      <textarea class="form-control mb-3" id="keys-text" rows="6" readonly :value="keysText()"></textarea>
                      <button v-if="keysSaved === 'file'" type="button" class="btn btn-outline-secondary w-100 mb-3" id="copy-key" @click="copyKeys">
                        <i class="fas fa-copy mr-1"></i>{{ $t('signup.copy_instead') }}
                      </button>
                      <button type="button" class="btn btn-brand btn-lg w-100" id="have-key" @click="markKeysSafe">{{ $t('signup.have_key') }}</button>
                    </div>
                  </div>
                  <div v-if="accountCreated && keysSafe">
                    <button v-if="returnPath" type="button" class="btn btn-brand btn-lg w-100" id="signup-continue"
                      :disabled="login_in_progress" @click="continueToChallenge">
                      <i class="fas fa-trophy mr-1"></i>{{ $t('Arena_Invite_Back') }}
                      <i class="fas fa-spin fa-spinner ml-1" v-if="login_in_progress"></i>
                    </button>
                    <nuxt-link v-if="!returnPath || error_proceeding" :to="loginPath" class="d-block text-center mt-2">{{ $t('Login') }}</nuxt-link>
                    <div v-html="$t('signup.signup_completion')" class="text-center mt-4"></div>
                  </div>
                </div>

                <div class="alert alert-danger py-2" v-if="captcha_invalid">{{ captcha_invalid }}</div>
                <div class="alert alert-danger py-2" v-if="error_proceeding">{{ error_msg }}</div>
                <!-- refused as under 18: where to write if that is a mistake (or a payment was sent) -->
                <p class="small" v-if="ageRestricted" v-html="$t('age_restricted_support')"></p>
                <!-- the memo identifies a payment already sent: kept as a plain reference for support (no address or amount) -->
                <p class="small" v-if="ageRestricted && quote && quote.memo">{{ $t('Memo') }}: <code>{{ quote.memo }}</code></p>

                <!-- refused as under 18: nothing to retry -->
                <div class="text-center" v-if="!ageRestricted">
                  <button v-on:click="getQuote" :disabled="quoting" class="btn btn-brand btn-lg w-100" v-if="!promo_code_chkbx && !quote">
                    {{ $t('swk_continue') }}
                  </button>
                  <button v-on:click="checkFunds" :disabled="checkingFunds" class="btn btn-brand btn-lg w-100" v-else-if="!promo_code_chkbx && !accountCreated">
                    {{ $t('Steem_sent') }}
                  </button>
                  <button v-on:click="checkFunds" :disabled="checkingFunds || quoting || checkingLink" class="btn btn-brand btn-lg w-100" v-else-if="!accountCreated">
                    {{ $t('create_account') }}
                  </button>
                  <a href="#" class="d-inline-block mt-2 small" v-if="quote && !paymentSent && !checkingFunds && !accountCreated" @click.prevent="editDetails">{{ $t('swk_edit_details') }}</a>
                </div>

                <!-- Process status -->
                <div v-if="processStarted" class="text-center text-brand mt-3">
                  <div id="checking_funds" v-if="checkingFunds">
                    <i class="fas fa-spin fa-spinner"></i>
                    <span v-if="!promo_code_chkbx"> {{ $t('swk_waiting') }}</span>
                  </div>
                  <div id="account_creation" v-if="resultReturned && !(simpleForm && accountCreated)">
                    <div v-if="accountCreated" class="text-left mt-3">
                      <div class="alert alert-success">
                        <i class="fas fa-check-circle mr-1"></i><strong>{{ $t('account_created_success') }}</strong>
                        {{ $t('post_account_creation_notice') }}
                      </div>
                      <p class="mb-1">{{ $t('posting_key_notice') }}</p>
                      <div class="alert alert-warning small">
                        <strong class="d-block">{{ privatePostKey }}</strong>
                      </div>
                      <p class="signup-muted">{{ $t('copy_safe_location') }}</p>
                      <p class="signup-muted">{{ $t('delegation_received') }}</p>
                      <button class="btn btn-brand btn-lg w-100 mb-3" @click="generateAndDownloadFile">
                        <i class="fas fa-download mr-1"></i>{{ $t('signup.download_keys_backup') }}
                      </button>
                      <div v-html="$t('signup.signup_completion')" class="text-center"></div>
                      <!-- invited to a challenge: back to it, logged in with the new posting key, once
                           the keys are saved (a click, never automatic) -->
                      <button v-if="returnPath" type="button" class="btn btn-brand btn-lg w-100 mt-3"
                        :disabled="login_in_progress" @click="continueToChallenge">
                        <i class="fas fa-trophy mr-1"></i>{{ $t('Arena_Invite_Back') }}
                        <i class="fas fa-spin fa-spinner ml-1" v-if="login_in_progress"></i>
                      </button>
                      <p v-if="returnPath && error_proceeding" class="text-brand small text-center mt-2 mb-0" role="alert">{{ error_msg }}</p>
                      <nuxt-link v-if="returnPath && error_proceeding" :to="loginPath" class="d-block text-center mt-1">{{ $t('Login') }}</nuxt-link>
                    </div>
                    <div v-else>
                      <div class="alert alert-danger mt-3 text-left" v-html="$t('error_account_creation')"></div>
                    </div>
                  </div>
                </div>
                </template>

              </div>
            </div>

            <!-- Login CTA -->
            <div class="signup-login-cta mb-4">
              <a :href="loginPath" class="signup-login-link">{{ $t('signup.login_cta') }} &rarr;</a>
            </div>

          </div>

          <!-- Sidebar column -->
          <div class="col-12 col-md-5 d-none d-md-block">
            <div class="signup-sidebar pl-3">

              <!-- Hive education card -->
              <div class="card signup-section-card mb-4">
                <div class="card-body">
                  <a class="signup-collapse-toggle d-flex align-items-center" data-toggle="collapse"
                    href="#hiveEducationCollapse" role="button" aria-expanded="false" aria-controls="hiveEducationCollapse">
                    <i class="fas fa-info-circle text-brand mr-2"></i>
                    <span>{{ $t('signup.hive_toggle') }}</span>
                  </a>
                  <div class="collapse mt-3" id="hiveEducationCollapse">
                    <h6 class="text-brand">{{ $t('signup.hive_title') }}</h6>
                    <p class="small mb-0">{{ $t('signup.hive_body') }}</p>
                  </div>
                </div>
              </div>

              <!-- FAQ accordion -->
              <div class="card signup-section-card mb-4">
                <div class="card-body pb-2">
                  <h6 class="text-brand mb-3">{{ $t('signup.faq_title') }}</h6>

                  <div v-if="showFee" class="mb-2">
                    <a class="signup-faq-toggle d-block" data-toggle="collapse" href="#faqItem1" role="button"
                      aria-expanded="false">
                      {{ $t('signup.faq_q1') }}
                    </a>
                    <div class="collapse" id="faqItem1">
                      <p class="signup-faq-answer mt-1 mb-2">{{ $t('signup.faq_a1') }}</p>
                    </div>
                  </div>

                  <div v-if="showFee" class="mb-2">
                    <a class="signup-faq-toggle d-block" data-toggle="collapse" href="#faqItem2" role="button"
                      aria-expanded="false">
                      {{ $t('signup.faq_q2') }}
                    </a>
                    <div class="collapse" id="faqItem2">
                      <p class="signup-faq-answer mt-1 mb-2">{{ $t('signup.faq_a2') }}</p>
                    </div>
                  </div>

                  <div class="mb-2">
                    <a class="signup-faq-toggle d-block" data-toggle="collapse" href="#faqItem3" role="button"
                      aria-expanded="false">
                      {{ $t('signup.faq_q3') }}
                    </a>
                    <div class="collapse" id="faqItem3">
                      <p class="signup-faq-answer mt-1 mb-2">{{ $t('signup.faq_a3') }}</p>
                    </div>
                  </div>

                </div>
              </div>

            </div>
          </div>

        </div>

        <!-- Mobile: Hive education + FAQ below the form -->
        <div class="d-block d-md-none">
          <div class="card signup-section-card mb-4">
            <div class="card-body">
              <a class="signup-collapse-toggle d-flex align-items-center" data-toggle="collapse"
                href="#hiveEducationCollapseMobile" role="button" aria-expanded="false">
                <i class="fas fa-info-circle text-brand mr-2"></i>
                <span>{{ $t('signup.hive_toggle') }}</span>
              </a>
              <div class="collapse mt-3" id="hiveEducationCollapseMobile">
                <h6 class="text-brand">{{ $t('signup.hive_title') }}</h6>
                <p class="small mb-0">{{ $t('signup.hive_body') }}</p>
              </div>
            </div>
          </div>

          <div class="card signup-section-card mb-4">
            <div class="card-body pb-2">
              <h6 class="text-brand mb-3">{{ $t('signup.faq_title') }}</h6>
              <div v-if="showFee" class="mb-2">
                <a class="signup-faq-toggle d-block" data-toggle="collapse" href="#faqItem1Mobile" role="button">{{ $t('signup.faq_q1') }}</a>
                <div class="collapse" id="faqItem1Mobile"><p class="signup-faq-answer mt-1 mb-2">{{ $t('signup.faq_a1') }}</p></div>
              </div>
              <div v-if="showFee" class="mb-2">
                <a class="signup-faq-toggle d-block" data-toggle="collapse" href="#faqItem2Mobile" role="button">{{ $t('signup.faq_q2') }}</a>
                <div class="collapse" id="faqItem2Mobile"><p class="signup-faq-answer mt-1 mb-2">{{ $t('signup.faq_a2') }}</p></div>
              </div>
              <div class="mb-2">
                <a class="signup-faq-toggle d-block" data-toggle="collapse" href="#faqItem3Mobile" role="button">{{ $t('signup.faq_q3') }}</a>
                <div class="collapse" id="faqItem3Mobile"><p class="signup-faq-answer mt-1 mb-2">{{ $t('signup.faq_a3') }}</p></div>
              </div>
            </div>
          </div>
        </div>

      </div>
    </section>

    <Footer />
  </div>
</template>

<script>
import NavbarBrand from '~/components/NavbarBrand'
import Footer from '~/components/Footer'
import hive from '@hiveio/hive-js'
import { VueReCaptcha } from 'vue-recaptcha-v3'
import { mapGetters } from 'vuex'
import Vue from 'vue'
import { SIGNUP_AVAILABLE } from '~/utils/sessionActions'
import { AGE_RESTRICTED } from '~/utils/ageRestriction'
import { generatePassword } from '~/utils/generatePassword'
import { arenaReturnPath, rememberedReferrer, forgetReferrer, cleanPromo } from '~/utils/arenaInvite'
import { fetchSignupOffer } from '~/utils/signupOffer'
import { countStep, stopStep } from '~/utils/signupSteps'
import { saveText, downloadText, copyText } from '~/utils/saveText'
import { Signature, hash } from '@hiveio/hive-js/lib/auth/ecc'
import signedChallengeLogin from '~/mixins/signedChallengeLogin'
import { metaBrowserIds, hasConsent } from '~/plugins/metaPixel'

// Signup is the only page that loads reCAPTCHA v3 (login dropped it in 1.14.32), and
// it needs a token per account created, so the registration lives here and must stay
// at module level: deferring Vue.use to mounted() once broke token verification
// (see 1.12.1). The token goes to the bot's /verifyLoginCaptcha below.
//
// autoHideBadge: when the script cannot reach Google - a fingerprint-blocking browser,
// or a blocked request - the badge shows Google's own "Could not connect to the
// reCAPTCHA service". Hiding the badge is permitted provided the required attribution
// is shown instead - NewFooterDesign.vue shows it on this page.
Vue.use(VueReCaptcha, { siteKey: process.env.captchaV3Key, loaderOptions: { autoHideBadge: true } })

const KEY_ROLES = ['owner', 'active', 'posting', 'memo']
const KEYS_FILE = 'actifitkeys.txt'

//how long the page keeps checking for a payment after "I've sent payment"
const PAYMENT_WAIT_MS = 20 * 60 * 1000
const PROMO_WAIT_MS = 60 * 1000
//the first login of a brand new account is retried once, after this
const LOGIN_RETRY_MS = 3000

//reasons a link's free signup is closed (bot /app/signupOffer, and a refused submit)
const LINK_CLOSED = {
  paused: 'swk_promo_paused',
  promo_paused: 'swk_promo_paused',
  closed: 'swk_promo_closed',
  daily_limit: 'swk_promo_daily_limit',
  promo_daily_limit: 'swk_promo_daily_limit',
  network_limit: 'swk_promo_network', //a daily, a total or a wrong-code limit: the server doesn't say which
  promo_ip_limit: 'swk_promo_ip_limit',
  promo_ip_total: 'swk_promo_ip_total',
}

export default {
  head() {
    return {
      title: `Signup Page - Actifit.io`,
      meta: [
        { hid: 'description', name: 'description', content: `Create your Actifit account and start earning crypto for staying active. Sign up in seconds and get a 100 AFIT welcome bonus.` },
        { hid: 'ogdescription', property: 'og:description', content: `Create your Actifit account and start earning crypto for staying active. Sign up in seconds and get a 100 AFIT welcome bonus.` },
        { hid: 'ogtitle', property: 'og:title', content: 'Signup Page - Actifit.io' }
      ]
    }
  },
  components: {
    NavbarBrand,
    Footer,
  },
  // logs the new account in with the posting key made here, to go back to the challenge
  mixins: [signedChallengeLogin],
  data() {
    const linkPromo = cleanPromo(this.$route && this.$route.query && this.$route.query.promo);
    return {
      signupAvailable: SIGNUP_AVAILABLE,
      checkingFunds: false,
      processStarted: false,
      resultReturned: false,
      accountCreated: false,
      transferType: 'HIVE',//default option
      //the server's answer for the current details: { fields, memo, amount, currency, account, afit_reward }
      quote: null,
      quoting: false,
      referrer: '',
      paymentWaitUntil: 0,
      //set by "I've sent payment": from then on the details must not change (the memo would)
      paymentSent: false,
      pollTimer: null,
      username_exists: '',
      username_invalid: '',
      captcha_invalid: '',
      //the campaign code the steps of this visit are counted under (utils/signupSteps.js)
      stepCode: '',
      captchaRefusals: 0,
      //how the new account's keys were saved (utils/saveText.js), '' until then
      keysSaved: '',
      //copied, or the visitor said they have them: only then may the page be left without asking
      keysSafe: false,
      //a free signup whose answer never came: the account may exist, so the same details are sent again
      createUnclear: false,
      //an earlier answer for these details got lost or was a passing problem: the account may exist
      maybeCreated: false,
      privatePostKey: '',
      privateActiveKey: '',
      privateOwnerKey: '',
      privateMemoKey: '',
      error_proceeding: '',
      error_msg: '',
      //the API refused this signup as under 18 (utils/ageRestriction.js): the form stops here
      ageRestricted: false,
      //reCAPTCHA could not load (blocked by the browser, an extension or the network)
      recaptchaUnavailable: false,
      email: '',
      //a link's code (?promo=) is set from the first render, so the payment choice never shows for it
      promo_code_chkbx: !!linkPromo,
      promo_code_val: linkPromo,
      //what the server says about the link's code (utils/signupOffer.js); '' without a link
      linkOffer: linkPromo ? 'checking' : '',
      reg: /^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,24}))$/,
      usernameCheckTimer: null,
      //signedChallengeLogin: logging the new account in to go back to the challenge
      login_in_progress: false,
      keep_loggedin_val: false
    }
  },
  computed: {
    textualTitle() {
      return this.$t('signup.headline');
    },
    //a campaign link's short form: name, password, optional email; the key comes after the account
    simpleForm() {
      return !this.showFee;
    },
    //an account that exists, or may be being made, with keys that are only on this page
    keysAtRisk() {
      return this.simpleForm && !this.keysSafe && (this.accountCreated || !!(this.quote && this.paymentSent));
    },
    stepLabels() {
      return this.simpleForm ? [this.$t('signup.step1'), this.$t('signup.step_save')]
        : [this.$t('signup.step1'), this.$t('signup.step2'), this.$t('signup.step3')];
    },
    currentStep() {
      if (this.simpleForm) return this.accountCreated ? 2 : 1;
      if (this.accountCreated) return 3;
      if (this.processStarted || this.quote) return 2;
      return 1;
    },
    //opened from a free link (an ad's ?promo=) that works right now: the page leads with the
    //free account, not the fee
    freeSignup() {
      return this.linkOffer === 'open';
    },
    checkingLink() {
      return this.linkOffer === 'checking';
    },
    showFee() {
      return !this.freeSignup && !this.checkingLink;
    },
    //why the link's free signup is closed, or '' (also for a code the server doesn't describe)
    linkClosedText() {
      const key = LINK_CLOSED[this.linkOffer];
      return key ? this.$t(key) : '';
    },
    //the challenge an Arena invite came from (?redirect=/arena/<id>); nothing else is honoured
    returnPath() {
      return arenaReturnPath(this.$route.query.redirect);
    },
    loginPath() {
      return this.returnPath ? '/login?redirect=' + encodeURIComponent(this.returnPath) : '/login';
    }
  },
  watch: {
    keysAtRisk(atRisk) {
      if (atRisk) window.addEventListener('beforeunload', this.warnUnsaved);
      else window.removeEventListener('beforeunload', this.warnUnsaved);
    }
  },
  beforeRouteLeave(to, from, next) {
    next(!this.keysAtRisk || window.confirm(this.$t('signup.leave_unsaved')) ? undefined : false);
  },
  beforeDestroy() {
    clearTimeout(this.pollTimer);
    window.removeEventListener('beforeunload', this.warnUnsaved);
  },
  async mounted() {
    if (this.checkingLink) this.checkLinkPromo();

    //warn before the user sends a payment that signup cannot confirm
    this.$recaptchaLoaded().catch(() => { this.recaptchaUnavailable = true })

    //rely on HIVE node
    let properNode = process.env.hiveApiNode;


    //hive.config.set('rebranded_api', true)
    //hive.broadcast.updateOperations()
    hive.config.set('alternative_api_endpoints', process.env.altHiveNodes);

    hive.api.setOptions({ url: properNode });

    //a referral link with a malformed name is ignored rather than blocking signup
    //no referrer on the link: the last Arena invite this browser opened (kept 30 days)
    const referrer = String(this.$route.query.referrer || rememberedReferrer() || '').trim().toLowerCase();
    if (referrer && hive.utils.validateAccountName(referrer) == null) this.referrer = referrer;

    //the amount, memo and AFIT reward now come from the server's quote, not from prices read here
    this.setPasswordVal();

    // login
    await this.$store.dispatch('steemconnect/login')
    this.$store.dispatch('fetchUserTokens')
    this.$store.dispatch('fetchTransactions')
    this.$store.dispatch('fetchUserRank')
    this.$store.dispatch('fetchReferrals')


  },
  methods: {
    warnUnsaved(event) {
      event.preventDefault();
      event.returnValue = '';
    },
    async saveKeys() {
      this.keysSaved = await saveText(this.keysText(), KEYS_FILE);
      if (this.keysSaved === 'copied') this.markKeysSafe();
      else this.showNext('have-key');
    },
    async copyKeys() {
      this.keysSaved = (await copyText(this.keysText())) ? 'copied' : 'manual';
      if (this.keysSaved === 'copied') this.markKeysSafe();
    },
    markKeysSafe() {
      this.keysSafe = true;
      this.countStep('saved');
      this.showNext('signup-continue');
    },
    //on a small phone the next button can start below the screen or behind the cookie notice
    async showNext(id) {
      await this.$nextTick();
      const el = document.getElementById(id);
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    countStep(step) {
      countStep(this.stepCode, step);
    },
    generateAndDownloadFile() {
      downloadText(this.keysText(), KEYS_FILE);
    },
    keysText() {
      let content = 'Please keep this file secure and confidential, as it holds information about your private account.';
      content += '\nUsername:' + (this.quote ? this.quote.fields.new_account : this.$refs['account-username'].value.trim().toLowerCase());
      content += '\n# ' + this.$t('Posting_key_desc');
      content += '\nPrivate Posting Key:' + this.privatePostKey;
      content += '\n# ' + this.$t('Active_key_desc');
      content += '\nPrivate Active Key:' + this.privateActiveKey;
      content += '\n# ' + this.$t('Owner_key_desc');
      content += '\nPrivate Owner Key:' + this.privateOwnerKey;
      content += '\n# ' + this.$t('Memo_key_desc');
      content += '\nPrivate Memo Key:' + this.privateMemoKey;
      content += '\n# Below is the main password for the account';
      content += '\nMaster Password:' + this.$refs["account-password"].value;
      //what is needed to finish this signup if the page closes after paying
      if (this.quote && !this.simpleForm) {
        content += '\n# Signup payment';
        if (this.quote.amount) content += '\nAmount:' + this.quote.amount + ' ' + this.quote.currency + '\nSend to:' + this.quote.account;
        content += '\nMemo:' + this.quote.memo;
        if (this.quote.fields.email) content += '\nEmail:' + this.quote.fields.email;
        if (this.quote.fields.referrer) content += '\nReferrer:' + this.quote.fields.referrer;
        if (this.quote.fields.promo_code) content += '\nPromo code:' + this.quote.fields.promo_code;
      }

      return content;
    },
    checkUserNameAv(val) {
      return hive.api.getAccountsAsync([val]).then((result) => {
        //a late answer: the name changed, or the request that creates it is already under way
        if (this.quote || this.quoting || this.$refs['account-username'].value.trim().toLowerCase() !== val) return;
        if (result.length > 0) this.username_exists = this.$t('signup.name_taken');
        else this.countStep('name');
      }).catch(() => {}); //the server checks the name again before quoting
    },
    handleUsername(val) {
      this.username_invalid = '';
      this.username_exists = '';

      // Immediate: scam pattern (no network, runs on every keystroke)
      const scamPattern = /^uid|^uid[^a-zA-Z0-9]|^\d{10}$|\d{10}/i;
      if (scamPattern.test(val)) {
        this.username_invalid = this.$t('invalid_username');
        clearTimeout(this.usernameCheckTimer);
        return;
      }

      // Immediate: format check via Hive validator (synchronous, no network)
      if (val.length > 0) {
        const formatError = hive.utils.validateAccountName(val);
        if (formatError !== null) {
          this.username_invalid = formatError;
          clearTimeout(this.usernameCheckTimer);
          return;
        }
      }

      // Debounce: availability check (network) + key derivation (CPU)
      clearTimeout(this.usernameCheckTimer);
      if (!val) return;
      this.usernameCheckTimer = setTimeout(async () => {
        await this.checkUserNameAv(val);
        this.genPrivKey();
      }, 500);
    },
    genPrivKey() {
      const keys = hive.auth.getPrivateKeys(this.$refs["account-username"].value.trim().toLowerCase(), this.$refs["account-password"].value, KEY_ROLES);
      this.privatePostKey = keys.posting;
      this.privateActiveKey = keys.active;
      this.privateOwnerKey = keys.owner;
      this.privateMemoKey = keys.memo;
    },
    setPasswordVal() {
      this.$refs["account-password"].value = this.generatePassword(4);
      this.genPrivKey();
    },
    generatePassword,
    copyContent(event) {
      var copyText = this.$refs[event.currentTarget.getAttribute('data-targetEl')];
      copyText.select();
      document.execCommand("copy");
      return;
    },
    //Local checks before anything is sent. Returns true when the form is ready.
    formReady() {
      const name = this.$refs["account-username"].value;
      if (this.username_exists || this.username_invalid || name == '') {
        return this.showSignupError('invalid_username');
      }
      if (this.isEmailValid() != '') return this.showSignupError('invalid_email');
      //make sure user copied and pasted password
      //(the short form has nothing to confirm: its password is made here and saved afterwards)
      if (!this.simpleForm && this.$refs["account-password-confirm"].value != this.$refs["account-password"].value) {
        this.error_proceeding = true;
        this.error_msg = this.$t('copy_password_confirm');
        return false;
      }
      return true;
    },
    //What the server binds the memo to. Only the PUBLIC keys leave this page.
    signupFields() {
      const new_account = this.$refs["account-username"].value.trim().toLowerCase();
      const keys = hive.auth.getPrivateKeys(new_account, this.$refs["account-password"].value, KEY_ROLES);
      //the backup file and the screen must hold the private halves of exactly the keys sent
      this.privatePostKey = keys.posting;
      this.privateActiveKey = keys.active;
      this.privateOwnerKey = keys.owner;
      this.privateMemoKey = keys.memo;
      const fields = { new_account, sent_cur: this.transferType };
      for (const role of KEY_ROLES) fields['keys[' + role + ']'] = keys[role + 'Pubkey'];
      if (this.referrer && this.referrer !== new_account) fields.referrer = this.referrer;
      const email = String(this.email || '').trim();
      if (email) fields.email = email;
      const promo = String(this.promo_code_val || '').trim();
      if (this.promo_code_chkbx && promo) fields.promo_code = promo;
      return fields;
    },
    //Form-encoded, so the browser sends it straight to the API without a CORS preflight.
    async postSignup(route, fields) {
      const res = await fetch(process.env.actiAppUrl + 'app/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString(),
      });
      try {
        return await res.json();
      } catch (err) {
        return { reason: 'server_error', retryable: true };
      }
    },
    //does the link's free signup work right now? (submit checks everything again)
    async checkLinkPromo() {
      const offer = await fetchSignupOffer({ code: this.promo_code_val });
      if (this._isDestroyed || !this.checkingLink) return;
      if (LINK_CLOSED[offer.reason]) {
        countStep(this.promo_code_val, 'stop_limit');
        this.closeLink(offer.reason);
        return;
      }
      this.linkOffer = offer.reason;
      if (offer.open) {
        this.stepCode = offer.code;
        this.countStep('form');
      }
    },
    //the link gives no free account: back to the normal paid form, with the reason on top
    closeLink(reason) {
      this.linkOffer = reason;
      this.stepCode = ''; //what follows is a paid signup, not the campaign's
      this.promo_code_chkbx = false;
      this.promo_code_val = '';
    },
    showSignupError(reason) {
      const msg = {
        signup_disabled: 'swk_paused',
        username_taken: 'choose_proper_username',
        invalid_username: 'choose_proper_username',
        invalid_email: 'invalid_email_format',
        promo_invalid: 'swk_promo_invalid',
        captcha_required: 'swk_captcha_failed',
        captcha_failed: 'swk_captcha_failed',
        captcha_unavailable: 'swk_try_again',
        promo_ip_limit: 'swk_promo_ip_limit',
        promo_daily_limit: 'swk_promo_daily_limit',
        promo_paused: 'swk_promo_paused',
        promo_ip_total: 'swk_promo_ip_total',
        rate_limited: 'swk_rate_limited',
        payment_insufficient: 'swk_underpaid',
        payment_pending: 'swk_not_seen_yet',
        [AGE_RESTRICTED]: 'age_restricted_notice',
      }[reason] || 'swk_try_again';
      if (reason === AGE_RESTRICTED) this.ageRestricted = true;
      this.countStep(stopStep(reason));
      const captchaRefused = reason === 'captcha_required' || reason === 'captcha_failed';
      if (captchaRefused) this.captchaRefusals++;
      //the page must stop promising a free account the server has just refused
      if (this.linkOffer && this.promo_code_chkbx) {
        if (LINK_CLOSED[reason]) this.closeLink(reason);
        //used up or ended since the page opened
        else if (reason === 'promo_invalid' && this.linkOffer === 'open') this.closeLink('closed');
        //the free way may stay shut for this visitor (a captcha refusal: after a second one): show the
        //promo box again, so they can pay instead
        else if (reason === 'promo_invalid' || (captchaRefused && this.captchaRefusals > 1)) this.linkOffer = 'unknown';
      }
      this.error_proceeding = true;
      this.error_msg = this.$t(msg);
      return false;
    },
    clearErrors() {
      this.captcha_invalid = '';
      this.error_proceeding = false;
      this.error_msg = '';
    },
    //Step 1 -> 2: get the amount and the memo for these exact details. Returns true on success.
    async getQuote() {
      if (!this.signupAvailable || this.quoting || this.checkingFunds) return false;
      this.clearErrors();
      if (!this.formReady()) return false;
      //a ticked promo box with no code would otherwise be quoted as a paid signup
      if (this.promo_code_chkbx && !String(this.promo_code_val || '').trim()) return this.showSignupError('promo_invalid');
      this.countStep('submit');
      this.quoting = true;
      try {
        //advisory only: the API routes do not check the token; their own rate limits do the work
        if (!(await this.passSignupCaptcha())) {
          this.countStep('stop_captcha');
          return false;
        }
        let fields = this.signupFields();
        let out = await this.postSignup('signupQuote', fields);
        if (out.reason === 'invalid_referrer' && fields.referrer) {
          //the referral link names an account that does not exist: sign up without it
          this.referrer = '';
          fields = this.signupFields();
          out = await this.postSignup('signupQuote', fields);
        }
        const amount = out.amounts && out.amounts[fields.sent_cur];
        if (out.reason !== 'quoted' || !out.memo || !!fields.promo_code !== this.promo_code_chkbx
          || (!fields.promo_code && !(amount && out.signup_account))) {
          if (out.reason === 'quoted') return this.showSignupError('server_error');
          if (out.reason === 'username_taken') this.username_exists = this.$t('choose_proper_username');
          return this.showSignupError(out.reason);
        }
        this.quote = {
          fields, memo: out.memo, amount: amount || '', currency: fields.sent_cur,
          account: out.signup_account || '', afit_reward: out.afit_reward || 0,
        };
        return true;
      } catch (err) {
        return this.showSignupError('server_error');
      } finally {
        this.quoting = false;
      }
    },
    //Back to step 1: only safe before paying, since the memo belongs to the old details.
    editDetails() {
      if (this.checkingFunds) return;
      this.quote = null;
      this.processStarted = false;
      this.resultReturned = false;
      this.clearErrors();
    },
    //"I've sent payment" (paid) or "Create Account" (promo): ask the server to create the account.
    async checkFunds() {
      //never ask the server to create an account while signup is switched off
      if (!this.signupAvailable) return;
      //one request at a time: a double click must not send two
      if (this.checkingFunds || this.quoting) return;
      this.clearErrors();
      //a promo signup has no payment step: quote and submit in one click
      if (!this.quote && !(this.promo_code_chkbx && (await this.getQuote()))) return;
      this.checkingFunds = true;
      this.username_exists = '';
      this.processStarted = true;
      this.resultReturned = false;
      this.paymentSent = true;
      //a free signup has no payment to wait for: a minute of retries, then say so
      this.paymentWaitUntil = Date.now() + (this.promo_code_chkbx ? PROMO_WAIT_MS : PAYMENT_WAIT_MS);
      await this.submitSignup();
    },
    async submitSignup() {
      if (this._isDestroyed || !this.quote) return;
      let out;
      try {
        const body = Object.assign({}, this.quote.fields, { memo: this.quote.memo });
        //a promo (free) signup is checked against reCAPTCHA by the server: a token is single use,
        //so each submit gets a fresh one
        if (body.promo_code) {
          body.captcha_token = await this.freshCaptchaToken();
          //the server sends its Meta event only for a visitor who accepted cookies; Meta's
          //browser ids (set only after consent) let it match the browser event
          if (hasConsent()) Object.assign(body, { meta_consent: '1' }, metaBrowserIds(document.cookie));
        }
        if (this._isDestroyed) return;
        out = await this.postSignup('signupWithKeys', body);
      } catch (err) {
        out = { reason: 'server_error', retryable: true };
      }
      if (this._isDestroyed) return;
      if (out.accountCreated) {
        forgetReferrer();
        this.checkingFunds = false;
        this.accountCreated = true;
        this.createUnclear = false;
        this.maybeCreated = false;
        this.resultReturned = true;
        this.countStep('created');
        return;
      }
      //payment not seen yet, or a passing server problem: check again shortly
      const wait = Number(out.retry_after) > 0 ? Number(out.retry_after) : 10;
      const passing = !!out.retryable && wait <= 60 && out.reason !== 'captcha_unavailable';
      if (passing) this.maybeCreated = true;
      if (out.retryable && wait <= 60 && Date.now() + wait * 1000 < this.paymentWaitUntil) {
        this.pollTimer = setTimeout(() => this.submitSignup(), wait * 1000);
        return;
      }
      this.checkingFunds = false;
      //by what was submitted too: the box can change meanwhile, and showSignupError may untick it (closeLink)
      const free = this.promo_code_chkbx || !!this.quote.fields.promo_code;
      //no clear answer to a free signup in time: the account may have been made. Keep the same details,
      //so the next click asks about the same account (the server then answers "already created").
      //A refusal after such an answer does not prove otherwise: the keys stay until the visitor has them
      this.createUnclear = free && (passing
        || (this.maybeCreated && this.simpleForm && !this.keysSafe && out.reason !== AGE_RESTRICTED));
      if (this.createUnclear && this.simpleForm) {
        //not showSignupError: it may close the link, and the keys with it
        this.countStep(stopStep(out.reason));
        this.error_proceeding = true;
        this.error_msg = this.$t('signup.create_unclear');
        this.showNext('save-key');
        return;
      }
      //switched off after a paid user may have paid: "don't send any payment" would be wrong there
      this.showSignupError(out.reason === 'signup_disabled' && !free ? 'payment_pending' : out.reason);
      if (this.createUnclear) return;
      //a final failure after paying needs support (refund): show how to reach them
      //a wrong promo code frees these details on the server: let the user fix the code
      //a promo signup that fails for good paid nothing: unlock the form so the user can change it
      //a free signup that stops here (refused, or a limit an hour or a day away) paid nothing either
      if (out.reason === 'promo_invalid' || free) {
        this.quote = null;
        this.paymentSent = false;
        //other details mean other keys: what was saved is not theirs
        this.keysSaved = '';
        this.keysSafe = false;
        this.maybeCreated = false;
      }
      else if (!out.retryable && !this.ageRestricted) this.resultReturned = true;
    },
    //A new reCAPTCHA v3 token for the server to check, or '' (the server then refuses a promo signup).
    async freshCaptchaToken() {
      if (typeof this.$recaptcha !== 'function') return '';
      let timer;
      try {
        const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(''), 15000); });
        return (await Promise.race([this.$recaptcha('signup'), timeout])) || '';
      } catch (err) {
        return '';
      } finally {
        clearTimeout(timer);
      }
    },
    waitBeforeRetry() {
      return new Promise((resolve) => setTimeout(resolve, LOGIN_RETRY_MS));
    },
    //Back to the challenge the visitor came from, logged in with the posting key made on this page
    //(it never leaves the browser: only a signature of the server's challenge is sent).
    async continueToChallenge() {
      if (this.login_in_progress || !this.returnPath || !this.privatePostKey) return;
      this.countStep('continue');
      this.error_proceeding = false;
      this.error_msg = '';
      this.login_in_progress = true;
      const postingKey = this.privatePostKey;
      const login = () => this.signedChallengeLogin(this.quote.fields.new_account, 'posting', (message) =>
        Signature.signBufferSha256(hash.sha256(message), postingKey).toHex());
      const ok = (json) => !!(json && json.success && json.token && json.userdata);
      let json = await login();
      //an account made seconds ago may not have reached every node yet: one more try, quietly
      if (!ok(json)) {
        this.error_proceeding = false;
        this.error_msg = '';
        this.login_in_progress = true;
        await this.waitBeforeRetry();
        if (this._isDestroyed) return;
        json = await login();
      }
      if (this._isDestroyed) return;
      if (!ok(json)) {
        //a connection or service problem keeps its own message; a refused login is the new account settling
        const own = this.error_msg && this.error_msg !== this.$t('login_error') ? this.error_msg : '';
        this.failLogin(own || this.$t('signup_account_settling'));
        return;
      }
      this.startPostingSession(json, postingKey);
      this.login_in_progress = false;
      this.$router.push(this.returnPath + '?join=1');
    },
    //Gets a reCAPTCHA v3 token and has the server check it. Returns true when signup may go on.
    async passSignupCaptcha() {
      const unavailable = () => {
        this.recaptchaUnavailable = true;
        this.error_proceeding = true;
        this.error_msg = this.$t('captcha_unavailable');
        return false;
      };
      //the plugin only defines $recaptcha once Google's script has loaded
      if (typeof this.$recaptcha !== 'function') return unavailable();
      let token;
      let timer;
      try {
        //a dropped request to Google can leave this pending forever
        const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), 15000); });
        token = await Promise.race([this.$recaptcha('signup'), timeout]);
      } catch (err) {
        return unavailable();
      } finally {
        clearTimeout(timer);
      }
      if (!token) return unavailable();

      let outcome;
      try {
        const res = await fetch(process.env.actiAppUrl + 'verifyLoginCaptcha?token=' + encodeURIComponent(token));
        outcome = await res.json();
      } catch (err) {
        //our server did not answer; the quote request will report that itself
        return true;
      }
      if (outcome && outcome.success) return true;
      //stop only when the token itself was bad (expired, reused or not ours): a new click
      //gets a new token. Other answers (our server cannot reach Google, a broken secret or
      //site key) are not the user's fault and retrying would not help.
      const reason = String((outcome && outcome.reason) || '');
      if (!/timeout-or-duplicate|invalid-input-response/.test(reason)) return true;
      this.error_proceeding = true;
      this.error_msg = this.$t('captcha_invalid');
      return false;
    },
    isEmailValid: function () {
      return (this.email == "") ? "" : (this.reg.test(this.email)) ? '' : 'has-error';
    }
  },
}
</script>

<style scoped>
/* Hero */
.signup-headline {
  font-size: 2rem;
  font-weight: 700;
}
.signup-sub {
  font-size: 1.05rem;
  color: var(--text-color);
  opacity: 0.75;
}
.signup-social-proof {
  font-size: 0.9rem;
  color: var(--text-color);
  opacity: 0.65;
}

/* Step indicator */
.signup-step-indicator {
  display: flex;
  align-items: flex-start;
  justify-content: center;
}
.signup-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 80px;
}
.signup-step-circle {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 2px solid rgba(128,128,128,0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  color: var(--text-color);
  background: var(--background-color);
  opacity: 0.6;
  transition: all 0.2s;
}
.signup-step.active .signup-step-circle,
.signup-step.done .signup-step-circle {
  opacity: 1;
}
.signup-step.active .signup-step-circle {
  background: #ff112d;
  border-color: #ff112d;
  color: #fff;
}
.signup-step.done .signup-step-circle {
  background: #28a745;
  border-color: #28a745;
  color: #fff;
}
.signup-step small {
  font-size: 0.75rem;
  color: var(--text-color);
  opacity: 0.65;
  margin-top: 4px;
  text-align: center;
}
.signup-step.active small {
  color: #ff112d;
  opacity: 1;
  font-weight: 600;
}
.signup-step.done small {
  opacity: 1;
}
.signup-step-line {
  flex: 1;
  height: 2px;
  background: rgba(128,128,128,0.3);
  margin-top: 19px;
  max-width: 80px;
}

/* Cards */
.signup-section-card {
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.07);
}
.signup-card-header {
  background: var(--background-color-2);
  color: var(--text-color);
  border-bottom: 1px solid rgba(128,128,128,0.2);
  display: flex;
  align-items: center;
  padding: 0.75rem 1.25rem;
}
.signup-step-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #ff112d;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 700;
}

/* Fee card */
.signup-fee-card {
  border-left: 4px solid #ff112d;
}
.signup-fee-card .card-body {
  padding: 1rem 1.25rem;
}

/* Why-fee collapse content */
.signup-why-fee-content {
  background: var(--background-color-2);
  border: 1px solid rgba(128,128,128,0.2);
  border-radius: 4px;
  color: var(--text-color);
}

/* Muted text helper (replaces text-muted which is hardcoded gray) */
.signup-muted {
  font-size: 0.875rem;
  color: var(--text-color);
  opacity: 0.65;
}

/* Collapse toggles */
.signup-collapse-toggle {
  color: #ff112d;
  font-size: 0.9rem;
  cursor: pointer;
  text-decoration: none;
}
.signup-collapse-toggle:hover {
  text-decoration: underline;
  color: #c9000f;
}

/* FAQ */
.signup-faq-toggle {
  color: var(--text-color);
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  border-bottom: 1px dashed rgba(128,128,128,0.4);
  padding-bottom: 4px;
  display: block;
}
.signup-faq-toggle:hover {
  color: #ff112d;
  text-decoration: none;
}
.signup-faq-answer {
  font-size: 0.875rem;
  color: var(--text-color);
  opacity: 0.75;
}

/* Login CTA */
.signup-login-cta {
  text-align: center;
}
.signup-login-link {
  color: var(--text-color);
  opacity: 0.65;
  text-decoration: none;
}
.signup-login-link:hover {
  color: #ff112d;
  opacity: 1;
  text-decoration: underline;
}

/* Form inputs — adapt to dark mode */
.form-control {
  background-color: var(--background-color-2);
  color: var(--text-color);
  border-color: rgba(128,128,128,0.35);
}
.form-control:focus {
  background-color: var(--background-color-2);
  color: var(--text-color);
  border-color: #ff112d;
  box-shadow: 0 0 0 0.2rem rgba(255,17,45,0.2);
}
.form-control[readonly] {
  background-color: var(--background-color-1);
  opacity: 0.85;
}

/* ID-level overrides */
#account-username {
  text-transform: lowercase;
}
#account_creation {
  word-wrap: break-word;
}
</style>
