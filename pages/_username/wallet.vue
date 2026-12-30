<template>
  <div>
    <NavbarBrand @user-switched="refreshAllWalletData" />

    <!-- The account does not exist on the selected chain (most Hive accounts made since
         2020 have no Blurt account): say so instead of an empty or stale wallet. -->
    <div class="container wallet-page wallet-shell pt-5 mt-5 pb-5" v-if="noAccountOnChain">
      <div class="alert alert-warning wallet-no-account" role="status">
        <span>{{ $t('wallet_no_account_on_chain').replace('_USER_', () => walletUserName).replace('_CHAIN_', () => chainLabel(noAccountOnChain)) }}</span>
        <button type="button" class="btn btn-brand btn-sm" v-on:click="switchWalletToHive">{{ $t('switch_to_hive') }}</button>
      </div>
    </div>
    <!-- A chain switch could not read the account: the one held is the previous chain's, so
         its balances and the forms' max amounts would be wrong. Hide them until it is re-read. -->
    <div class="container wallet-page wallet-shell pt-5 mt-5 pb-5" v-else-if="accountStale">
      <div class="alert alert-warning wallet-no-account" role="status">
        <span>{{ $t('wallet_account_stale').replace('_USER_', () => walletUserName).replace('_CHAIN_', () => chainLabel(cur_bchain)) }}</span>
        <button type="button" class="btn btn-brand btn-sm" v-on:click="fetchUserData()">{{ $t('afit_balance_retry') }}</button>
      </div>
    </div>
    <div class="container wallet-page wallet-shell pt-5 mt-5 pb-5" v-else-if="user || displayUser">

      <!-- account balance -->
      <div class="text-center">
        <div class="mb-4" v-if="displayUser">
          <ListHeadingSection :username="displayUser" :textualDisplay="textualDisplayTitle" />
        </div>
        <div class="mb-4" v-else-if="user">
          <ListHeadingSection :username="user.account.name" :textualDisplay="textualTitle" />

        </div>
        <!--<div>
			  <a href="/walletV1"><i>New Wallet Layout. Click to switch back to old version</i></a>
		  </div>-->

        <section v-if="tokensLoaded" class="wallet-hero text-left">
          <div class="wallet-hero-main">
            <span class="wallet-eyebrow">{{ $t('account_est_val') }}</span>
            <div class="wallet-total" v-if="!loading && !walletDataRefreshing && totalValueStatus === 'ready'"><small>$</small>{{ totalAccountValue }}</div>
            <div class="wallet-total" v-else-if="!loading && !walletDataRefreshing && totalValueStatus === 'failed'" :title="$t('account_value_unavailable')">—</div>
            <div class="wallet-total wallet-total-loading" v-else aria-label="Loading account value">
              <i class="fas fa-spin fa-spinner"></i>
            </div>
          </div>
          <div class="wallet-hero-side">
            <div class="wallet-stat-card">
              <span>{{ $t('AFIT_Token') }}</span>
              <strong>{{ formattedUserAfit }}</strong>
              <small>{{ afitBalanceKnown ? '$' + afitValueUSD : '—' }}</small>
              <small v-if="!afitBalanceKnown && tokensLoadFailed" class="text-danger" role="alert">
                {{ $t('afit_balance_unavailable') }}
                <a href="#" @click.prevent="fetchUserData()">{{ $t('afit_balance_retry') }}</a>
              </small>
              <small v-else-if="tokensLoadFailed" class="text-warning" role="status">
                {{ $t('afit_balance_stale') }}
                <a href="#" @click.prevent="fetchUserData()">{{ $t('afit_balance_retry') }}</a>
              </small>
            </div>
            <div class="wallet-stat-card">
              <span>{{ cur_bchain }} {{ $t('POWER') }}</span>
              <strong>{{ renderSteemPower(2) }} {{ powerUnit }}</strong>
              <small>{{ nativePriceKnown ? '$' + hiveValueUSD : '—' }}</small>
            </div>
          </div>
        </section>

        <nav v-if="!nonAuthUser" class="wallet-quick-actions" ref="quickActions" aria-label="Wallet quick actions">
          <button class="wallet-pill primary" type="button" :title="$t('TRANSFER_FUNDS_ACTION_TEXT')"
            v-on:click="transferFunds(cur_bchain)">
            <i class="fas fa-paper-plane"></i>{{ $t('wa_transfer') }}
          </button>
          <button v-for="(act, i) in walletQuickActions" :key="act.id" v-show="i < visibleActionCount" data-qa-pill
            class="wallet-pill" type="button" :title="act.full" v-on:click="act.run()">
            <img v-if="act.img" :src="act.img" width="16" height="16" alt=""><i v-else :class="act.icon"></i>{{ act.short }}
          </button>
          <div class="wallet-more" v-show="overflowActions.length">
            <button type="button" class="wallet-pill wallet-more-btn" :aria-expanded="moreOpen ? 'true' : 'false'"
              aria-haspopup="true" v-on:click.stop="moreOpen = !moreOpen">
              <i class="fas fa-ellipsis-h"></i>{{ $t('wallet_more') }}<i class="fas fa-chevron-down wallet-more-caret"></i>
            </button>
            <div class="wallet-more-menu" v-show="moreOpen" role="menu">
              <button v-for="act in overflowActions" :key="'m-' + act.id" type="button" class="wallet-more-item"
                role="menuitem" v-on:click="act.run(); moreOpen = false">
                <img v-if="act.img" :src="act.img" width="16" height="16" alt=""><i v-else :class="act.icon"></i>{{ act.full }}
              </button>
            </div>
          </div>
          <span v-if="loadingDeleg" class="wallet-qa-spin"><i class="fas fa-spin fa-spinner"></i></span>
        </nav>

        <div class="row top-action-container">
          <div class="col-auto text-left wallet-toolbar-left">
            <span class="btn btn-brand mb-1"
              :title="show_only_tokens_interest ? $t('show_all_tokens') : $t('show_core_tokens')"
              v-on:click="switchTokenDisplay">
              <i class="fas fa-solid fa-filter" :class="{ 'wallet-filter-active': show_only_tokens_interest }"></i>
            </span>

            <span class="btn btn-brand mb-1"
              :title="hide_small_balances ? $t('show_all_tokens') : $t('hide_small_balances')"
              v-on:click="switchHideSmall">
              <i class="fas fa-solid fa-battery-empty"
                :class="{ 'wallet-battery-active': hide_small_balances }"></i>
            </span>

            <span class="btn btn-brand mb-1" :title="$t('save_filter_default_settings')" v-if="!nonAuthUser"
              v-on:click="saveSettings"><i class="fa-solid fa-floppy-disk"
                :style="settings_set ? 'color:green' : 'color:white'"></i><i class="fas fa-spin fa-spinner text-white"
                v-if="save_progress"></i></span>

            <div class="wallet-sort-bar" v-if="tokensLoaded">
              <label for="wallet-token-sort">{{ $t('Sort_By') }}</label>
              <select id="wallet-token-sort" v-model="tokenSort" v-on:change="sortTokenData(tokenSort, true)">
                <option value="symbol">Token</option>
                <option value="balance">{{ $t('Available') }}</option>
                <option value="usdval">USD</option>
              </select>
              <button type="button" class="wallet-sort-direction" v-on:click="sortTokenData(tokenSort)"
                :title="tsortDir === 1 ? 'Ascending' : 'Descending'"
                :aria-label="tsortDir === 1 ? 'Sort descending' : 'Sort ascending'">
                <i class="fas" :class="tsortDir === 1 ? 'fa-arrow-up' : 'fa-arrow-down'"></i>
              </button>
            </div>
          </div>
          <div class="col wallet-toolbar-search" v-if="tokensLoaded">
            <i class="fas fa-search wallet-search-icon"></i>
            <input type="text" v-model="tokenSearch" class="wallet-search-input"
              :placeholder="$t('search_tokens_ph')" :aria-label="$t('search_tokens_ph')">
            <button v-if="tokenSearch" type="button" class="wallet-search-clear" v-on:click="tokenSearch = ''"
              aria-label="Clear search"><i class="fas fa-times"></i></button>
          </div>
        </div>
        <a href="#" id="pendingRewardsKicker" name="pendingRewardsKicker" ref="pendingRewardsKicker" class="d-none"
          data-toggle="modal" data-target="#pendingRewardsModal" aria-hidden="true"></a>
        <div class="wallet-container" v-if="tokensLoaded">
          <div class="row font-weight-bold token-entry thick-bottom head-title">
            <div class="col-2 clickable" v-on:click="sortTokenData('symbol')">Token
              <span>
                <span v-if="tokenSort == 'symbol' && tsortDir == 1">▼△</span>
                <span v-else-if="tokenSort == 'symbol'">▽▲</span>
                <span v-else>▽△</span>
              </span>
            </div>
            <div class="col-2 col-lg-1">Location <span v-if="tokenSort == 'location'">▽▼△▲</span></div>
            <div class="col-2 clickable" v-on:click="sortTokenData('balance')">Balance
              <span>
                <span v-if="tokenSort == 'balance' && tsortDir == 1">▼△</span>
                <span v-else-if="tokenSort == 'balance'">▽▲</span>
                <span v-else>▽△</span>
              </span>
            </div>
            <div class="col-2">Staked</div>
            <div class="col-lg-1 col-2">Savings</div>
            <div class="col-1 col-lg-2 clickable" v-on:click="sortTokenData('usdval')">USD <span>
                <span v-if="tokenSort == 'usdval' && tsortDir == 1">▼△</span>
                <span v-else-if="tokenSort == 'usdval'">▽▲</span>
                <span v-else>▽△</span>
              </span></div>
            <div class="col-lg-2 col-1"><i class="fa-solid fa-wave-square" :title="$t('Actions')"></i></div>
          </div>
          <div v-if="noSearchMatches" class="wallet-no-match">{{ $t('no_tokens_match') }}</div>
          <h2 class="wallet-asset-group-heading" v-if="matchesTokenSearch('AFIT')">{{ $t('off_chain') }}</h2>
          <div class="token-entry row main-token" v-if="matchesTokenSearch('AFIT')">
            <div class="col-2 text-left wallet-token-name"><img src="/img/actifit_logo.png" class="mr-1 mini-token-logo" alt="">AFIT</div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ $t('actifit_wallet') }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ formattedUserAfit }}</div>
            <div class="col-2 text-right wallet-token-staked" :data-label="$t('Staked')">-</div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">-</div>
            <div class="col-1 col-lg-2 text-right break-val wallet-token-usd" :data-label="$t('in_usd')">{{ afitBalanceKnown ? '$' + afitValueUSD : '—' }}</div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions" v-if="!nonAuthUser">
              <span class="btn btn-brand p-1" v-on:click="refreshBalance()">
                <i class="fas fa-solid fa-history" :title="$t('Refresh_balance')" />
                <span v-if="refreshinBal">
                  <i class="fas fa-spin fa-spinner"></i>
                </span>
              </span>
              <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" class="" data-target="#topHoldersModal"
                  :title="$t('top_afit_holders_title')">
                  <i class="fas fa-list-ol"></i>
                </a>
              </span>

              <a v-if="cur_bchain == 'STEEM'" href="https://steem-engine.net/?p=market&t=AFIT"
                :class="smallScreenBtnClasses" target="_blank" rel="noopener noreferrer" :text="$t('buy_afit_se')"><span
                  class="btn btn-brand p-1" :title="$t('buy_afit_he')">$</span></a>
              <a v-else href="https://hive-engine.com/?p=market&t=AFIT" :class="smallScreenBtnClasses" target="_blank" rel="noopener noreferrer"><span class="btn btn-brand p-1" :title="$t('buy_afit_he')">$</span></a>

              <span class="btn btn-brand p-1" :title="$t('EXCHANGE_AFIT_FOR_STEEM')" v-on:click="exchangeAFITforSTEEM">
                <i class="fas fa-solid fa-thumbs-up"></i>
              </span>
              <span class="btn btn-brand p-1" :title="$t('INITIATE_AFIT_TO_HE')" v-on:click="initiateAFITtoSE">
                <i class="fas fa-solid fa-angle-double-right"></i>
              </span>
              <span class="btn btn-brand p-1" v-on:click="initiateTipUser"><i class="fas fa-share-square "
                  :title="$t('TIP_AFIT')"></i></span>
            </div>
          </div>
          <div ref="afitActionAnchor" class="wallet-core-action-anchor" aria-hidden="true"></div>
          <h2 class="wallet-asset-group-heading" v-if="groupMatchesSearch([nativeSymbol, powerUnit, nativeStable])">{{ $t('main_chain') }}</h2>
          <div class="token-entry row main-token" v-if="groupMatchesSearch([nativeSymbol, powerUnit])">
            <div class="col-2 text-left wallet-token-name">
              <span v-if="cur_bchain == 'HIVE'"><img src="/img/HIVE.png" class="mr-1 mini-token-logo" alt="">HIVE</span>
              <span v-else-if="cur_bchain == 'STEEM'"><img src="/img/STEEM.png"
                  class="mr-1 mini-token-logo" alt="">STEEM</span>
              <span v-else-if="cur_bchain == 'BLURT'"><img src="/img/BLURT.png"
                  class="mr-1 mini-token-logo" alt="">BLURT</span>
            </div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ this.cur_bchain }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ this.renderBalance(this.cur_bchain) }}</div>

            <div class="row" style="display:none">
              <div class="p-2 col-md-6" id="ttip-area">
                <small><i>{{ $t('STEEM_POWER_BREAKDOWN') }}: {{ this.renderSteemPower(1) }} ({{ $t('Owned_SP') }}) +
                    {{ this.renderSteemPower(3) }} ({{ $t('Received_SP') }}) - {{ this.renderSteemPower(4) }} ({{
                      $t('Delegated_SP') }}) - {{ this.renderSteemPower(5) }} ({{ $t('Powering_Down_Amount')
                    }})</i></small>
              </div>
            </div>
            <div class="col-2 text-right wallet-token-staked" :data-label="$t('Staked')">{{ this.renderSteemPower(2) }} {{ this.cur_bchain }} {{ $t('POWER') }}
              <i v-if="!showPowerBreakdown['HIVE']" class="fas fa-solid fa-arrow-circle-down text-brand"
                v-on:click="showPowerBreakdown['HIVE'] = true" :title="$t('STEEM_POWER_BREAKDOWN')"></i>
              <i v-else class="fas fa-solid fa-arrow-circle-up text-brand"
                v-on:click="showPowerBreakdown['HIVE'] = false" :title="$t('STEEM_POWER_BREAKDOWN')"></i>

            </div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">
              {{ this.renderSavings(this.cur_bchain) }}

              {{ this.pendingSavingsWithdrawVal('HIVE') }}
              <span v-if="hasPendingHiveSavingsWithdrawals() == true">
                <span :title="$t('hive_withdraw_progress')"><br />
                  <i class="far fa-solid fa-hourglass text-brand"></i>

                  <i v-if="!showHiveWithdrawalDetails" class="fas fa-solid fa-arrow-circle-down text-brand"
                    v-on:click="showHiveWithdrawalDetails = !showHiveWithdrawalDetails"
                    :title="$t('show_pending_withdrawals')"></i>
                  <i v-else class="fas fa-solid fa-arrow-circle-up text-brand"
                    v-on:click="showHiveWithdrawalDetails = !showHiveWithdrawalDetails"
                    :title="$t('show_pending_withdrawals')"></i>
                </span>
              </span>


            </div>
            <div class="col-1 col-lg-2 text-right break-val wallet-token-usd" :data-label="$t('in_usd')">{{ nativePriceKnown ? '$' + hiveValueUSD : '—' }}</div>
            <transition name="fade">
              <div v-if="showPowerBreakdown['HIVE']" class="wallet-power-breakdown">
                <strong>{{ $t('POWER_BREAKDOWN') }}</strong>
                <span>{{ this.renderSteemPower(1) }} <small>{{ $t('Owned_SP') }}</small></span>
                <span>+ {{ this.renderSteemPower(3) }} <small>{{ $t('Received_SP') }}</small></span>
                <span>- {{ this.renderSteemPower(4) }} <small>{{ $t('Delegated_SP') }}</small></span>
                <span>- {{ this.renderSteemPower(5) }} <small>{{ $t('Powering_Down_Amount') }}</small></span>
              </div>
            </transition>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions" v-if="!nonAuthUser">
              <span class="btn btn-brand p-1" v-on:click="powerUpFunds"><i class="fas fa-arrow-circle-up p-1"
                  :title="$t('POWERUP_ACTION_TEXT')"></i></span>
              <span class="btn btn-brand p-1" v-on:click="powerDownFunds"><i class="fas fa-arrow-circle-down "
                  :title="$t('POWERDOWN_ACTION_TEXT')"></i></span>
              <span class="btn btn-brand p-1" v-on:click="transferFunds(cur_bchain)"><i class="fas fa-share-square "
                  :title="$t('TRANSFER_FUNDS_ACTION_TEXT')"></i></span>
              <span class="btn btn-brand p-1" v-on:click="delegateFunds"><i class="fas fa-donate"
                  :title="$t('DELEGATE_ACTION_TEXT')"></i></span>
              <span class="btn btn-brand p-1" v-on:click="transferToSavings(cur_bchain)"
                :title="$t('TRANSFER_FUNDS_SAVINGS')"><i class="fas fa-piggy-bank"></i></span>
              <span class="btn btn-brand p-1" v-on:click="transferFromSavings(cur_bchain)"
                :title="$t('REMOVE_FUNDS_SAVINGS')"><i class="fas fa-box-open"></i></span>
              <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" data-target="#topHiveHoldersModal"
                  :title="$t('top_hive_holders_title')">
                  <i class="fas fa-list-ol"></i>
                </a>
              </span>
              <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" data-target="#topHpHoldersModal"
                  :title="$t('top_hp_holders_title')">
                  <i class="fas fa-dice-d6"></i> <!-- Using dice icon, choose an appropriate one -->
                </a>
              </span>
            </div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions" v-else>
              <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" data-target="#topHiveHoldersModal"
                  :title="$t('top_hive_holders_title')">
                  <i class="fas fa-list-ol"></i>
                </a>
              </span>
              <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" data-target="#topHpHoldersModal"
                  :title="$t('top_hp_holders_title')">
                  <i class="fas fa-dice-d6"></i> <!-- Using dice icon, choose an appropriate one -->
                </a>
              </span>
            </div>
          </div>

          <!-- special row for HBD savings -->
          <transition name="fade">
            <div class="token-entry row main-token wallet-token-detail-panel" v-if="showHiveWithdrawalDetails">
              <div class="col-6"></div>
              <div class="col-6">

                <span>
                  <div class="col-12 row font-weight-bold">
                    <div class="col-4">Amount </div>
                    <div class="col-4">Completion Date </div>
                  </div>
                  <div v-for="(entry, index) in pendingSavingsWithdrawals" :key="index" :entry="entry"
                     class="col-12 row">
                    <div v-if="entry.amount.includes('HIVE')">
                      <div class="col-4">{{ entry.amount }} </div>
                      <div class="col-4"> {{ entry.complete }}</div>
                      <div class="col-4"><button class="btn btn-brand" :disabled="!!signing"
                          v-on:click="signOnce(cancelSavingsWithdrawal, entry.request_id)"><i class="fas fa-times-circle"
                            :title="$t('cancel_savings_withdrawal')"></i></button></div>
                    </div>
                  </div>
                  <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                    <label for="cancel-withdraw-act-key" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                    <input type="password" id="cancel-withdraw-act-key" name="cancel-withdraw-act-key"
                      ref="cancel-withdraw-act-key" class="form-control-lg w-50 p-2">
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">
                    {{ this.error_msg }}
                  </div>
                </span>
              </div>
            </div>
          </transition>



          <div class="token-entry row main-token" v-if="cur_bchain != 'BLURT' && matchesTokenSearch(nativeStable)">
            <div class="col-2 text-left wallet-token-name">
              <span v-if="cur_bchain == 'HIVE'"><img src="/img/HIVE.png" class="mr-1 mini-token-logo" alt="">HBD</span>
              <span v-else-if="cur_bchain == 'STEEM'"><img src="/img/STEEM.png" class="mr-1 mini-token-logo" alt="">SBD</span>
            </div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ this.cur_bchain }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ this.renderSBDBalance(this.cur_bchain) }}</div>
            <div class="col-2 wallet-token-staked" :data-label="$t('Staked')">-</div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">
              {{ this.renderSBDSavings(this.cur_bchain) }}

              {{ this.pendingSavingsWithdrawVal('HBD') }}

              <i v-if="!showHBDSavingsDetails" class="fas fa-solid fa-arrow-circle-down text-brand"
                v-on:click="showHBDSavingsDetails = !showHBDSavingsDetails" :title="$t('show_pending_withdrawals')"></i>
              <i v-else class="fas fa-solid fa-arrow-circle-up text-brand"
                v-on:click="showHBDSavingsDetails = !showHBDSavingsDetails" :title="$t('show_pending_withdrawals')"></i>

              <span v-if="hasPendingHBDSavingsWithdrawals() == true">
                <span :title="$t('hbd_withdraw_progress')"><br />
                  <i class="far fa-solid fa-hourglass text-brand"></i>

                  <i v-if="!showHBDWithdrawalDetails" class="fas fa-solid fa-arrow-circle-down text-brand"
                    v-on:click="showHBDWithdrawalDetails = !showHBDWithdrawalDetails"
                    :title="$t('show_pending_withdrawals')"></i>
                  <i v-else class="fas fa-solid fa-arrow-circle-up text-brand"
                    v-on:click="showHBDWithdrawalDetails = !showHBDWithdrawalDetails"
                    :title="$t('show_pending_withdrawals')"></i>
                </span>
              </span>

            </div>
            <div class="col-1 col-lg-2 text-right break-val wallet-token-usd" :data-label="$t('in_usd')">${{ this.hbdValueUSD }}</div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions" v-if="!nonAuthUser">
              <span class="btn btn-brand p-1" v-on:click="transferFunds('HBD')"><i class="fas fa-share-square "
                  :title="$t('TRANSFER_FUNDS_ACTION_TEXT')"></i></span>
              <span class="btn btn-brand p-1" v-on:click="transferToSavings('HBD')"
                :title="$t('TRANSFER_FUNDS_SAVINGS')"><i class="fas fa-piggy-bank"></i></span>
              <span class="btn btn-brand p-1" v-on:click="transferFromSavings('HBD')"
                :title="$t('REMOVE_FUNDS_SAVINGS')"><i class="fas fa-box-open"></i></span>
              <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" data-target="#topHbdHoldersModal"
                  :title="$t('top_hbd_holders_title')">
                  <i class="fas fa-list-ol"></i>
                </a>
              </span>
            </div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions" v-else>
               <span class="btn btn-brand p-1">
                <a href="#" data-toggle="modal" data-target="#topHbdHoldersModal"
                  :title="$t('top_hbd_holders_title')">
                  <i class="fas fa-list-ol"></i>
                </a>
              </span>
            </div>
          </div>

          <!-- special row for HBD savings rewards -->
          <transition name="fade">
            <div class="token-entry row main-token wallet-token-detail-panel" v-if="showHBDSavingsDetails">
              <div class="col-6"></div>
              <div class="col-6">
                <div class="savings-rewards" v-if="parseFloat(estimatedInterest) > parseFloat(0.001)">
                  <span>{{ $t('last_payout') }} {{ this.lastIPaymentRelative }}<br /></span>
                  <span>{{ $t('cur_int_rate') }} {{ this.hbdInterestRate / 100 }}%<br /></span>
                  <span v-if="remainingHours > 1">{{ $t('payout_in') }} {{ this.remainingDays }} days.<br /></span>
                  <span>{{ $t('estimated_reward') }} ${{ this.estimatedInterest }}<br /></span>
                  <div v-if="this.remainingHours < 1">
                    <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin && !nonAuthUser">
                      <label for="claim-savings-rew-act-key" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                      <input type="password" id="claim-savings-rew-act-key" name="claim-savings-rew-act-key"
                        ref="claim-savings-rew-act-key" class="form-control-lg w-50 p-2">
                    </div>
                    <i class="fas fa-spin fa-spinner" v-if="claiming_rewards"></i>
                    <div class="text-brand text-center" v-if="error_proceeding">
                      {{ this.error_msg }}
                    </div>
                    <button class="btn btn-brand" v-on:click="signOnce(claimSavingsRewards)" :disabled="!!signing" v-if="!nonAuthUser">{{
                      $t('claim_rewards') }}</button>
                  </div>
                </div>
              </div>
            </div>
          </transition>

          <!-- special row for HBD savings -->
          <transition name="fade">
            <div class="token-entry row main-token wallet-token-detail-panel" v-if="showHBDWithdrawalDetails">
              <div class="col-6"></div>
              <div class="col-6">

                <span>
                  <div class="col-12 row font-weight-bold">
                    <div class="col-4">Amount </div>
                    <div class="col-4">Completion Date </div>
                  </div>
                  <div v-for="(entry, index) in pendingSavingsWithdrawals" :key="index" :entry="entry"
                    v-if="entry.amount.includes('HBD')" class="col-12 row">
                    <div class="col-4">{{ entry.amount }} </div>
                    <div class="col-4"> {{ entry.complete }}</div>
                    <div class="col-4"><button class="btn btn-brand" :disabled="!!signing"
                        v-on:click="signOnce(cancelSavingsWithdrawal, entry.request_id)"><i class="fas fa-times-circle"
                          :title="$t('cancel_savings_withdrawal')"></i></button></div>
                  </div>
                  <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                    <label for="cancel-withdraw-act-key" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                    <input type="password" id="cancel-withdraw-act-key" name="cancel-withdraw-act-key"
                      ref="cancel-withdraw-act-key" class="form-control-lg w-50 p-2">
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">
                    {{ this.error_msg }}
                  </div>
                </span>
              </div>
            </div>
          </transition>

          <div ref="coreActionAnchor" class="wallet-core-action-anchor" aria-hidden="true"></div>
          <h2 class="wallet-asset-group-heading" v-if="groupMatchesSearch(['AFIT', 'AFITX', 'BNB', 'LP'])">{{ $t('BSC') }}</h2>
          <!-- the Hive -> BSC bridge (/appendBridgeTransaction + its job) is paused: no move button, say why here -->
          <p v-if="!bscBridgeAvailable && groupMatchesSearch(['AFIT', 'AFITX', 'BNB', 'LP'])" class="text-brand px-2 mb-2">{{ $t('bsc_bridge_unavailable') }}</p>
          <div class="token-entry row main-token" v-if="matchesTokenSearch('AFIT')">
            <div class="col-2 text-left wallet-token-name"><img src="/img/actifit_logo.png" class="mr-1 mini-token-logo" alt="">AFIT</div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ $t('BSC') }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ formattedUserAfitBSC }}</div>
            <div class="col-2 wallet-token-staked" :data-label="$t('Staked')">-</div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">-</div>
            <div class="col-1 col-lg-2 text-right break-val wallet-token-usd" :data-label="$t('in_usd')">{{ formattedUserAfitBSCVal }}</div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions">
              <span class="btn btn-brand p-1" :title="$t('smart_contract')">
                <a target="_blank" rel="noopener noreferrer" :href="'https://bscscan.com/address/' + afitTokenAddress"><i
                    class="fas fa-file-contract"></i></a>
              </span>
              <a href="https://defi.actifit.io/swap?outputCurrency=0x4516bb582f59befcbc945d8c2dac63ef21fba9f6"
                :class="smallScreenBtnClasses" target="_blank" rel="noopener noreferrer"><span class="btn btn-brand p-1"
                  :title="$t('buy_afit_bsc')">
                  $
                </span></a>
            </div>
          </div>

          <div class="token-entry row main-token" v-if="matchesTokenSearch('AFIT-BNB LP')">
            <div class="col-2 text-left wallet-token-name"><img src="/img/actifit_logo.png" class="mr-1 mini-token-logo" alt="">AFIT-BNB LP</div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ $t('BSC') }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ formattedUserAfitBNBLPBSC }}</div>
            <div class="col-2 wallet-token-staked" :data-label="$t('Staked')">-</div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">-</div>
            <div class="col-1 col-lg-2 text-right wallet-token-usd" :data-label="$t('in_usd')">-</div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions">
              <span class="btn btn-brand p-1" :title="$t('smart_contract')">
                <a target="_blank" rel="noopener noreferrer" :href="'https://bscscan.com/address/' + afitBNBLPTokenAddress"><i
                    class="fas fa-file-contract"></i></a>
              </span>
            </div>
          </div>


          <div class="token-entry row main-token" v-if="matchesTokenSearch('AFITX')">
            <div class="col-2 text-left wallet-token-name"><img src="/img/AFITX.png" class="mr-1 mini-token-logo" alt="">AFITX</div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ $t('BSC') }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ formattedUserAFITXBSC }}</div>
            <div class="col-2 wallet-token-staked" :data-label="$t('Staked')">-</div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">-</div>
            <div class="col-1 col-lg-2 text-right break-val wallet-token-usd" :data-label="$t('in_usd')">{{ formattedUserAfitxBSCVal }}</div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions">
              <span class="btn btn-brand p-1" :title="$t('smart_contract')">
                <a target="_blank" rel="noopener noreferrer" :href="'https://bscscan.com/address/' + afitxTokenAddress"><i
                    class="fas fa-file-contract"></i></a>
              </span>
              <a href="https://defi.actifit.io/swap?outputCurrency=0x246d22ff6e0b90f80f2278613e8db93ff7a09b95"
                :class="smallScreenBtnClasses" target="_blank" rel="noopener noreferrer"><span class="btn btn-brand p-1"
                  :title="$t('buy_afitx_bsc')">
                  $
                </span></a>
            </div>
          </div>

          <div class="token-entry row main-token" v-if="matchesTokenSearch('AFITX-BNB LP')">
            <div class="col-2 text-left wallet-token-name"><img src="/img/AFITX.png" class="mr-1 mini-token-logo" alt="">AFITX-BNB LP</div>
            <div class="col-2 col-lg-1 wallet-token-location">{{ $t('BSC') }}</div>
            <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ formattedUserAFITXBNBLPBSC }}</div>
            <div class="col-2 wallet-token-staked" :data-label="$t('Staked')">-</div>
            <div class="col-lg-1 col-2 text-right wallet-token-savings" :data-label="$t('Savings')">-</div>
            <div class="col-1 col-lg-2 text-right wallet-token-usd" :data-label="$t('in_usd')">-</div>
            <div class="col-lg-2 col-1 token_actions wallet-token-actions">
              <span class="btn btn-brand p-1" :title="$t('smart_contract')">
                <a target="_blank" rel="noopener noreferrer" :href="'https://bscscan.com/address/' + afitxBNBLPTokenAddress"><i
                    class="fas fa-file-contract"></i></a>
              </span>
            </div>
          </div>


          <div class="engine-token-section" v-if="!loading && !walletDataRefreshing && ((Array.isArray(tokenMetrics) && tokenMetrics.length > 0) || (Array.isArray(tokensOfInterestBal) && tokensOfInterestBal.length > 0))">
            <h2 class="wallet-asset-group-heading" v-if="engineHasSearchMatch()">{{ cur_bchain == 'STEEM' ? $t('Your_Token_Balance') : $t('Your_HE_Token_Balance') }}</h2>
            <!-- SBI votes on reports (#212) -->
            <SbiHighlight v-if="cur_bchain == 'HIVE' && engineHasSearchMatch()" compact />
            <!--<h5 class="token-title" v-if="cur_bchain == 'STEEM'">{{ $t('Your_Token_Balance') }}</h5>
				  <h5 class="token-title" v-else>{{ $t('Your_HE_Token_Balance') }}<span v-if="cur_bchain=='BLURT'"><i class="fas fa-info-circle" v-on:click="notifySwitchChain()"></i></span></h5>-->
            <div v-if="Array.isArray(tokensOfInterestBal) && tokensOfInterestBal.length > 0 && renderToken(token)" class="token-entry row main-token"
              v-for="(token, index) in tokensOfInterestBal" :key="index" :token="token">
              <!--<div v-if=" ">-->
              <div class="col-2 text-left wallet-token-name"><img :src="token.icon" class="mr-1 mini-token-logo" alt="">{{ token.symbol }}</div>
              <div class="col-2 col-lg-1 wallet-token-location">{{ $t('hive_engine') }}</div>
              <div class="col-2 text-right wallet-token-balance" :data-label="$t('Available')">{{ renderBal(token) }} {{ token.symbol }}</div>
              <div class="col-2 text-right wallet-token-staked" :data-label="$t('Staked')">

                {{ renderStake(token) }} {{ token.symbol }}
                <i v-if="!powerDisplayOn(token)" class="fas fa-solid fa-arrow-circle-down text-brand"
                  v-on:click="adjustPowerDisplay(token, true)" :title="$t('POWER_BREAKDOWN')"></i>

                <i v-else class="fas fa-solid fa-arrow-circle-up text-brand"
                  v-on:click="adjustPowerDisplay(token, false)" :title="$t('POWER_BREAKDOWN')"></i>

              </div>
              <div class="col-lg-1 col-2 wallet-token-savings" :data-label="$t('Savings')">-</div>
              <div class="col-1 col-lg-2 text-right break-val wallet-token-usd" :data-label="$t('in_usd')">{{ displayTokenUsd(token) }}</div>
              <transition name="fade">
                <div v-if="powerDisplayOn(token)" class="wallet-power-breakdown">
                  <strong>{{ $t('POWER_BREAKDOWN') }}</strong>
                  <span>{{ renderStake(token, 1) }} <small>{{ $t('Owned') }}</small></span>
                  <span>+ {{ renderStake(token, 2) }} <small>{{ $t('Received_Power') }}</small></span>
                  <span>- {{ renderStake(token, 4) }} <small>{{ $t('Delegated_Power') }}</small></span>
                  <span>{{ renderStake(token, 3) }} <small>{{ $t('Total_unstaking') }}</small></span>
                </div>
              </transition>
              <!--<span v-if="parseFloat(delegStake(token)) > 0">( + {{ delegStake(token)}} {{ token.symbol }} {{ $t('Delegated') }}) </span>-->
              <div class="token_actions col-lg-2 col-1 wallet-token-actions" v-if="cur_bchain != 'BLURT' && !nonAuthUser">
                <span v-if="token.symbol == 'AFITX'" class="btn btn-brand p-1">
                  <a href="#" data-toggle="modal" class="" data-target="#topHoldersXModal"
                    :title="$t('top_100_afitx_holders')">
                    <i class="fas fa-list-ol"></i>
                  </a>
                </span>

                <span v-if="token.symbol == 'AFITX'" class="btn btn-brand p-1">
                  <a v-if="cur_bchain == 'STEEM'" :title="$t('buy_afitx_se')"
                    href="https://steem-engine.net/?p=market&t=AFITX" class="" target="_blank" rel="noopener noreferrer">$</a>
                  <a v-else :title="$t('buy_afitx_he')" href="https://hive-engine.com/?p=market&t=AFITX" class=""
                    target="_blank" rel="noopener noreferrer">$</a>
                </span>


                <span v-if="token.symbol == 'AFIT'" class="btn btn-brand p-1" :title="$t('buy_afit_he')"
                  v-on:click="moveAFITSEtoAFITPOWER">
                  <i class="fas fa-gopuram" v-if="cur_bchain == 'STEEM'" :title="$t('MOVE_AFIT_SE_AFIT_POWER')"></i>
                  <i class="fas fa-gopuram" v-else :title="$t('MOVE_AFIT_HE_AFIT_POWER')"></i>
                </span>


                <span v-if="token.symbol == 'AFIT'" class="btn btn-brand p-1" :title="$t('buy_afit_he')">
                  <a v-if="cur_bchain == 'STEEM'" href="https://steem-engine.net/?p=market&t=AFIT" target="_blank" rel="noopener noreferrer"
                    :text="$t('buy_afit_se')">$</a>
                  <a v-else href="https://hive-engine.com/?p=market&t=AFIT" target="_blank" rel="noopener noreferrer"
                    :text="$t('buy_afit_he')">$</a>
                </span>

                <!--<span v-if="token.symbol=='AFIT'" class="btn btn-brand p-1" :title="$t('move_afit_he_se_title')"><i class="fas fa-angle-double-left" v-on:click="moveAFITheSE"></i></span>

						  <span v-if="token.symbol=='AFITX'" class="btn btn-brand p-1" :title="$t('move_afitx_he_se_title')"><i class="fas fa-angle-double-left" v-on:click="moveAFITXheSE"></i></span>-->

                <span v-if="token.stakable" class="btn btn-brand p-1" v-on:click="initiateStaking(token)"><i
                    class="fas fa-arrow-circle-up p-1" :title="$t('stake_tokens')"></i></span>
                <span v-if="token.stakable" class="btn btn-brand p-1" v-on:click="initiateUnStaking(token)"><i
                    class="fas fa-arrow-circle-down " :title="$t('unstake_tokens')"></i></span>
                <span v-if="withdrawableTokens.includes(token.symbol)" class="btn btn-brand p-1"
                  v-on:click="initiateWithdraw(token)"><i class="fas fa-upload "
                    :title="$t('withdraw_tokens')"></i></span>
                <span class="btn btn-brand p-1" v-on:click="initiateTransfer(token)"><i class="fas fa-share-square "
                    :title="$t('transfer_tokens')"></i></span>
                <span v-if="bscBridgeAvailable && token.symbol == 'AFIT'" class="btn btn-brand p-1" v-on:click="initiateBSCTransfer(token)"><i
                    class="fas fa-truck-loading " :title="$t('move_to_bsc')"></i></span>
                <span v-if="token.stakable" class="btn btn-brand p-1" v-on:click="initiateDelegation(token)"><i
                    class="fas fa-donate p-1" :title="$t('delegate_tokens')"></i></span>
                <span class="btn btn-brand p-1" v-if="user && cur_bchain == 'HIVE'" :title="$t('swap_tokens')"
                  v-on:click="openSwapModal(token)">
                  <i class="fa-regular fa-money-bill-1"></i>
                </span>

              </div>
              <!--</div>-->
            </div>

          <div id="engineActionPanel" ref="engineActionPanel" class="action-box" v-if="!nonAuthUser && tokenActions && curTokenAction">

              <div class="wallet-action-title">
                <h3 class="pro-name">
                  <span v-if="curTokenAction == TRANSFER_FUNDS">{{ $t('transfer_tokens') }}</span>
                  <span v-else-if="curTokenAction == TRANSFER_BSC">{{ $t('move_to_bsc') }}</span>
                  <span v-else-if="curTokenAction == POWERUP_FUNDS">{{ $t('stake_tokens') }}</span>
                  <span v-else-if="curTokenAction == POWERDOWN_FUNDS">{{ $t('unstake_tokens') }}</span>
                  <span v-else-if="curTokenAction == WITHDRAW_FUNDS">{{ $t('withdraw_tokens') }}</span>
                  <span v-else-if="curTokenAction == DELEGATE_FUNDS">{{ $t('delegate_tokens') }}</span>
                </h3>
                <button type="button" class="wallet-action-close" v-on:click="closeAllWalletActions">{{ $t('Close') }}</button>
              </div>
              <div v-if="tokenActions && curTokenAction" :key="curTokenAction + selTokenUp.symbol">
                <div class="row" v-if="tokenActions && curTokenAction == TRANSFER_FUNDS">
                  <label for="token-target-account" class="w-25 p-2">{{ $t('Account') }} *</label>
                  <span class="p-1">@</span>
                  <!--<input type="text" id="token-target-account" name="token-target-account"
                    ref="token-target-account" class="form-control-lg p-2">-->
                  <AutocompleteUsernameInput id="token-target-account" name="token-target-account"
                    ref="token-target-account" customClass="w-50" inputClass="form-control-lg w-100 pl-2" />
                </div>

                <div class="row" v-if="tokenActions && curTokenAction == TRANSFER_BSC">
                  <span class="text-brand">{{ $t('transfer_bsc_description') }}</span>
                </div>

                <div class="row" v-if="tokenActions">
                  <label for="token-powerup-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                  <input type="number" id="token-powerup-amount" name="token-powerup-amount" ref="token-powerup-amount"
                    class="form-control-lg w-50 p-2" @input="calculateHBDAmount">
                  <span class="p-2" v-on:click="fillTokenTransAmount()" :title="$t('select_full_balance')"><img
                      :src="selTokenUp.icon" class="mr-1 mini-token-logo" alt=""><u>{{ showMaxBal(selTokenUp) }} {{
                        selTokenUp.symbol }}</u></span>
                </div>

                <div class="row" v-if="tokenActions && curTokenAction == DELEGATE_FUNDS">
                  <label for="token-delegate-recipient" class="w-25 p-2">{{ $t('To') }} *</label>
                  <input type="text" id="token-delegate-recipient" name="token-delegate-recipient"
                    ref="token-delegate-recipient" class="form-control-lg w-50 p-2" value="actifit">
                </div>

                <div class="row" v-if="tokenActions && curTokenAction == TRANSFER_BSC">
                  <label for="token-hbd-amount" class="w-25 p-2">{{ $t('HBD_Amount') }} *</label>
                  <input type="number" id="token-hbd-amount" name="token-hbd-amount" ref="token-hbd-amount"
                    class="form-control-lg w-50 p-2" readonly><span class="p-2">{{ $t('HBD') }}</span>
                </div>

                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin && tokenActions">
                  <label for="p-ac-key-trans-token" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                  <input type="password" id="p-ac-key-trans-token" name="p-ac-key-trans-token"
                    ref="p-ac-key-trans-token" class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="tokenActions && curTokenAction == TRANSFER_FUNDS">
                  <label for="token-transfer-memo" class="w-25 p-2">{{ $t('Memo') }}</label>
                  <input type="text" id="token-transfer-memo" name="token-transfer-memo" ref="token-transfer-memo"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="text-brand italic text-center" v-if="tokenActions && curTokenAction == WITHDRAW_FUNDS"
                  v-html='this.withdrawableSpecialInstrs[selTokenUp.symbol]'>

                </div>

                <div class="row" v-if="tokenActions">
                  <div class="w-25"></div>
                  <button v-if="curTokenAction == POWERUP_FUNDS" v-on:click="signOnce(proceedPowerUpToken)" :disabled="!!signing"
                    class="btn btn-brand btn-lg w-50 border">{{ $t('Power_Up') }}</button>
                  <button v-else-if="curTokenAction == POWERDOWN_FUNDS" v-on:click="signOnce(proceedPowerDownToken)" :disabled="!!signing"
                    class="btn btn-brand btn-lg w-50 border">{{ $t('Power_Down') }}</button>
                  <button v-else-if="curTokenAction == TRANSFER_FUNDS" v-on:click="signOnce(proceedTransferToken)" :disabled="!!signing"
                    class="btn btn-brand btn-lg w-50 border">{{ $t('Send') }}</button>
                  <button v-else-if="curTokenAction == WITHDRAW_FUNDS" v-on:click="signOnce(proceedWithdrawToken)" :disabled="!!signing"
                    class="btn btn-brand btn-lg w-50 border">{{ $t('Withdraw') }}</button>
                  <button v-else-if="curTokenAction == TRANSFER_BSC" v-on:click="signOnce(proceedTransferBSC)" :disabled="!!signing"
                    class="btn btn-brand btn-lg w-50 border">{{ $t('Transfer') }}</button>
                  <button v-else-if="curTokenAction == DELEGATE_FUNDS" v-on:click="signOnce(proceedDelegateToken)" :disabled="!!signing"
                    class="btn btn-brand btn-lg w-50 border">{{ $t('Delegate') }}</button>
                </div>
              </div>
              <div v-if="movingFunds" id="checking_funds">
                <i class="fas fa-spin fa-spinner"></i>
              </div>
              <div class="row" v-if="afit_se_power_error_proceeding">
                <div class="w-25"></div>
                <div class="text-brand" v-html="this.afit_se_power_err_msg"></div>
              </div>

              <div v-if="tokenActions && curTokenAction == DELEGATE_FUNDS">
                <h5>{{ $t('active_delegations') }}</h5>
                <table class="table table-hover">
                  <thead class="text-brand">
                    <tr>
                      <th scope="col">{{ $t('Delegatee') }}</th>
                      <th scope="col">{{ $t('Stake') }}</th>
                      <th scope="col">{{ $t('Date') }}</th>
                      <th scope="col">{{ $t('Action') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(delegation, index) in heTokenDelegations" :key="index" :delegation="delegation"
                      v-if="delegation.symbol == selTokenUp.symbol">
                      <td><a :href="'./@' + delegation.delegatee">@{{ delegation.to }}</a></td>
                      <td>
                        {{ numberFormat(delegation.quantity, 3) }} {{ delegation.symbol }}
                      </td>
                      <td>{{ date(new Date(delegation.updated)) }}</td>
                      <td>
                        <span><a href="#" @click.prevent="signOnce(proceedUnDelegateToken, delegation)"
                            :title="$t('Cancel_Delegation')"><i class="fas fa-trash-alt"></i><i
                              class="fas fa-spin fa-spinner" v-if="cancellingDelegation"></i></a></span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>


              <div v-else-if="tokenActions && curTokenAction == POWERDOWN_FUNDS">
                <span v-html="renderUnstakingVals()"></span>
              </div>

            </div>


          </div>

          <div v-else-if="loading || walletDataRefreshing" class="wallet-empty-engine" role="status">
            <i class="fas fa-spin fa-spinner"></i>
            <span>{{ $t('loading_hive_engine_balances') }}</span>
          </div>

          <div v-else class="wallet-empty-engine">
            <i class="fas fa-coins"></i>
            <span>{{ $t('no_hive_engine_balances') }}</span>
          </div>



          <div id="detailsArea" ref="detailsArea"></div>
          <div id="coreActionPanel" ref="coreActionPanel" class="text-center wallet-core-action-panel">
            <div v-if="isCoreFundActionOpen || (isCoreAfitActionOpen && afitActivityMode !== showBSCDetails)" class="wallet-action-dismiss">
              <button type="button" class="wallet-action-close" v-on:click="closeAllWalletActions">{{ $t('Close') }}</button>
            </div>
            <transition name="fade">
              <div v-if="fundActivityMode == 1" class="text-center grid col-md-12">
                <h3 class="pro-name">{{ $t('TRANSFER_FUNDS_ACTION_TEXT') }}</h3>
                <div class="row">
                  <label for="transfer-recipient" class="w-25 p-2">{{ $t('To') }} *</label>
                  <!--<input type="text" id="transfer-recipient" name="transfer-recipient" ref="transfer-recipient"
                    class="form-control-lg w-50 p-2">-->
                  <AutocompleteUsernameInput id="transfer-recipient" name="transfer-recipient" ref="transfer-recipient"
                    customClass="w-50" inputClass="form-control-lg w-100 pl-2" />
                </div>
                <div class="row">
                  <label for="transfer-type" class="w-25 p-2">{{ $t('Type') }} *</label>
                  <select @change="transferTypeChange" id="transfer-type" name="transfer-type" ref="transfer-type"
                    text="Choose Type" class="form-control-lg w-50 p-2">
                    <option value="HIVE" v-if="cur_bchain != 'BLURT'" :selected="transferType == 'HIVE'">
                      <span v-if="cur_bchain == 'STEEM'">{{ $t('STEEM') }}</span>
                      <span v-if="cur_bchain == 'HIVE'">{{ $t('HIVE') }}</span>
                    </option>
                    <option value="HBD" v-if="cur_bchain != 'BLURT'" :selected="transferType == 'HBD'">
                      <span v-if="cur_bchain == 'STEEM'">{{ $t('SBD') }}</span>
                      <span v-if="cur_bchain == 'HIVE'">{{ $t('HBD') }}</span>
                    </option>
                    <option value="BLURT" v-if="cur_bchain == 'BLURT'" :selected="transferType == 'BLURT'">{{
                      $t('BLURT') }}
                    </option>
                  </select>
                </div>
                <div class="row">
                  <label for="transfer-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                  <input type="number" id="transfer-amount" name="transfer-amount" ref="transfer-amount"
                    class="form-control-lg w-50 p-2">
                  <span class="w-25 p-1 text-left text-brand" v-on:click="fillTransAmount()"
                    :title="$t('select_full_balance')"><img src="/img/HIVE.png" class="mr-1 mini-token-logo" alt=""><u>{{
                      this.renderTransAmount() }}</u></span>
                </div>
                <div class="row">
                  <label for="transfer-memo" class="w-25 p-2">{{ $t('Memo') }}</label>
                  <input type="text" id="transfer-memo" name="transfer-memo" ref="transfer-memo"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <label for="p-ac-key-trans" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                  <input type="password" id="p-ac-key-trans" name="p-ac-key-trans" ref="p-ac-key-trans"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <div class="text-center small p-2 w-25"></div>
                  <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50"> {{ $t('operation_require') }}
                    <b>{{ $t('private_active') }}</b>
                  </div>
                </div>
                <div class="text-center small p-2">
                  <i>{{ $t('wallet_memo_notice') }}</i>
                </div>
                <div class="text-brand text-center" v-if="error_proceeding">
                  {{ this.error_msg }}
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <button v-on:click="signOnce(proceedTransfer)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Send')
                  }}</button>
                </div>
                <div v-if="transferProcess">
                  <i class="fas fa-spin fa-spinner"></i>
                </div>
              </div>
            </transition>
            <transition name="fade">
              <div v-if="fundActivityMode == 2" class="text-center grid col-md-12">
                <h3 class="pro-name">{{ $t('Power_Up') }}</h3>
                <div class="row">
                  <label for="powerup-recipient" class="w-25 p-2">{{ $t('To') }} *</label>
                  <input type="text" id="powerup-recipient" name="powerup-recipient" ref="powerup-recipient"
                    class="form-control-lg w-50 p-2" @input="powerup_to = $event.target.value"
                    :value="powerup_to === null ? user.account.name : powerup_to">
                </div>
                <div class="row">
                  <label for="powerup-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                  <input type="number" id="powerup-amount" name="powerup-amount" ref="powerup-amount"
                    class="form-control-lg w-50 p-2">
                  <span v-on:click="fillPowerupAmount()" :title="$t('select_full_balance')"><img src="/img/HIVE.png"
                      class="mr-1 mini-token-logo" alt=""><u>{{ this.renderBalance(this.cur_bchain, true) }}</u></span>
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <label for="powerup-amount" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                  <input type="password" id="p-ac-key-up" name="p-ac-key-up" ref="p-ac-key-up"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <div class="text-center small p-2 w-25"></div>
                  <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50">{{ $t('operation_require')}}
                    <b>{{ $t('private_active')}}</b>
                  </div>
                </div>
                <div class="row">
                  <div class="text-center small p-2 w-25"></div>
                  <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50" v-html="$t('power_up_notice')"
                    v-if="cur_bchain == 'STEEM'">
                  </div>
                  <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50"
                    v-html="$t('power_up_hive_notice')" v-else-if="cur_bchain == 'HIVE'">
                  </div>
                </div>
                <div class="text-brand text-center" v-if="error_proceeding">
                  {{ this.error_msg }}
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <button v-on:click="signOnce(proceedPowerUp)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Power_Up')
                  }}</button>
                </div>
                <div v-if="powerUpProcess">
                  <i class="fas fa-spin fa-spinner"></i>
                </div>
              </div>
            </transition>
            <transition name="fade">
              <div v-if="fundActivityMode == 3" class="text-center grid col-md-12">
                <h3 class="pro-name">{{ $t('Power_Down') }}</h3>
                <div>
                  <div class="row">
                    <label for="powerdown-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                    <input type="number" id="powerdown-amount" name="powerdown-amount" ref="powerdown-amount"
                      class="form-control-lg w-50 p-2">
                    <span v-on:click="fillPowerdownAmount()" :title="$t('select_full_balance')"><img src="/img/HIVE.png"
                        class="mr-1 mini-token-logo" alt=""><u>{{ this.renderSteemPower(1) }}</u></span>
                  </div>
                  <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                    <label for="powerdown-amount" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                    <input type="password" id="p-ac-key" name="p-ac-key" ref="p-ac-key"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                    <div class="text-center small p-2 w-25"></div>
                    <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50">{{ $t('operation_require') }}
                      <b>{{ $t('private_active') }}</b>
                    </div>
                  </div>
                </div>
                <div class="row" v-if="isPoweringDown">
                  <div class="text-center small p-2 w-25"></div>
                  <div class="text-center text-brand small p-2 w-50"><b>{{ $t('currently_powering_down') }}
                      {{ this.renderSteemPower(5) }} {{ this.cur_bchain }}<br />
                      {{ $t('next_withdraw_on') }} {{ this.powerDownWithdrawDate }}</b>
                  </div>
                </div>
                <div class="row">
                  <div class="text-center small p-2 w-25"></div>
                  <div v-if="cur_bchain == 'STEEM'" :class="smallScreenBtnClasses" class="text-center small p-2 w-50"
                    v-html="$t('power_down_notice').replaceAll('_CUR_', 'STEEM').replaceAll('_TIME_', '4')">
                  </div>
                  <div v-else-if="cur_bchain == 'HIVE'" :class="smallScreenBtnClasses"
                    class="text-center small p-2 w-50"
                    v-html="$t('power_down_notice').replaceAll('_CUR_', 'HIVE').replaceAll('_TIME_', '13')">
                  </div>
                </div>
                <div class="text-brand text-center" v-if="error_proceeding">
                  {{ this.error_msg }}
                </div>
                <div class="row" v-if="isPoweringDown">
                  <div class="text-center small p-2 w-25"></div>
                  <button v-on:click="signOnce(proceedPowerDown)" :disabled="!!signing" class="btn btn-brand btn-lg w-25 border">{{ $t('Power_Down')
                  }}</button>
                  <button v-on:click="signOnce(cancelPowerDown)" :disabled="!!signing" class="btn btn-brand btn-lg w-25 border">{{
                    $t('Cancel_Power_Down') }}</button>
                  <div v-if="powerDownProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>
                </div>
                <div class="row" v-else>
                  <div class="text-center small p-2 w-25"></div>
                  <button v-on:click="signOnce(proceedPowerDown)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Power_Down')
                  }}</button>
                  <div v-if="powerDownProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>
                </div>
              </div>
            </transition>

            <transition name="fade">
              <div v-if="fundActivityMode === TRANSFER_FUNDS_SAVINGS" class="text-center grid col-md-12 wallet-savings-form">
                <h3 class="pro-name">{{ $t('TRANSFER_FUNDS_SAVINGS') }}</h3>
                <div class="row">
                  <label for="transfer-recipient" class="w-25 p-2">{{ $t('To') }} *</label>
                  <!--<input type="text" id="transfer-recipient" name="transfer-recipient" ref="transfer-recipient"
                    class="form-control-lg w-50 p-2" :value="user.account.name">-->
                  <AutocompleteUsernameInput id="transfer-recipient" name="transfer-recipient" ref="transfer-recipient"
                    customClass="w-50 wallet-self-recipient" inputClass="form-control-lg w-100" :passedValue="user.account.name" />
                </div>
                <div class="row">
                  <label for="transfer-type" class="w-25 p-2">{{ $t('Type') }} *</label>
                  <select @change="transferTypeChange" id="transfer-type" name="transfer-type" ref="transfer-type"
                    text="Choose Type" class="form-control-lg w-50 p-2">
                    <option value="HIVE" v-if="cur_bchain != 'BLURT'" :selected="transferType == 'HIVE'">
                      <span v-if="cur_bchain == 'STEEM'">{{ $t('STEEM') }}</span>
                      <span v-if="cur_bchain == 'HIVE'">{{ $t('HIVE') }}</span>
                    </option>
                    <option value="HBD" v-if="cur_bchain != 'BLURT'" :selected="transferType == 'HBD'">
                      <span v-if="cur_bchain == 'STEEM'">{{ $t('SBD') }}</span>
                      <span v-if="cur_bchain == 'HIVE'">{{ $t('HBD') }}</span>
                    </option>
                    <option value="BLURT" v-if="cur_bchain == 'BLURT'" :selected="transferType == 'BLURT'">{{
                      $t('BLURT') }}
                    </option>
                  </select>
                </div>
                <div class="row">
                  <label for="transfer-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                  <input type="number" id="transfer-amount" name="transfer-amount" ref="transfer-amount"
                    class="form-control-lg w-50 p-2">
                  <span class="w-25 p-1 text-left text-brand" v-on:click="fillTransAmount()"
                    :title="$t('select_full_balance')"><img src="/img/HIVE.png" class="mr-1 mini-token-logo" alt=""><u>{{
                      this.renderTransAmount() }}</u></span>
                </div>
                <div class="row">
                  <label for="transfer-memo" class="w-25 p-2">{{ $t('Memo') }}</label>
                  <input type="text" id="transfer-memo" name="transfer-memo" ref="transfer-memo"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <label for="p-ac-key-trans" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                  <input type="password" id="p-ac-key-trans" name="p-ac-key-trans" ref="p-ac-key-trans"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <div class="text-center small p-2 w-25"></div>
                  <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50">{{ $t('operation_require') }}
                    <b>{{ $t('private_active') }}</b>
                  </div>
                </div>
                <div class="text-center small p-2">
                  <i>{{ $t('wallet_memo_notice') }}</i>
                </div>
                <div class="text-brand text-center" v-if="error_proceeding">
                  {{ this.error_msg }}
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <button v-on:click="signOnce(proceedTransferSavings)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Send')
                  }}</button>
                </div>
                <div v-if="transferProcess">
                  <i class="fas fa-spin fa-spinner"></i>
                </div>
              </div>
            </transition>

            <transition name="fade">
              <div v-if="fundActivityMode === REMOVE_FUNDS_SAVINGS" class="text-center grid col-md-12">
                <h3 class="pro-name">{{ $t('REMOVE_FUNDS_SAVINGS') }}</h3>
                <h5>{{ $t('Withdraw_savings_notice') }}</h5>
                <div class="row">
                  <label for="transfer-type" class="w-25 p-2">{{ $t('Type') }} *</label>
                  <select @change="transferTypeChange" id="transfer-type" name="transfer-type" ref="transfer-type"
                    text="Choose Type" class="form-control-lg w-50 p-2">
                    <option value="HIVE" v-if="cur_bchain != 'BLURT'" :selected="transferType == 'HIVE'">
                      <span v-if="cur_bchain == 'STEEM'">{{ $t('STEEM') }}</span>
                      <span v-if="cur_bchain == 'HIVE'">{{ $t('HIVE') }}</span>
                    </option>
                    <option value="HBD" v-if="cur_bchain != 'BLURT'" :selected="transferType == 'HBD'">
                      <span v-if="cur_bchain == 'STEEM'">{{ $t('SBD') }}</span>
                      <span v-if="cur_bchain == 'HIVE'">{{ $t('HBD') }}</span>
                    </option>
                    <option value="BLURT" v-if="cur_bchain == 'BLURT'" :selected="transferType == 'BLURT'">{{
                      $t('BLURT') }}
                    </option>
                  </select>
                </div>
                <div class="row">
                  <label for="transfer-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                  <input type="number" id="transfer-amount" name="transfer-amount" ref="transfer-amount"
                    class="form-control-lg w-50 p-2">
                  <span class="w-25 p-1 text-left text-brand" v-on:click="fillSavingsAmount()"
                    :title="$t('select_full_balance')"><img src="/img/HIVE.png" class="mr-1 mini-token-logo" alt=""><u>{{
                      this.renderSavingsAmount() }}</u></span>
                </div>
                <div class="row">
                  <label for="transfer-memo" class="w-25 p-2">{{ $t('Memo') }}</label>
                  <input type="text" id="transfer-memo" name="transfer-memo" ref="transfer-memo"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <label for="p-ac-key-trans" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                  <input type="password" id="p-ac-key-trans" name="p-ac-key-trans" ref="p-ac-key-trans"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <div class="text-center small p-2 w-25"></div>
                  <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50">{{ $t('operation_require') }}
                    <b>{{ $t('private_active') }}</b>
                  </div>
                </div>
                <div class="text-center small p-2">
                  <i>{{ $t('wallet_memo_notice') }}</i>
                </div>
                <div class="text-brand text-center" v-if="error_proceeding">
                  {{ this.error_msg }}
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <button v-on:click="signOnce(proceedRemoveSavings)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Send')
                  }}</button>
                </div>
                <div v-if="transferProcess">
                  <i class="fas fa-spin fa-spinner"></i>
                </div>
              </div>
            </transition>

            <transition name="fade">
              <div v-if="fundActivityMode == DELEGATE_FUNDS" class="text-center grid col-12">
                <div v-if="!nonAuthUser">
                  <h3 class="pro-name">{{ $t('DELEGATE_ACTION_TEXT') }} {{ $t('POWER') }}</h3>
                  <div class="row">
                    <label for="delegate-recipient" class="w-25 p-2">{{ $t('To') }} *</label>
                    <input type="text" id="delegate-recipient" name="delegate-recipient" ref="delegate-recipient"
                      class="form-control-lg w-50 p-2 wallet-delegate-recipient" value="actifit">
                  </div>
                  <div class="row">
                    <label for="delegate-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                    <input type="number" id="delegate-amount" name="delegate-amount" ref="delegate-amount"
                      class="form-control-lg w-50 p-2">
                    <span v-on:click="fillDelegateAmount()" :title="$t('select_full_balance')"><img src="/img/HIVE.png"
                        class="mr-1 mini-token-logo" alt=""><u>{{ this.renderSteemPower(1) }}</u></span>
                  </div>
                  <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                    <label for="delegate-amount" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                    <input type="password" id="p-ac-key-delg" name="p-ac-key-delg" ref="p-ac-key-delg"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                    <div class="text-center small p-2 w-25"></div>
                    <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50">{{ $t('operation_require') }}
                      <b>{{ $t('private_active') }}</b>
                    </div>
                  </div>
                  <div class="row">
                    <div class="text-center small p-2 w-25"></div>
                    <div class="p-2 w-50"></div>
                    <!--<div :class="smallScreenBtnClasses" class="text-center small p-2 w-50" v-html="$t('power_up_notice')" v-if="cur_bchain=='STEEM'">
						</div>
						<div :class="smallScreenBtnClasses" class="text-center small p-2 w-50" v-html="$t('power_up_hive_notice')" v-else-if="cur_bchain=='HIVE'">
						</div>-->
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">
                    {{ this.error_msg }}
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <button v-on:click="signOnce(proceedDelegation)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Delegate')
                    }}</button>
                  </div>
                  <div v-if="delegateProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>

                </div>

                <div>
                  <h5>{{ $t('active_delegations') }}</h5>
                  <table class="table table-hover">
                    <thead class="text-brand">
                      <tr>
                        <th scope="col">{{ $t('Delegatee') }}</th>
                        <th scope="col" v-if="cur_bchain == 'STEEM'">{{ $t('Steem_Power') }}</th>
                        <th scope="col" v-else-if="cur_bchain == 'HIVE'">{{ $t('Hive_Power') }}</th>
                        <th scope="col" v-else-if="cur_bchain == 'BLURT'">{{ $t('Blurt_Power') }}</th>
                        <th scope="col">{{ $t('Date') }}</th>
                        <th scope="col">{{ $t('Action') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(delegation, index) in activeDelegations" :key="index" :delegation="delegation">
                        <td><a :href="'./@' + delegation.delegatee">@{{ delegation.delegatee }}</a></td>
                        <td>
                          {{ numberFormat(delegation.power, 3) }}
                          <span v-if="cur_bchain == 'STEEM'">{{ $t('SP_Symbol') }}</span>
                          <span v-else-if="cur_bchain == 'HIVE'">{{ $t('HP_Symbol') }}</span>
                        </td>
                        <td>{{ date(delegation.min_delegation_time) }}</td>
                        <td v-if="!nonAuthUser"><span><a href="#" @click.prevent="editDelegation(delegation)"
                              :title="$t('Edit_Delegation')"><i class="fas fa-edit"></i></a></span>&nbsp;
                          <span><a href="#" @click.prevent="signOnce(cancelDelegation, delegation)"
                              :title="$t('Cancel_Delegation')"><i class="fas fa-trash-alt"></i><i
                                class="fas fa-spin fa-spinner" v-if="cancellingDelegation"></i></a></span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </transition>

            <transition name="fade">
              <div v-if="fundActivityMode == DELEGATE_RCS && cur_bchain == 'HIVE'" class="text-center grid col-12">
                <div v-if="!nonAuthUser">
                  <h3 class="pro-name">{{ $t('DELEGATE_ACTION_TEXT') }} {{ $t('RCS') }}</h3>
                  <div class="row">
                    <label for="delegate-recipient" class="w-25 p-2">{{ $t('To') }} *</label>
                    <input type="text" id="delegate-recipient" name="delegate-recipient" ref="delegate-recipient"
                      class="form-control-lg w-50 p-2" value="actifit">
                  </div>
                  <div class="row">
                    <label for="delegate-amount" class="w-25 p-2">{{ $t('Amount') }} *</label>
                    <input type="number" id="delegate-amount" name="delegate-amount" ref="delegate-amount"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <b>{{ $t('available_RC') }} / {{ $t('full_RC') }} / {{ $t('delegated_RC') }}</b>
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    {{ showUserRC() }} / {{ showUserRC(1) }} / {{ showUserRC(2) }}
                  </div>
                  <div class="row">
                    <div class="text-center small p-2 w-25"></div>
                    <div class="p-2 w-50"></div>
                    <div :class="smallScreenBtnClasses" class="text-center small p-2 w-50"
                      v-html="$t('rc_delegation_notice')">
                    </div>
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">
                    {{ this.error_msg }}
                  </div>
                  <!-- RC delegations are signed in the browser (Keychain / HiveAuth / typed posting key);
                       legacy HiveSigner sessions used the retired server-side /delegateRC -->
                  <div v-if="!isStdLogin" class="text-brand text-center p-2">{{ $t('rc_delegation_login_needed') }}</div>
                  <div class="row" v-else>
                    <div class="w-25"></div>
                    <button v-on:click="signOnce(proceedRCDelegation)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{
                      $t('Delegate_rc') }}</button>
                  </div>
                  <div v-if="delegateProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>

                </div>

                <div>
                  <h5>{{ $t('active_delegations') }}</h5>
                  <table class="table table-hover">
                    <thead class="text-brand">
                      <tr>
                        <th scope="col">{{ $t('Delegatee') }}</th>
                        <th scope="col">{{ $t('delegated_RC') }}</th>
                        <th scope="col">{{ $t('owned_RC') }}</th>
                        <!--<th scope="col">{{ $t('Date') }}</th>-->
                        <th scope="col">{{ $t('Action') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(delegation, index) in activeRCDelegations" :key="index" :delegation="delegation">
                        <td><a :href="'./@' + delegation.to">@{{ delegation.to }}</a></td>
                        <td>
                          {{ numberFormat(delegation.delegated_rc, 3) }} </td>
                        <td>{{ numberFormat(renderRCVal(delegation.to), 3) }}</td>
                        <!--<td>{{ date(delegation.min_delegation_time) }}</td>-->
                        <td v-if="!nonAuthUser"><span><a href="#" @click.prevent="editRCDelegation(delegation)"
                              :title="$t('Edit_Delegation')"><i class="fas fa-edit"></i></a></span>&nbsp;
                          <span><a href="#" @click.prevent="signOnce(cancelRCDelegation, delegation)"
                              :title="$t('Cancel_Delegation')"><i class="fas fa-trash-alt"></i><i
                                class="fas fa-spin fa-spinner" v-if="cancellingDelegation"></i></a></span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

              </div>
            </transition>


            <transition name="fade">
              <div v-if="fundActivityMode == SHOW_CLAIMABLE_REW && isClaimableDataAvailable && cur_bchain == 'STEEM'"
                class="action-box wallet-rewards-box">
                <h5 class="pro-name"><img src="/img/STEEM.png" class="mr-2 token-logo" alt="">{{ $t('Claimable_Steem_Rewards')
                }}</h5>
                <div class="mb-4 font-weight-bold">
                  <span class="p-2">{{ this.claimSP }} | {{ this.claimSTEEM }} | {{ this.claimSBD }}</span>
                  <div class="p-2"><button v-on:click="signOnce(claimRewards)" :disabled="!!signing" class="btn btn-brand btn-lg w-20">{{
                    $t('Claim_Steem_Rewards') }}</button></div>
                  <div v-if="claimRewardsProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">{{ error_msg }}</div>
                </div>
              </div>
              <div
                v-else-if="fundActivityMode == SHOW_CLAIMABLE_REW && isClaimableDataAvailable && cur_bchain == 'HIVE'"
                class="action-box wallet-rewards-box">
                <h5 class="pro-name"><img src="/img/HIVE.png" class="mr-2 token-logo" alt="">{{ $t('Claimable_Hive_Rewards') }}
                </h5>
                <div class="mb-4 font-weight-bold">
                  <span class="p-2">{{ this.claimSP }} | {{ this.claimSTEEM }} | {{ this.claimSBD }}</span>
                  <div class="p-2" v-if="!nonAuthUser"><button v-on:click="signOnce(claimRewards)" :disabled="!!signing"
                      class="btn btn-brand btn-lg w-20">{{ $t('Claim_Hive_Rewards') }}</button></div>
                  <div v-if="claimRewardsProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">{{ error_msg }}</div>
                </div>
              </div>
              <div
                v-else-if="fundActivityMode == SHOW_CLAIMABLE_REW && isClaimableDataAvailable && cur_bchain == 'BLURT'"
                class="action-box wallet-rewards-box">
                <h5 class="pro-name"><img src="/img/BLURT.png" class="mr-2 token-logo" alt="">{{ $t('Claimable_Blurt_Rewards')
                }}</h5>
                <div class="mb-4 font-weight-bold">
                  <span class="p-2">{{ this.claimSP }} | {{ this.claimSTEEM }}</span>
                  <div class="p-2" v-if="!nonAuthUser"><button v-on:click="signOnce(claimRewards)" :disabled="!!signing"
                      class="btn btn-brand btn-lg w-20">{{ $t('Claim_Blurt_Rewards') }}</button></div>
                  <div v-if="claimRewardsProcess">
                    <i class="fas fa-spin fa-spinner"></i>
                  </div>
                  <div class="text-brand text-center" v-if="error_proceeding">{{ error_msg }}</div>
                </div>
              </div>
            </transition>

            <transition name="fade">
              <div v-if="afitActivityMode == MOVE_AFITX_SE_HE || afitActivityMode == MOVE_AFITX_HE_SE" :key="afitFormKey">
                <!--<h3 class="pro-name">{{ $t('EXCHANGE_AFIT_FOR_STEEM') }}</h3>-->
                <div class="text-center">
                  <div v-if="afitActivityMode == MOVE_AFITX_SE_HE" class="text-brand font-weight-bold">{{
                    $t('move_afitx_se_he') }}</div>
                  <div v-else class="text-brand font-weight-bold">{{ $t('move_afitx_he_se') }}</div>
                  <div class="row">
                    <div class="w-25 p-2">{{ $t('Amount_To_Move') }}</div>
                    <input type="number" id="afitx-se-he" name="afitx-se-he" ref="afitx-se-he"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row" v-if="isStdLogin">
                    <label for="p-ac-key-afitx" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                    <input type="password" id="p-ac-key-afitx" name="p-ac-key-afitx" ref="p-ac-key-afitx"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <div>{{ $t('percent_burn_afitx') }}</div>
                  </div>
                  <div class="text-brand text-center" v-if="afit_se_move_error_proceeding">
                    {{ this.afit_se_move_err_msg }}
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <button v-if="afitActivityMode == MOVE_AFITX_SE_HE" v-on:click="signOnce(proceedMoveAFITX, 1)" :disabled="!!signing"
                      class="btn btn-brand btn-lg w-50 border">{{ $t('Proceed') }}</button>
                    <button v-else v-on:click="signOnce(proceedMoveAFITX, 2)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{
                      $t('Proceed') }}</button>
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <div v-if="movingAFITX">
                      <i class="fas fa-spin fa-spinner"></i>
                    </div>
                  </div>
                </div>
              </div>

            </transition>

            <transition name="fade">

              <div v-if="afitActivityMode == MOVE_AFIT_SE_HE || afitActivityMode == MOVE_AFIT_HE_SE" :key="afitFormKey">
                <div class="text-center p-2">
                  <div v-if="afitActivityMode == MOVE_AFIT_SE_HE" class="text-brand font-weight-bold">{{
                    $t('move_afit_se_he') }}</div>
                  <div v-else class="text-brand font-weight-bold">{{ $t('move_afit_he_se') }}</div>
                  <div class="row">
                    <div class="w-25 p-2">{{ $t('Amount_To_Move') }}</div>
                    <input type="number" id="afit-se-he" name="afit-se-he" ref="afit-se-he"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row" v-if="isStdLogin">
                    <label for="p-ac-key-afit" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                    <input type="password" id="p-ac-key-afit" name="p-ac-key-afit" ref="p-ac-key-afit"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <div>{{ $t('percent_burn_afit') }}</div>
                  </div>
                  <div class="text-brand text-center" v-if="afit_se_move_error_proceeding">
                    {{ this.afit_se_move_err_msg }}
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <button v-if="afitActivityMode == MOVE_AFIT_SE_HE" v-on:click="signOnce(proceedMoveAFIT, 1)" :disabled="!!signing"
                      class="btn btn-brand btn-lg w-50 border">{{ $t('Proceed') }}</button>
                    <button v-else v-on:click="signOnce(proceedMoveAFIT, 2)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{
                      $t('Proceed') }}</button>
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <div v-if="movingAFIT">
                      <i class="fas fa-spin fa-spinner"></i>
                    </div>
                  </div>
                </div>
              </div>
            </transition>


            <transition name="fade">
              <div v-if="afitActivityMode == showBSCDetails">
                <p v-if="!bscBridgeAvailable" class="text-brand px-2 mb-2">{{ $t('bsc_bridge_unavailable') }}</p>
                <div class="wallet-action-title">
                  <h3 class="pro-name">{{ $t('bsc_wallet') }}</h3>
                  <button type="button" class="btn btn-brand wallet-action-close" @click="closeAllWalletActions">
                    {{ $t('Close') }}
                  </button>
                </div>
                <span class="font-brand">{{ $t('bsc_details_notice') }}</span>

                <div>

                  <input type="text" id="bsc-wallet-address" name="bsc-wallet-address" ref="bsc-wallet-address"
                    class="form-control-lg w-50 p-2" :value="this.getWalletAddress()"
                    @input="bsc_wallet_typed = $event.target.value" placeholder="0x......">
                  <div v-if="error_wallet != ''" class="text-brand text-center">{{ error_wallet }}</div>
                  <button v-if="!nonAuthUser" v-on:click="updateWalletAddress"
                    class="btn btn-brand border wallet-action-proceed m-1"><span v-if="this.bsc_wallet_address">{{ $t('Save')
                    }}</span><span v-else>{{ $t('Save') }}</span></button>
                  <button v-if="!nonAuthUser" v-on:click="deleteWalletAddress"
                    class="btn btn-brand border wallet-action-proceed m-1">{{ $t('Reset') }}</button>
                </div>
              </div>
            </transition>

          </div>


        </div>
        <div v-else><i class="fas fa-spin fa-spinner text-brand"></i></div>
        <div v-if="false" class="row">
          <div class="col-md-6 row-sep row-sep-in">
            <h5 class="token-title">{{ $t('account_est_val') }}<i class="fas fa-info-circle"
                v-on:click="showDetailedCalc = !showDetailedCalc"></i></h5>
            <div class="pb-2">{{ $t('in_usd') }}: ${{ totalAccountValue }}</div>
            <div class="pb-2" v-if="this.cur_bchain == 'STEEM'">{{ $t('in_steem') }}: <img src="/img/STEEM.png"
                class="token-logo-sm" alt="">{{ formattedSteemTotVal }}</div>
            <div class="pb-2" v-else-if="this.cur_bchain == 'HIVE'">{{ $t('in_hive') }}: <img src="/img/HIVE.png"
                class="token-logo-sm" alt="">{{ formattedSteemTotVal }}</div>
            <div class="pb-2" v-else-if="this.cur_bchain == 'BLURT'">{{ $t('in_blurt') }}: <img src="/img/BLURT.png"
                class="token-logo-sm" alt="">{{ formattedSteemTotVal }}</div>
          </div>

        </div>
        <div v-if="this.showDetailedCalc" class="text-center">
          <div class="row">
            <div class="w-25"></div>
            <h5 class="w-100">{{ $t('detailed_calc_title') }}</h5>
          </div>
          <div class="row text-right">
            <div class="w-25"></div>
            <div class="p-1 m-1 calc-data" v-html="this.detailCalculation"></div>
          </div>
        </div>

        <div id="afitActionPanel" ref="afitActionPanel" class="font-weight-bold wallet-afit-action-panel">
          <div v-if="isAfitActionOpen" class="wallet-action-dismiss">
            <button type="button" class="wallet-action-close" v-on:click="closeAllWalletActions">{{ $t('Close') }}</button>
          </div>
          <!--<button v-on:click="buyAFITwithSTEEM" :class="smallScreenBtnClasses" class="btn btn-brand btn-lg border w-25">{{ $t('BUY_AFIT_WITH_STEEM') }}</button>-->

          <transition name="fade">
            <div v-if="afitActivityMode == MOVE_AFIT_SE" :key="afitFormKey" class="action-box">
              <h3 class="pro-name">{{ $t('MOVE_AFIT_HE_AFIT_POWER') }}</h3>
              <div class="text-center grid p-2">
                <div v-if="cur_bchain == 'STEEM'" class="text-brand font-weight-bold">{{ $t('wallet.afit_se_to_power')
                }}
                </div>
                <div v-else class="text-brand font-weight-bold">{{ $t('wallet.afit_he_to_power') }}</div>
                <div class="row">
                  <div class="w-25 p-2">{{ $t('Amount_To_Move') }}</div>
                  <input type="number" id="afit-se-move-power" name="afit-se-move-power" ref="afit-se-move-power"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="row" v-if="!isKeychainLogin && !isHiveauthLogin && isStdLogin">
                  <label for="p-ac-key-power" class="w-25 p-2">{{ $t('Active_Key') }} *</label>
                  <input type="password" id="p-ac-key-power" name="p-ac-key-power" ref="p-ac-key-power"
                    class="form-control-lg w-50 p-2">
                </div>
                <div class="text-brand text-center" v-if="afit_se_move_error_proceeding">
                  {{ this.afit_se_move_err_msg }}
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <button v-on:click="signOnce(proceedMoveSEPower)" :disabled="!!signing" class="btn btn-brand btn-lg w-50 border">{{ $t('Proceed')
                  }}</button>
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <div v-if="movingFunds" id="checking_funds">
                    <i class="fas fa-spin fa-spinner"></i>{{ $t('moving_afit_se_power') }}
                  </div>
                </div>
              </div>
            </div>

            <div v-else-if="afitActivityMode == INIT_AFIT_TIP" :key="afitFormKey" class="action-box">
              <h3 class="pro-name">{{ $t('SEND_AFIT_TO_USER') }}</h3>
              <div class="text-center grid p-2">
                <!-- note in place of the form if /tipAccount is switched off again (flag in utils/sessionActions.js) -->
                <div v-if="!afitTipsAvailable" class="text-brand p-3">{{ $t('afit_tips_unavailable') }}</div>
                <div v-else>
                  <div class="row">
                    <label for="tip-recipient" class="w-25 p-2">{{ $t('Recipient') }}</label>
                    <input type="text" id="tip-recipient" name="tip-recipient" ref="tip-recipient"
                      autocomplete="off" autocapitalize="none" spellcheck="false"
                      class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row">
                    <label for="tip-amount" class="w-25 p-2">{{ $t('Tip_Amount') }}</label>
                    <input type="number" id="tip-amount" name="tip-amount" ref="tip-amount"
                      min="0.001" step="0.001" class="form-control-lg w-50 p-2">
                  </div>
                  <div class="row">
                    <div class="col-2"></div>
                    <div class="col-8">{{ $t('tip_note') }}</div>
                  </div>
                  <div class="row">
                    <div v-if="tipError" class="m-3 text-brand" role="alert">{{ tipError }}</div>
                  </div>

                  <div class="row">
                    <div class="col-2"></div>
                    <div class="col-8"><button v-on:click="proceedTipActivity" :disabled="tipInProgress" class="btn btn-brand w-50 border m-3">{{
                      $t('Proceed') }}</button>
                      <i class="fas fa-spin fa-spinner" v-if="tipInProgress"></i>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-else-if="afitActivityMode == INIT_AFIT_TO_SE" :key="afitFormKey" class="action-box">
              <h3 class="pro-name">{{ $t('INITIATE_AFIT_TO_HE') }}</h3>
              <div class="text-center grid p-2">
                <div v-if="userPDAfit.user">
                  <span class="end-string">{{ afitPowerDownText }}</span>
                  <Countdown v-if="countDownReady" :deadline="nextAfitPDTarget"></Countdown>
                </div>
                <!--<div v-if="cur_bchain=='STEEM'">{{ $t('move_afit_se_notice') }}</div>-->
                <div>{{ $t('move_afit_he_notice') }}</div>

                <div>{{ $t('move_afit_se_notice2') }}</div>
                <div>{{ $t('move_afit_se_notice3') }}</div>
                <!-- note in place of start / adjust if /initiateAFITMoveSE is switched off again (flag in
                     utils/sessionActions.js); cancelling a pending move always stays available -->
                <div v-if="!afitMoveToHeAvailable" class="text-brand p-3">{{ $t('afit_move_he_unavailable') }}</div>
                <div>
                  <div class="row" v-if="afitMoveToHeAvailable">
                    <div class="w-25 p-2 text-right">{{ $t('Amount_To_Move_Daily') }}</div>
                    <input type="number" id="afit-move-to-se" name="afit-move-to-se" ref="afit-move-to-se"
                      min="0.1" step="0.001" class="form-control-lg w-50 p-2">
                  </div>
                  <div class="text-brand text-center" v-if="afit_se_move_error_proceeding">
                    {{ afit_se_move_err_msg }}
                  </div>
                  <div class="row" v-if="userPDAfit.user">
                    <div class="w-25"></div>
                    <button v-if="afitMoveToHeAvailable" v-on:click="proceedMoveToSE" :disabled="initiateInProgress" class="btn btn-brand border wallet-action-proceed">{{ $t('adjust_amount')
                    }}</button>
                    <button v-on:click="cancelMoveToSE" :disabled="initiateInProgress" class="btn btn-brand border wallet-action-proceed">{{
                      $t('Cancel_Transfer') }}</button>
                  </div>
                  <div class="row" v-else-if="afitMoveToHeAvailable">
                    <div class="w-25"></div>
                    <button v-on:click="proceedMoveToSE" :disabled="initiateInProgress" class="btn btn-brand border wallet-action-proceed">{{ $t('Proceed')
                    }}</button>
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <div v-if="initiateInProgress">
                      <i class="fas fa-spin fa-spinner"></i>{{ $t('processing') }}
                    </div>
                  </div>
                </div>

              </div>
            </div>

            <div v-else-if="afitActivityMode == BUY_AFIT_STEEM" :key="afitFormKey">
              <!-- /confirmBuyAction is disabled server side (security maintenance after 2026-10-21) -->
              <div v-if="!buyAfitAvailable" class="text-center text-brand p-3">{{ $t('buy_afit_unavailable') }}</div>
              <div v-else class="text-center grid p-2">
                <div class="row">
                  <span class="text-brand text-center w-100" v-html="$t('notice_buy_afit')">
                  </span>
                </div>
                <div class="row">
                  <div class="w-25 p-2 text-right" :value="this.defaultAfit">{{ $t('AFIT_Amount_To_Buy') }}</div>
                  <input type="number" id="afit-amount-buy" name="afit-amount-buy" ref="afit-amount-buy"
                    class="form-control-lg w-50 p-2" v-model="afitBuyAmount">
                </div>
                <div class="row">
                  <div class="w-25 p-2 text-right">{{ $t('STEEM_Amount_To_Pay') }}</div>
                  <input type="number" id="steem-amount-pay" name="steem-amount-pay" ref="steem-amount-pay"
                    class="form-control-lg w-50 p-2" readonly="readonly" :value="this.getMatchingSTEEM()">
                </div>
                <div class="text-brand text-center" v-if="afit_buy_error_proceeding">
                  {{ this.afit_buy_err_msg }}
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <button v-on:click="proceedBuyAFIT" class="btn btn-brand btn-lg w-50 border">{{ $t('Proceed')
                  }}</button>
                </div>
                <div class="row">
                  <div class="w-25"></div>
                  <div v-if="checkingBought" id="checking_buy" class="w-50 text-brand">
                    <i class="fas fa-spin fa-spinner"></i>{{ $t('confirming_buy_transaction') }}
                  </div>
                  <div v-else-if="transConfirmed" class="w-50 text-brand">
                    {{ $t('trans_confirmed') }}
                  </div>
                </div>
              </div>
            </div>

            <!-- your own wallet only: the server exchanges for the SESSION user, so showing this on
                 someone else's wallet (e.g. via ?action=set_funds_pass) would mislead -->
            <div v-else-if="afitActivityMode == EXCHANGE_AFIT_STEEM && !nonAuthUser">
              <!-- No funds password any more: the exchange is authorised by the login session
                   (server: checkHdrs + key-rotation gate). Every funds password is treated as
                   known to the attacker since 2026-10-21, so it protected nothing. -->
              <transition name="fade" v-if="pendingTokenSwap == ''">
                <div class="text-center grid p-2">
                  <div class="p-3 row">
                    <div class="col-md-6 d-inline-block pt-3 text-md-right">
                      <a href="#" data-toggle="modal" class="text-brand p-3" data-target="#exchangeQueueModal">
                        <i class="fas fa-list-ol"></i> {{ $t('Exchange_Queue') }}
                      </a>
                    </div>
                    <div class="col-md-6 d-inline-block pt-3 text-md-left">
                      <a href="#" data-toggle="modal" class="text-brand p-3" data-target="#exchangeHistoryModal">
                        <i class="fas fa-history"></i> {{ $t('My_History') }}
                      </a>
                    </div>
                  </div>
                  <div>{{ $t('wallet.exchange_title') }}</div>
                  <div>{{ $t('wallet.step3_desc1') }}</div>
                  <div>{{ $t('wallet.step3_desc2') }}</div>
                  <span class="afit-ex-option border border-danger p-2 m-2 btn-brand">
                    <input type="radio" id="afit_exchange_5" value="50" v-model="afit_val_exchange">
                    <label for="afit_exchange_5">50 {{ $t('AFIT_Token') }} {{ $t('Tokens') }}</label>
                  </span>
                  <span class="afit-ex-option border border-danger p-2 m-2 btn-brand">
                    <input type="radio" id="afit_exchange_10" value="100" v-model="afit_val_exchange">
                    <label for="afit_exchange_10">100 {{ $t('AFIT_Token') }} {{ $t('Tokens') }}</label>
                  </span>
                  <br>
                  <span class="afit-ex-option border border-danger p-2 m-2 btn-brand">
                    <input type="radio" id="afit_exchange_15" value="150" v-model="afit_val_exchange">
                    <label for="afit_exchange_15">150 {{ $t('AFIT_Token') }} {{ $t('Tokens') }}</label>
                  </span>
                  <span class="afit-ex-option border border-danger p-2 m-2 btn-brand">
                    <input type="radio" id="afit_exchange_20" value="200" v-model="afit_val_exchange">
                    <label for="afit_exchange_20">200 {{ $t('AFIT_Token') }} {{ $t('Tokens') }}</label>
                  </span>
                  <br>
                  <span><i>{{ $t('You_are_exchanging') }} {{ afit_val_exchange }} {{ $t('AFIT_Token') }} {{ $t('Tokens')
                  }} {{ $t('for') }} {{ afit_exch_matching_perc }} % {{ $t('extra_upvote') }}
                      <!--<br/> ({{ $t('net_profit_approx') }} ${{ (afit_val_exchange * 0.036).toFixed(2) }})-->
                      </i></span>
                  <div class="row" v-if="error_swap != ''">
                    <div class="w-25"></div>
                    <span class="text-brand">{{ error_swap }}</span>
                  </div>
                  <div class="row" v-if="buyMore">
                    <div class="w-25"></div>
                    <div class="w-50">
                      <a href="#" class="btn btn-brand border p-2" v-on:click="moveAFITSEtoAFITPOWER">{{
                        $t('transfer_afit_from_he') }}</a>
                      <span class="text-brand">OR</span>
                      <a href="https://hive-engine.com/?p=market&t=AFIT" class="btn btn-brand border p-2">{{
                        $t('buy_afit_he') }}</a>
                    </div>
                  </div>
                  <div class="row">
                    <div class="w-25"></div>
                    <button v-on:click="exchangeTokensUpvote" class="btn btn-brand btn-lg w-50 border">{{ $t('Exchange')
                    }}</button>
                  </div>
                  <div class="row" v-if="performingSwap">
                    <div class="w-25"></div>
                    <div id="performing_swap">
                      <i class="fas fa-spin fa-spinner"></i>
                    </div>
                  </div>
                  <div class="row" v-if="swapResult != ''">
                    <div class="w-25"></div>
                    <div id="swap_result" class="text-brand"><i>
                        {{ swapResult }}
                      </i></div>
                  </div>
                </div>
              </transition>
              <!--<transition name="fade" v-else-if="pendingTokenSwapTransCount > 30" >
				  <div class="text-center grid font-weight-bold p-2">
					  There are no more spots during this round for exchanging AFIT tokens to STEEM Upvotes.
					  Please try again on the following voting cycle.
				  </div>
				</transition>-->
              <transition name="fade" v-else>
                <div class="text-center grid font-weight-bold p-2">
                  <div class="p-3">
                    <a href="#" data-toggle="modal" class="text-brand p-3" data-target="#exchangeQueueModal">
                      <i class="fas fa-list-ol"></i> {{ $t('Exchange_Queue') }}
                    </a>
                    <a href="#" data-toggle="modal" class="text-brand p-3" data-target="#exchangeHistoryModal">
                      <i class="fas fa-history"></i> {{ $t('My_History') }}
                    </a>
                  </div>
                  <div>{{ $t('You_have_scheduled') }} {{ pendingTokenSwap.paid_afit }} {{
                    $t('afit_steem_exchange_in_progress') }}</div>
                  <div class="text-brand" v-if="topHolder(user.account.name)">{{ $t('top_afitx_holder_pending_ex') }}
                  </div>
                  <div class="text-brand" v-else>
                    <div v-if="userAFITXRank < 100">
                      {{ $t('afitx_bal_rank') }} {{ userAFITXRank }}. {{ $t('you_need') }} {{ minJoinTopHolders() }} {{
                        $t('min_missing_afitx_prio') }}
                    </div>
                    <div v-if="userTokenSwapPending && userTokenSwapPending.order">{{ $t('current_no_queue') }} {{ userTokenSwapPending.order }}. {{
                      $t('exchange_projected_time').replace('ROUND_COUNT', userTokenSwapPending.reward_round) }}</div>
                    <!-- not in the queue list just loaded (e.g. that request failed): no blank number -->
                    <div v-else>{{ $t('exchange_queue_updating') }}</div>
                  </div>
                  <div>{{ $t('upvote_notice') }}</div>
                  <small>{{ $t('afitx_data_update_notice') }}</small>
                </div>
              </transition>
              <ExchangeQueue :transList="tokenSwapQueue.pendingTransactions || []" :user="targetUserWallet"
                :topAFITXList="topAFITXHolders" />
              <ExchangeHistory :transList="userTokenSwapHistory.userTokenSwapHist" />
            </div>

          </transition>
        </div>


        <div class="row text-center row-sep" v-if="false">
          <div class="col-md-6 row-sep-in" v-if="cur_bchain == 'STEEM'">
            <h5 class="token-title"><img src="/img/STEEM.png" class="mr-2 token-logo" alt="">{{ $t('Your_Steem_Balance') }}
            </h5>
            <div class="mb-4 font-weight-bold">
              <div class="p-2">{{ this.renderSteemPower(2) }} {{ $t('STEEM_POWER_CAPS') }} | {{
                this.renderBalance(this.cur_bchain) }} | {{ this.renderSBDBalance(this.cur_bchain) }}</div>
              <div class="p-2">
                UNDER SAVINGS: </div>
              <div class="p-2">{{ this.renderSavings(this.cur_bchain) }} | {{ this.renderSBDSavings(this.cur_bchain) }}
              </div>

              <div class="row">
                <div class="p-2 col-md-6" id="ttip-area">
                  <small><i>{{ $t('STEEM_POWER_BREAKDOWN') }}: {{ this.renderSteemPower(1) }} ({{ $t('Owned_SP') }}) +
                      {{ this.renderSteemPower(3) }} ({{ $t('Received_SP') }}) - {{ this.renderSteemPower(4) }} ({{
                        $t('Delegated_SP') }}) - {{ this.renderSteemPower(5) }} ({{ $t('Powering_Down_Amount')
                      }})</i></small>
                </div>
              </div>

            </div>
          </div>
          <div class="col-md-6 row-sep-in" v-else-if="cur_bchain == 'HIVE'">
            <h5 class="token-title"><img src="/img/HIVE.png" class="mr-2 token-logo" alt="">{{ $t('Your_Hive_Balance') }}</h5>
            <div class="mb-4 font-weight-bold">
              <div class="p-2">{{ this.renderSteemPower(2) }} {{ $t('HIVE_POWER_CAPS') }} | {{
                this.renderBalance(this.cur_bchain) }} | {{ this.renderSBDBalance(this.cur_bchain) }}</div>
              <div class="p-2">
                UNDER SAVINGS: </div>
              <div class="p-2">{{ this.renderSavings(this.cur_bchain) }} | {{ this.renderSBDSavings(this.cur_bchain) }}
              </div>

              <div class="row">
                <div class="p-2 col-md-6" id="ttip-area">
                  <small><i>{{ $t('HIVE_POWER_BREAKDOWN') }}: {{ this.renderSteemPower(1) }} ({{ $t('Owned_HP') }}) +
                      {{ this.renderSteemPower(3) }} ({{ $t('Received_HP') }}) - {{ this.renderSteemPower(4) }} ({{
                        $t('Delegated_HP') }}) - {{ this.renderSteemPower(5) }} ({{ $t('Powering_Down_Amount')
                      }})</i></small>
                </div>
              </div>

            </div>
          </div>
          <div class="col-md-6 row-sep-in" v-else-if="cur_bchain == 'BLURT'">
            <h5 class="token-title"><img src="/img/BLURT.png" class="mr-2 token-logo" alt="">{{ $t('Your_Blurt_Balance') }}
            </h5>
            <div class="mb-4 font-weight-bold">
              <div class="p-2">{{ this.renderSteemPower(2) }} {{ $t('BLURT_POWER_CAPS') }} | {{
                this.renderBalance(this.cur_bchain) }}</div>

              <div class="p-2">
                UNDER SAVINGS: </div>
              <div class="p-2">{{ this.renderSavings(this.cur_bchain) }} </div>

              <div class="row">
                <div class="p-2 col-md-6" id="ttip-area">
                  <small><i>{{ $t('BLURT_POWER_BREAKDOWN') }}: {{ this.renderSteemPower(1) }} ({{ $t('Owned_BP') }}) +
                      {{ this.renderSteemPower(3) }} ({{ $t('Received_BP') }}) - {{ this.renderSteemPower(4) }} ({{
                        $t('Delegated_BP') }}) - {{ this.renderSteemPower(5) }} ({{ $t('Powering_Down_Amount')
                      }})</i></small>
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>



      <!-- transaction history -->
      <div id="transactionHistory" class="history mx-auto">
        <div class="wallet-history-header">
          <h3>{{ $t('Transaction_History') }}</h3>
          <button class="btn btn-brand wallet-history-sort" type="button" @click="historyNewestFirst = !historyNewestFirst">
            <i class="fas fa-sort-amount-down" :class="{ 'fa-flip-vertical': !historyNewestFirst }"></i>
            {{ historyNewestFirst ? $t('Newest_first') : $t('Oldest_first') }}
          </button>
        </div>

        <div class="wallet-history-columns">
          <section class="wallet-history-column">
            <h4>{{ $t('AFIT_Transaction_History') }}</h4>
            <div class="wallet-transaction-list">
              <Transaction v-for="transaction in visibleAfitTransactions" :key="transaction._id || transaction.id || transaction.date + '-' + transaction.token_count" :transaction="transaction" />
            </div>
            <div class="text-center">
              <small class="text-muted" v-if="sortedAfitTransactions.length === 0">{{ $t('No_transactions_notice') }}</small>
              <template v-else>
                <button v-if="afitHistoryLimit < sortedAfitTransactions.length" class="btn btn-brand wallet-show-more" type="button" @click="afitHistoryLimit += 50">
                  {{ $t('Show_more') }}
                </button>
                <button v-if="afitHistoryLimit > 50" class="btn btn-brand wallet-show-more" type="button" @click="afitHistoryLimit = 50">
                  {{ $t('Show_less') }}
                </button>
              </template>
            </div>
          </section>

          <section class="wallet-history-column">
            <h4>{{ $t('HIVE_Transaction_History') }}</h4>
            <div v-if="hiveHistoryLoading" class="text-center wallet-history-status">
              <i class="fas fa-spin fa-spinner text-brand"></i>
            </div>
            <div v-else class="wallet-transaction-list">
              <article v-for="transaction in visibleHiveTransactions" :key="transaction.id" class="acti-shadow card p-3 my-2 hive-transaction-card">
                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <h4 class="mb-0" :class="transaction.direction">{{ transaction.amount }}</h4>
                    <small class="text-muted">{{ $t('Type') }}: {{ transaction.label }}</small>
                  </div>
                  <small class="text-muted text-right" :title="formatHistoryDate(transaction.date)">{{ $getTimeDifference(transaction.date) }}</small>
                </div>
                <div v-if="transaction.counterparty" class="mt-2">
                  <small class="text-muted">{{ transaction.counterpartyLabel }}: </small>
                  <span>@{{ transaction.counterparty }}</span>
                </div>
                <p v-if="transaction.memo" class="font-italic mb-0 mt-2 text-center">{{ transaction.memo }}</p>
              </article>
            </div>
            <div class="text-center">
              <small class="text-muted" v-if="!hiveHistoryLoading && sortedHiveTransactions.length === 0">{{ $t('No_transactions_notice') }}</small>
              <template v-else>
                <button v-if="hiveHistoryLimit < sortedHiveTransactions.length" class="btn btn-brand wallet-show-more" type="button" @click="hiveHistoryLimit += 50">
                  {{ $t('Show_more') }}
                </button>
                <button v-if="hiveHistoryLimit > 50" class="btn btn-brand wallet-show-more" type="button" @click="hiveHistoryLimit = 50">
                  {{ $t('Show_less') }}
                </button>
              </template>
            </div>
          </section>
        </div>
      </div>
      <TopHolders :user="targetUserWallet" :holdersList="afitHoldersList" />
      <TopHoldersX :user="targetUserWallet" :holdersList="afitxHoldersList" />

      <!-- New HIVE Top Holders Modal -->
      <GenericTopHoldersModal
      modal-id="topHiveHoldersModal"
      coin-type="HIVE"
      balance-type="balance"
      :user="targetUserWallet"
      modal-title-key="top_hive_holders_title"
      token-logo-path="/img/HIVE.png"
      balance-display-name-key="Hive_Bal"
      coin-symbol-key="HIVE"
      :divisor="1000"
      :precision="3"
    />

    <!-- New HBD Top Holders Modal -->
    <GenericTopHoldersModal
      modal-id="topHbdHoldersModal"
      coin-type="HBD"
      balance-type="balance"
      :user="targetUserWallet"
      modal-title-key="top_hbd_holders_title"
      token-logo-path="/img/HIVE.png"
      balance-display-name-key="HBD_Bal"
      coin-symbol-key="HBD"
      :divisor="1000"
      :precision="3"
    />

    <!-- New HP (Vests) Top Holders Modal -->
     <GenericTopHoldersModal
      modal-id="topHpHoldersModal"
      coin-type="VESTS"
      balance-type="hp_vests"
      :user="targetUserWallet"
      modal-title-key="top_hp_holders_title"
      token-logo-path="/img/HIVE.png"
      :divisor="hivePerVestsRatio"
      :precision="3"
      balance-display-name-key="HP_Bal"
      coin-symbol-key="HP"
    />

      <SwapTokenModal :swapWidgetUrl="swapWidgetUrl" />

    </div>

    <!-- show spinner while loading -->
    <div :class="smallScreenClasses" class="container mt-5 pb-5 pt-5" v-else-if="loading">
      <div class="text-center">
        <h1 class="mb-4 h3">{{ $t('Wallet') }}</h1>
        <i class="fas fa-spinner fa-3x fa-spin text-brand"></i>
      </div>
    </div>
    <div :class="smallScreenClasses" class="container mt-5 pb-5 pt-5" v-else>
      <!-- account balance -->
      <div class="text-center p-5">
        <h1 class="mb-4 h3">{{ $t('Wallet') }}</h1>
        <div class="row pb-3">
          <div class="text-center text-brand w-100 lead">
            {{ $t('login_required_wallet') }}
          </div>
        </div>
        <div class="row pb-3">
          <div class="w-50">
            <a href="#" data-toggle="modal" data-target="#loginModal" @click="showModalFunc"
              class="btn btn-brand btn-lg w-75">{{ $t('Login') }}</a>
          </div>
          <div class="w-50">
            <a href="/signup" class="btn btn-brand btn-lg w-75">{{ $t('Sign_Up') }}</a>
          </div>
        </div>
      </div>
    </div>

    <pendingRewardsModal :pendingRewards="pendingRewards" :username="user" />
    <LoginModal v-if="showModal" @close="showModal = false" @login-successful="refreshAllWalletData" />

    <client-only>
      <div>
        <notifications :group="'success'" :position="'top center'" :classes="'vue-notification success'" />
        <notifications :group="'warn'" :position="'top center'" :classes="'vue-notification warn'" />
        <notifications :group="'error'" :position="'top center'" :classes="'vue-notification error'" />
      </div>
    </client-only>
    <Footer />
  </div>
</template>

<script>
import LoginModal from '~/components/LoginModal'
import NavbarBrand from '~/components/NavbarBrand'
import Transaction from '~/components/Transaction'
import SbiHighlight from '~/components/SbiHighlight'
import Footer from '~/components/Footer'
import steem from 'steem'

import hive from '@hiveio/hive-js'
import blurt from '@blurtfoundation/blurtjs'

import ExchangeQueue from '~/components/ExchangeQueueModal'
import ExchangeHistory from '~/components/ExchangeHistoryModal'
import SSC from 'sscjs'
import { heTokenPriceHive, bscValuesUSD, neededPrices, metricsSymbols, failPending, metricsAfterFetch } from '~/utils/walletTotal'

import Countdown from 'vuejs-countdown'

import TopHolders from '~/components/TopHoldersModal'
import TopHoldersX from '~/components/TopHoldersXModal'
import SwapTokenModal from '~/components/SwapTokenModal'
import ListHeadingSection from '~/components/ListHeadingSection'

import pendingRewardsModal from '~/components/PendingRewardsModal'

import VueScrollTo from 'vue-scrollto' // for smooth scrolling

import GenericTopHoldersModal from '@/components/GenericTopHoldersModal.vue';

const hsc = new SSC(process.env.hiveEngineRpc);

const tokensNonStakable = ['AFITX', 'AFIT', 'SWAP.HIVE', 'SWAP.BLURT'];
const tokensOfInterest = ['SPORTS', 'PAL', 'APX', 'BEE', 'POSH', 'LEO'].concat(tokensNonStakable);
// chains that get "no account on this chain"; anything else in localStorage reads Hive
const NOTICE_CHAINS = ['BLURT', 'STEEM'];

import { mapGetters } from 'vuex'

import Web3 from 'web3';

import badActors from '~/utils/BadActorList';
import { bscAddress } from '~/utils/bscAddress';
import { looksLikeKey } from '~/utils/keyShape';
import { chainAmount, tokenAmount } from '~/utils/tokenAmount'
import escapeHtml from '~/utils/escapeHtml'
import { isValidHiveAccountName } from '~/utils/hiveAccount';
import { requestAfitExchange, exchangeErrorText } from '~/utils/afitExchange';
import { AFIT_TIPS_AVAILABLE, AFIT_MOVE_TO_HE_AVAILABLE, BUY_AFIT_AVAILABLE, BSC_BRIDGE_AVAILABLE, requestCancelAfitMove, validateAfitTip, requestAfitTip, requestAfitMoveToHe, sessionActionErrorText, afitAmountError } from '~/utils/sessionActions';
import AutocompleteUsernameInput from '~/components/AutocompleteUsernameInput';

let web3 = new Web3(process.env.web3Node);

const minABI = [
  // balanceOf
  {
    constant: true,
    inputs: [{ name: "_owner", type: "address" }],
    name: "balanceOf",
    outputs: [{ name: "balance", type: "uint256" }],
    type: "function",
  },
];

//fetch AFIT, AFITX, & LP token addresses
const afitTokenAddress = process.env.afitTokenBSC;
const afitxTokenAddress = process.env.afitxTokenBSC;
const afitBNBLPTokenAddress = process.env.afitBNBLPTokenBSC;
const afitxBNBLPTokenAddress = process.env.afitxBNBLPTokenBSC;

const afitContract = new web3.eth.Contract(minABI, afitTokenAddress);
const afitxContract = new web3.eth.Contract(minABI, afitxTokenAddress);
const afitBNBLPContract = new web3.eth.Contract(minABI, afitBNBLPTokenAddress);
const afitxBNBLPContract = new web3.eth.Contract(minABI, afitxBNBLPTokenAddress);

// what the HiveSigner links below come back with (/wallet?op=...&status=success)
const RETURN_OPS = ['claim rewards', 'transfer', 'power up', 'delegate', 'power down', 'cancel power down'];
const RETURN_OP_KEYS = ['Move_AFIT_to_Wallet', 'Power_up_token', 'delegate_token', 'undelegate_token', 'Power_down_token', 'Transfer_token', 'Withdraw_token'];

export default {
  head() {
    return {
      title: `Actifit user wallet - Actifit.io`,
      meta: [
        { hid: 'description', name: 'description', content: `View AFIT token balance, transactions, and earnings on Actifit — manage your move-to-earn crypto rewards.` },
        { hid: 'ogdescription', property: 'og:description', content: `View AFIT token balance and transactions on Actifit.` },
        { hid: 'ogtitle', property: 'og:title', content: 'Actifit User Wallet - Actifit.io' },
        { name: 'robots', content: 'noindex, nofollow' }
      ]
    }
  },
  data() {
    return {
      showModal: false,
      //isClaimableDataAvailableTEMP: false,
      swapWidgetUrl: '',
      tipInProgress: false,
      tipError: '',
      claiming_rewards: false,
      observerSet: false,
      detailsViewable: false,
      tokenSort: 'symbol',//default sort by token name
      tsortDir: 1,//1 asc -1 desc
      CLOSED_MODE: 0,
      TRANSFER_FUNDS: 1,
      POWERUP_FUNDS: 2,
      POWERDOWN_FUNDS: 3,
      WITHDRAW_FUNDS: 4,
      DELEGATE_FUNDS: 5,
      DELEGATE_RCS: 6,
      TRANSFER_BSC: 10,
      SHOW_CLAIMABLE_REW: 11,
      showBSCDetails: 12,
      TRANSFER_FUNDS_SAVINGS: 13,
      REMOVE_FUNDS_SAVINGS: 14,
      afitTokenAddress: '',
      afitxTokenAddress: '',
      afitBNBLPTokenAddress: '',
      afitxBNBLPTokenAddress: '',
      EXCHANGE_AFIT_STEEM: 1,
      MOVE_AFITX_SE_HE: 6,
      MOVE_AFITX_HE_SE: 7,
      MOVE_AFIT_SE_HE: 8,
      MOVE_AFIT_HE_SE: 9,
      MOVE_AFIT_SE: 2,
      BUY_AFIT_STEEM: 3,
      INIT_AFIT_TO_SE: 4,
      INIT_AFIT_TIP: 5,
      powerDownRateVal: '',
      powerDownWithdrawDate: '',
      steemPower: 0,
      effectiveSteemPower: 0,
      delegatedSteemPower: 0,
      receivedSteemPower: 0,
      hbdValue: 0,
      hiveValue: 0,
      afitValue: 0,
      afitxValue: 0,
      afitBSCValue: 0,
      afitxBSCValue: 0,
      claimSP: '',
      claimSTEEM: '',
      claimVests: '',
      claimSBD: 0,
      claimWindow: '',
      fundActivityMode: 0,
      afitActivityMode: 0,
      transferType: 'HIVE',
      error_proceeding: '',
      error_msg: '',
      afit_se_move_error_proceeding: '',
      performingSwap: false,
      error_swap: '',
      swapResult: '',
      movingFunds: false,
      movingAFIT: false,
      movingAFITX: false,
      checkingBought: false,
      transConfirmed: false,
      target_buy_account: 'actifit.buy',
      properties: '', //handles the Steem BC properties
      //disabled server side since the 2026-10-21 incident -> the panels show a note instead
      afitTipsAvailable: AFIT_TIPS_AVAILABLE,
      afitMoveToHeAvailable: AFIT_MOVE_TO_HE_AVAILABLE,
      buyAfitAvailable: BUY_AFIT_AVAILABLE,
      bscBridgeAvailable: BSC_BRIDGE_AVAILABLE,
      screenWidth: 1200,
      afit_val_exchange: 50,
      afit_exch_matching_perc: 10,
      afitPrice: 0.036,
      afitBSCPrice: 0.01,
      afitxBSCPrice: 1,
      pendingTokenSwap: '',
      pendingSavingsWithdrawals: [],
      transfer_amount: 1,
      min_tokens_required: 10000,
      pendingTokenSwapTransCount: 0,
      tokenSwapQueue: { pendingTransactions: [] },
      userTokenSwapHistory: '',
      topAFITXHolders: '',
      userTokenSwapPending: '',
      runningInterval: '',
      afit_se_balance: 0,
      afitx_se_balance: 0,

      afit_he_balance: 0,
      afitx_he_balance: 0,

      afitBalanceBSC: 0,
      afitxBalanceBSC: 0,
      afitBNBLPBalanceBSC: 0,
      afitxBNBLPBalanceBSC: 0,

      userAddedTokens: 0,
      steemPrice: 0.1,
      sbdPrice: 0.1,
      hivePrice: 0.1,
      hbdPrice: 0.1,
      blurtPrice: 0.01,
      defaultAfit: 100,
      afit_buy_error_proceeding: false,
      afit_buy_err_msg: '',
      afitBuyAmount: this.defaultAfit,
      claimableSETokens: [],
      tokenOfInterestPrecision: [],
      tokenPrecision: {}, // decimals of each held Hive-Engine token
      claimingTokens: false,
      tokensOfInterestBal: [],
      tokenMetrics: [],
      initiateInProgress: false,
      userPDAfit: '',
      countDownReady: false,
      nextAfitPDTarget: '',
      afitPowerDownText: '',
      showAfitxInfo: false,
      totalAccountValue: 0,
      totalAccountValueSteem: 0,
      // false until formattedTotAccountVal has run on real prices
      totalAccountValueReady: false,
      // 'loading' | 'ok' | 'failed' - the price defaults above are placeholders, and
      // a total computed on them is wrong, so the total waits for these
      priceStatus: { afit: 'loading', hive: 'loading', hbd: 'loading', steem: 'loading', sbd: 'loading', blurt: 'loading' },
      tokenMetricsStatus: 'loading',
      lastGoodMetrics: null, // { account, metrics } from the last successful load
      detailCalculation: '',
      showDetailedCalc: false,
      userAFITXRank: -1,
      afitHoldersList: [],
      afitxHoldersList: [],
      buyMore: false,
      tokenActions: false,
      curTokenAction: '',
      selTokenUp: '',
      afit_se_power_error_proceeding: false,
      afit_se_power_err_msg: '',
      loading: true,
      walletDataRefreshing: false,
      acti_goog_ad_horiz_slim: { display: 'inline-block', width: '728px', height: '90px' },
      powerDownProcess: false,
      powerUpProcess: false,
      claimRewardsProcess: false,
      transferProcess: false,
      cur_bchain: 'HIVE',
      showPowerBreakdown: { HIVE: false },
      showHBDWithdrawalDetails: false,
      showHiveWithdrawalDetails: false,
      showHBDSavingsDetails: false,
      delegateProcess: false,
      loadingDeleg: false,
      rc_data: {},
      activeDelegations: [],
      activeRCDelegations: [],
      activeIncomingRCDelegations: [],
      cancellingDelegation: false,
      bsc_wallet_address: '',
      powerup_to: null, // what is typed as the power up recipient; null shows the own account
      signing: null, // the signing request that is still open
      bsc_wallet_typed: null, // what is being typed in the form; null shows the stored address
      error_wallet: '',
      extra_reward_arr: [
        { afit: 50, upvote: 10 },
        { afit: 100, upvote: 15 },
        { afit: 150, upvote: 20 },
        { afit: 200, upvote: 25 },
      ],
      //airdropResults: {},
      withdrawableTokens: ['SWAP.HIVE'], // proceedWithdrawToken always withdraws SWAP.HIVE
      withdrawableSpecialInstrs: {
        'SWAP.HIVE': '0.75% fee on withdrawals',
      },
      refreshinBal: false,
      afitHBDRate: process.env.afitHBDBridgeRate,
      pendingRewards: {},
      speed_up_on: true,
      rcDelgArray: [],
      show_only_tokens_interest: true,
      hide_small_balances: false,
      tokenSearch: '', // free-text token filter for the list toolbar
      visibleActionCount: 99, // how many secondary action pills fit before the "More" menu (set by measureQuickActions)
      moreOpen: false, // "More" overflow menu open state
      actionPillWidths: [], // cached widths of the secondary pills, measured once
      settings_set: false,
      user_settings: {},
      save_progress: false,
      heTokenBalances: [],
      heTokenDelegations: [],
      heTokenUnstakes: [],
      lastIPaymentRelative: '',
      hbdInterestRate: 0,
      remainingDays: 0,
      remainingHours: 100,//any positive value by default
      estimatedInterest: 0,
      displayUser: '',
      displayUserData: null,
      walletInitialized: false, // true once initWallet() has run (guards double-init)
      noAccountOnChain: '', // the non-Hive chain selected where this account does not exist
      accountStale: false, // a chain switch could not read the account: the one held is the previous chain's
      mountedDone: false, // true after mounted() finishes — lets the user watcher tell a post-mount login from the initial load
      profImgUrl: process.env.hiveImgUrl,
      // null = not known yet (never loaded, or the load failed). A balance can legitimately
      // be negative, so it is never used as a "loading" marker.
      userTokensWallet: null,
      // the AFIT balance fetch has finished (success or failure)
      tokensLoaded: false,
      // the last AFIT balance fetch failed; a previously loaded balance is kept
      tokensLoadFailed: false,
      badActors: badActors,
      badActorWarning: false,
      hiveTransactions: [],
      hiveHistoryLoading: false,
      historyNewestFirst: true,
      afitHistoryLimit: 50,
      hiveHistoryLimit: 50,
    }
  },
  components: {
    SbiHighlight,
    LoginModal,
    NavbarBrand,
    Transaction, // single transaction block
    Footer,
    ExchangeQueue,
    ExchangeHistory,
    Countdown,
    TopHolders,
    TopHoldersX,
    SwapTokenModal,
    pendingRewardsModal,
    ListHeadingSection,
    AutocompleteUsernameInput,
    GenericTopHoldersModal
  },
  computed: {
    ...mapGetters('steemconnect', ['user']),
    // the wallet's own user: the one in the URL, else the logged-in one
    walletUserName() {
      return this.displayUser || (this.user && this.user.account && this.user.account.name) || '';
    },
    ...mapGetters('steemconnect', ['stdLogin']),
    ...mapGetters(['userTokens', 'transactions', 'userRank', 'bchain']),
    // Secondary wallet actions (Transfer is the always-visible primary, rendered separately).
    // `short` shows in the pill, `full` is the tooltip and the label used inside the More menu.
    walletQuickActions() {
      return [
        { id: 'claimable', icon: 'fas fa-gift', short: this.$t('wa_claimable'), full: this.$t('Check_Claimable_Rewards'), run: () => this.showClaimableRewards() },
        { id: 'pending', icon: 'far fa-solid fa-hourglass', short: this.$t('wa_pending'), full: this.$t('Check_Pending_Rewards'), run: () => this.openPendingRewards() },
        { id: 'hp', icon: 'fas fa-donate', short: this.$t('wa_hp_deleg'), full: this.$t('FETCH_MY_DELEGATIONS'), run: () => this.fetchDelegations(false) },
        { id: 'rc', icon: 'fas fa-bolt', short: this.$t('wa_rc_deleg'), full: this.$t('FETCH_MY_RC_DELEGATIONS'), run: () => this.fetchRCDelegations(false) },
        { id: 'history', icon: 'fas fa-file-invoice', short: this.$t('wa_history'), full: this.$t('AFIT_Transaction_History'), run: () => this.scrollToTransactionHistory() },
        // stays available while the bridge is paused: this panel is where users save the BSC
        // address that drives their BSC balance rows; only moving tokens to BSC is gated
        { id: 'bsc', img: '/img/binance-logo.png', short: this.$t('wa_bsc'), full: this.$t('bsc_wallet'), run: () => this.showBSCAddress() },
      ];
    },
    overflowActions() {
      return this.walletQuickActions.slice(this.visibleActionCount);
    },
    // USD price of the selected chain's coin: liquid + staked balances are valued with it
    nativePrice() {
      return this.cur_bchain === 'STEEM' ? this.steemPrice : (this.cur_bchain === 'BLURT' ? this.blurtPrice : this.hivePrice);
    },
    // Until it loads, nativePrice is a placeholder (BLURT 0.01), and a failed fetch leaves
    // it there, so the USD value is shown only once the real price is in.
    nativePriceKnown() {
      return this.priceStatus[this.nativeSymbol.toLowerCase()] === 'ok';
    },
    powerUnit() {
      return this.cur_bchain === 'STEEM' ? 'SP' : (this.cur_bchain === 'BLURT' ? 'BP' : 'HP');
    },
    // native chain symbols, used so the search box can match the core main-chain rows
    nativeSymbol() {
      return this.cur_bchain === 'STEEM' ? 'STEEM' : (this.cur_bchain === 'BLURT' ? 'BLURT' : 'HIVE');
    },
    nativeStable() {
      // BLURT has no stable row, so it must not contribute a searchable symbol to the group
      return this.cur_bchain === 'STEEM' ? 'SBD' : (this.cur_bchain === 'BLURT' ? '' : 'HBD');
    },
    // true when a search is active but nothing (static or engine) matches — drives the empty state
    noSearchMatches() {
      if (!(this.tokenSearch || '').trim()) return false;
      return !this.matchesTokenSearch('AFIT')
        && !this.groupMatchesSearch([this.nativeSymbol, this.powerUnit, this.nativeStable])
        && !this.groupMatchesSearch(['AFIT', 'AFITX', 'BNB', 'LP'])
        && !this.engineHasSearchMatch();
    },
    isCoreAfitActionOpen() {
      return [
        this.MOVE_AFITX_SE_HE,
        this.MOVE_AFITX_HE_SE,
        this.MOVE_AFIT_SE_HE,
        this.MOVE_AFIT_HE_SE,
        this.showBSCDetails
      ].includes(this.afitActivityMode);
    },
    isCoreFundActionOpen() {
      // The claimable-rewards panel is only "open" while there is data to show. A
      // successful claim zeroes the amounts (isClaimableDataAvailable → false),
      // collapsing the reward content; gate the shared Close button on the SAME
      // condition so it disappears WITH the content instead of lingering as an
      // orphaned button once the section has emptied.
      if (this.fundActivityMode === this.SHOW_CLAIMABLE_REW) {
        return this.isClaimableDataAvailable;
      }
      return [
        this.TRANSFER_FUNDS,
        this.POWERUP_FUNDS,
        this.POWERDOWN_FUNDS,
        this.WITHDRAW_FUNDS,
        this.DELEGATE_FUNDS,
        this.DELEGATE_RCS,
        this.TRANSFER_BSC,
        this.TRANSFER_FUNDS_SAVINGS,
        this.REMOVE_FUNDS_SAVINGS
      ].includes(this.fundActivityMode);
    },
    isAfitActionOpen() {
      return [
        this.MOVE_AFIT_SE,
        this.INIT_AFIT_TIP,
        this.INIT_AFIT_TO_SE,
        this.BUY_AFIT_STEEM,
        this.EXCHANGE_AFIT_STEEM
      ].includes(this.afitActivityMode);
    },
    sortedAfitTransactions() {
      return this.sortHistoryEntries(this.transactions || []);
    },
    visibleAfitTransactions() {
      return this.sortedAfitTransactions.slice(0, this.afitHistoryLimit);
    },
    sortedHiveTransactions() {
      return this.sortHistoryEntries(this.hiveTransactions);
    },
    visibleHiveTransactions() {
      return this.sortedHiveTransactions.slice(0, this.hiveHistoryLimit);
    },
    //convert VESTS to HIVE
    hivePerVestsRatio() {
      if (this.properties && this.cur_bchain === 'HIVE' &&
          this.properties.total_vesting_fund_hive &&
          this.properties.total_vesting_shares) {
        const totalVestingFundHive = Number(this.properties.total_vesting_fund_hive.split(' ')[0]);
        const totalVestingShares = Number(this.properties.total_vesting_shares.split(' ')[0]);
        if (totalVestingShares > 0) {
          //console.log('hivepervests:'+(totalVestingFundHive / totalVestingShares))
          return totalVestingFundHive / totalVestingShares;
        }
      }
      return 1; // Default to 1 if properties aren't loaded or chain is not HIVE, or division by zero
    },
    isKeychainLogin() {
      return localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain
    },
    textualDisplayTitle() {
      return this.displayUser + ' \'s ' + this.$t('Wallet');
      //return '<div class="user-wallet-avatar group-class" :style="\'background-image: url(' + this.profImgUrl + '/u/' + this.displayUser + '/avatar)\'"></div>' + this.displayUser +' \'s ' + this.$t('Wallet');
    },
    textualTitle() {
      if (!this.user || !this.user.account) return this.$t('Wallet');
      return this.user.account.name + ' \'s ' + this.$t('Wallet');
      //return '<div class="user-wallet-avatar group-class" :style="\'background-image: url(' + this.profImgUrl + '/u/' + this.user.account.name + '/avatar)\'"></div>' + this.user.account.name +' \'s ' + this.$t('Wallet');
    },
    nonAuthUser() {
      if (!this.displayUser || this.displayUser == '') {
        if (this.user)
          return false;
        else {
          return true;
        }
      } else {
        if (this.user && this.user.account) {
          if (this.displayUser != this.user.account.name) {
            return true;
          } else {
            return false;
          }
        }
      }
      return true;
    },
    targetUserWallet() {
      if (this.displayUser) {
        return this.displayUser;
      }
      if (this.user && this.user.account && this.user.account.name) {
        return this.user.account.name;
      }
      return '';
    },
    isHiveauthLogin() {
      return localStorage.getItem('acti_login_method') == 'hiveauth'
    },
    // a new form for every mode and account: typed amounts and keys stay with neither
    afitFormKey() {
      return this.afitActivityMode + (this.user && this.user.account ? this.user.account.name : '');
    },
    isStdLogin() {
      return localStorage.getItem('std_login')
    },
    afitBalanceKnown() {
      return this.userTokensWallet !== null;
    },
    afitValueUSD() {
      // an unknown AFIT balance counts as 0 in the totals (the card says it is not included)
      if (!this.afitBalanceKnown) return '0';
      return this.numberFormat(parseFloat(this.userTokensWallet) * this.afitPrice, 2);
    },
    // BSC holdings, valued at the Actifit/Hive-Engine prices (see utils/walletTotal.js)
    bscValues() {
      return bscValuesUSD({
        afitBSC: this.afitBalanceBSC, afitxBSC: this.afitxBalanceBSC,
        afitPriceUSD: this.afitPrice, afitxPriceHive: this.afitxHEPrice, hivePriceUSD: this.hivePrice
      });
    },
    afitBSCValueUSD() {
      return this.bscValues.afit;
    },
    afitxBSCValueUSD() {
      return this.bscValues.afitx;
    },
    // AFITX Hive-Engine market price, in HIVE; 0 when there is none
    afitxHEPrice() {
      return heTokenPriceHive('AFITX', this.tokenMetrics);
    },
    neededPrices() {
      return neededPrices(this.cur_bchain, this.displayUserData, this.claimSBD);
    },
    // 'ready' | 'loading' | 'failed': the hero shows the total, a spinner, or a dash
    totalValueStatus() {
      if (this.tokenMetricsStatus === 'failed' || this.neededPrices.some(k => this.priceStatus[k] === 'failed')) return 'failed';
      return this.totalAccountValueReady ? 'ready' : 'loading';
    },
    hbdValueUSD() {
      if (!this.displayUserData) return '0.00';
      return this.numberFormat(parseFloat(this.displayUserData.hbd_balance) * this.hbdPrice, 2)
    },
    hiveValueUSD() {
      if (!this.displayUserData) return '0.00';
      return this.numberFormat((parseFloat(this.displayUserData.balance) + parseFloat(this.steemPower)) * this.nativePrice, 2);
    },
    totalBalanceUSD() {
      //calculate full balance HE tokens
      let heUSDVals = this.heTokenBalances.reduce((accumulator, currentValue) => accumulator + parseFloat(currentValue), 0);
      return this.numberFormat(
        (parseFloat(this.afitValueUSD) +
          parseFloat(this.hbdValueUSD) +
          parseFloat(this.hiveValueUSD) +
          parseFloat(heUSDVals) +
          parseFloat(this.afitBSCValueUSD) +
          parseFloat(this.afitxBSCValueUSD)
        ).toFixed(3), 3)
    },
    formattedSteemTotVal() {
      return this.numberFormat(this.totalAccountValueSteem, 3) + ' ' + this.cur_bchain;
    },
    formattedUserAfit() {
      if (!this.afitBalanceKnown) return '— AFIT';
      return this.numberFormat((parseFloat(this.userTokensWallet) + parseFloat(this.userAddedTokens)).toFixed(3), 3) + " AFIT";
    },
    formattedUserAfitSE() {
      return this.numberFormat(parseFloat(this.afit_se_balance), 3) + " AFIT S-E";
    },
    formattedUserAfitHE() {
      return this.numberFormat(parseFloat(this.afit_he_balance), 3) + " AFIT H-E";
    },
    formattedUserAfitBSC() {
      return this.numberFormat(parseFloat(this.afitBalanceBSC), 3) + " AFIT BSC";
    },
    formattedUserAfitBSCVal() {
      return '$' + this.numberFormat(parseFloat(this.afitBalanceBSC) * this.afitBSCPrice, 3)
    },
    formattedUserAfitxBSCVal() {
      return '$' + this.numberFormat(parseFloat(this.afitxBalanceBSC) * this.afitxBSCPrice, 3)
    },
    formattedUserAfitBNBLPBSC() {
      return this.numberFormat(parseFloat(this.afitBNBLPBalanceBSC), 3) + " AFIT-BNB LP BSC";
    },
    formattedUserAFITXBNBLPBSC() {
      return this.numberFormat(parseFloat(this.afitxBNBLPBalanceBSC), 3) + " AFITX-BNB LP BSC";
    },
    formattedUserAFITXSE() {
      return this.numberFormat(this.afitx_se_balance, 3) + ' AFITX S-E';
    },
    formattedUserAFITXHE() {
      return this.numberFormat(this.afitx_he_balance, 3) + ' AFITX H-E';
    },
    formattedUserAFITXBSC() {
      return this.numberFormat(this.afitxBalanceBSC, 3) + ' AFITX BSC';
    },
    displayUserRank() {
      return this.userRank
    },
    isClaimableDataAvailable() {
      //confirms whether we have useful claimable data to control display of the relevant section
      return (parseFloat(this.claimSTEEM) > 0 ||
        parseFloat(this.claimSP) ||
        parseFloat(this.claimVests) ||
        parseFloat(this.claimSBD));
    },
    isPoweringDown() {
      //returns whether user is powering down
      if (typeof this.user != 'undefined' && this.user != null && this.displayUserData) {
        if (this.displayUserData.vesting_withdraw_rate.split(' ')[0] > 0) {
          return true;
        }
      }
      return false;
    },
    smallScreenBtnClasses() {
      //use proper classes for neat display
      if (this.screenWidth < 768) {
        return "w-100";
      }
      return "w-50";
    },
    smallScreenClasses() {
      //use proper classes for neat display
      if (this.screenWidth < 768) {
        return "w-100";
      }
      return "w-50";
    },
  },
  watch: {
    user: 'fetchUserData',
    nonAuthUser(v) {
      // nav is v-if="!nonAuthUser" — once the visitor is authed it appears, so (re)wire overflow
      if (!v) this.$nextTick(this.setupQuickActionsOverflow);
    },
    '$i18n.locale'() {
      // translated labels change pill widths — re-measure from scratch
      this.actionPillWidths = [];
      this.$nextTick(this.measureQuickActions);
    },
    tokenMetrics: 'formattedTotAccountVal',
    tokenMetricsStatus: 'formattedTotAccountVal',
    priceStatus: { handler: 'formattedTotAccountVal', deep: true },
    hivePrice: 'formattedTotAccountVal',
    afitPrice: 'formattedTotAccountVal',
    hbdPrice: 'formattedTotAccountVal',
    sbdPrice: 'formattedTotAccountVal',
    blurtPrice: 'formattedTotAccountVal',
    steemPrice: 'formattedTotAccountVal',
    afitBSCPrice: 'formattedTotAccountVal',
    afitxBSCPrice: 'formattedTotAccountVal',
    afitBalanceBSC: 'formattedTotAccountVal',
    afitxBalanceBSC: 'formattedTotAccountVal',
    transferType: 'resetTransAmount',
    // text left in the BSC address form does not outlive the form or the account
    afitActivityMode() { this.bsc_wallet_typed = null; this.signing = null; },
    fundActivityMode() { this.powerup_to = null; this.signing = null; },
    // an extension that never answered must not keep the buttons of the next form off
    curTokenAction() { this.signing = null; },
    selTokenUp() { this.signing = null; },
    tokenActions() { this.signing = null; },
    showHiveWithdrawalDetails() { if (this.signing && this.signing.panel) this.signing = null; },
    showHBDWithdrawalDetails() { if (this.signing && this.signing.panel) this.signing = null; },
    showHBDSavingsDetails() { if (this.signing && this.signing.panel) this.signing = null; },
    'user.account.name'() { this.bsc_wallet_typed = null; this.powerup_to = null; this.signing = null; },
    'user.account': {
      immediate: true,
      handler: async function (newVal, oldVal) {
        if (newVal && (!oldVal || newVal.name !== oldVal.name)) {
          // Only the self /wallet (no :username in the route) tracks the logged-in user.
          if (this.mountedDone && !(this.$route.params && this.$route.params.username)) {
            const switchedUser = oldVal && newVal.name !== oldVal.name;
            if (switchedUser) {
              // Switch User: clear the init guard so we re-point the wallet at the
              // newly active account. Without this, displayUser/displayUserData stay
              // on the old user and every balance/profile refresh below refetches the
              // WRONG account. initWallet() re-sets displayUser + displayUserData for
              // the new user (it keeps the old data until the fresh fetch resolves, so
              // no null-deref flash).
              this.walletInitialized = false;
            }
            // First login after a logged-out mount, or a just-cleared switch: (re)init.
            if (!this.walletInitialized) {
              await this.initWallet(newVal.name);
            }
          }
          await this.refreshAllWalletData();
        }
      },
      deep: true
    },


    /*isClaimableDataAvailable(newValue) {
      this.isClaimableDataAvailableTEMP = newValue;
    },*/

    userTokens: {
      handler: async function (newVal, oldVal) {
        this.refreshinBal = false;
        if (JSON.stringify(newVal) !== JSON.stringify(oldVal)) {
          await this.fetchTokenBalance();
          if (this.cur_bchain == 'HIVE') {
            await this.fetchAFITHE();
          }
          this.formattedTotAccountVal();
        }
      },
      deep: true
    },

    afit_val_exchange: function (newVal) {
      let new_val = this.extra_reward_arr.find(match => match.afit == this.afit_val_exchange)
      this.afit_exch_matching_perc = new_val.upvote;
    },

    bchain: async function (newBchain) {
      console.log('change in chain');
      // A quick Blurt -> Hive switch can finish the Blurt reads last: only the latest run applies.
      const seq = this.bchainSeq = (this.bchainSeq || 0) + 1;
      this.cur_bchain = newBchain;
      this.transferType = newBchain;
      this.$store.dispatch('steemconnect/refreshUser');

      // Pass newBchain to setProperNode to ensure we use the new chain
      // (localStorage may not be updated yet when this watcher fires)
      let chainLnk = this.setProperNode(newBchain);
      let properties = null;
      try {
        properties = await chainLnk.api.getDynamicGlobalPropertiesAsync();
      } catch (err) {
        console.error('Error fetching chain properties on chain switch:', err);
      }
      if (seq !== this.bchainSeq) return;
      if (!properties) {
        this.accountStale = true;
        return;
      }
      this.properties = properties;

      // Fetch fresh account data from the new chain
      const name = this.walletUserName;
      if (name) {
        let accounts = null;
        try {
          accounts = await chainLnk.api.getAccountsAsync([name]);
        } catch (err) {
          console.error('Error fetching account data on chain switch:', err);
        }
        if (seq !== this.bchainSeq) return;
        // Node error: the account held is the previous chain's, and converting it at this
        // chain's rate is the mix this avoids. Keep what is shown; fetchUserData re-reads the
        // account on the next refresh before converting anything.
        if (!Array.isArray(accounts)) {
          this.accountStale = true;
          return;
        }
        this.accountStale = false;
        if (accounts.length === 0 && NOTICE_CHAINS.includes(newBchain)) {
          // Not on this chain. Keeping the previous chain's account would convert its
          // vests at this chain's rate, so show the notice and stop here.
          this.noAccountOnChain = newBchain;
          return;
        }
        const recovering = !!this.noAccountOnChain;
        this.noAccountOnChain = '';
        if (accounts && accounts.length > 0) {
          this.displayUserData = accounts[0];
        }
        // The first load stopped at the notice (initWallet had set displayUser, so `name`
        // is the wallet's own user): finish setting up now.
        if (recovering && !this.walletInitialized) {
          await this.initWallet(name);
          // mounted() tried while the notice showed, so the action bar was not there yet
          this.$nextTick(this.setupQuickActionsOverflow);
          return;
        }
      }

      await this.fetchUserData();
      await this.fetchTokenBalance();
      if (newBchain == 'HIVE') {
        await this.fetchAFITHE();
      }
      this.formattedTotAccountVal();
      this.$forceUpdate();
    },

    claimSBD: function () {
      this.formattedTotAccountVal();
    },

    claimSTEEM: function () {
      this.formattedTotAccountVal();
    },

    pendingRewards: {
      handler: function () {
        this.formattedTotAccountVal();
      },
      deep: true
    }
  },
  methods: {
    /**
     * Formats numbers with commas and dots.
     *
     * @param number
     * @param precision
     * @returns {string}
     */

    openSwapModal(token) {
      if (!token) {
        console.error('Token object is undefined');
        return;
      }
      const username = this.user.account.name;
      const partner = process.env.swap_partner;
      const toToken = process.env.swap_to_token;
      const fromToken = token.symbol;
      const fee = process.env.partner_fee;

      this.swapWidgetUrl = `https://swapwidget.hive-keychain.com/?username=${username}&partnerUsername=${partner}&from=${fromToken}&to=${toToken}&partnerFee=${fee}`;
      console.log('Opening swap modal with URL:', this.swapWidgetUrl);
      $('#swapTokenModal').modal('show');
    },
    async refreshAllWalletData() {
      this.walletDataRefreshing = true;
      try {
        // reset states
        this.tokensOfInterestBal = [];
        this.tokenMetrics = [];
        this.tokenMetricsStatus = 'loading';
        this.tokensLoaded = false;
        this.totalAccountValue = 0;
        this.totalAccountValueReady = false;
        this.steemPower = 0;
        this.delegatedSteemPower = 0;
        this.receivedSteemPower = 0;
        this.powerDownRateVal = 0;
        this.effectiveSteemPower = 0;
        this.heTokenDelegations = [];
        this.heTokenUnstakes = [];

        if (this.displayUser) {
          let chainLnk = this.setProperNode();
          let account_res = await chainLnk.api.getAccountsAsync([this.displayUser]);
          if (account_res && account_res.length > 0) {
            this.displayUserData = account_res[0];
          }
        } else if (this.user && this.user.account) {
          // the store's account is the Hive one (from the Actifit server); read it on the selected chain
          let account_res = await this.setProperNode().api.getAccountsAsync([this.user.account.name]);
          if (account_res && account_res.length > 0) {
            this.displayUserData = account_res[0];
          }
        }

        await this.fetchUserData();

        try {
          if (!this.displayUserData) throw new Error('displayUserData not ready');
          const tokenData = await hsc.find('tokens', 'balances', { account: this.displayUserData.name });
          const tokenExtraDetails = await hsc.find('tokens', 'tokens', {});

          this.heTokenDelegations = await hsc.find('tokens', 'delegations', { from: this.displayUserData.name }, 200, 0, []);
          this.heTokenUnstakes = await hsc.find('tokens', 'pendingUnstakes', { account: this.displayUserData.name }, 200, 0, []);

          if (tokenData && tokenData.length > 0) {
            tokenData.forEach(token => {
              try {
                const matchEntry = tokenExtraDetails.find(v => v.symbol === token.symbol);
                if (matchEntry && matchEntry.metadata) {
                  const metadata = JSON.parse(matchEntry.metadata);
                  token.icon = metadata.icon;
                }
              } catch (err) {
                console.log('Error processing token:', token.symbol, err);
              }
            });

            this.tokensOfInterestBal = tokenData;
            await this.sortTokenData(this.tokenSort, true);
          }

          await this.loadTokenMetrics(this.tokensOfInterestBal);
        } catch (err) {
          console.error('Error fetching token data:', err);
          this.tokenMetricsStatus = 'failed';
        }

        await this.$nextTick();
        this.$forceUpdate();
      } catch (err) {
        console.error('Error refreshing wallet data:', err);
      } finally {
        this.walletDataRefreshing = false;
      }
    },

    onUserLoggedIn() {
      this.completeUserDataRefresh();
    },
    async retryOperation(operation, maxAttempts = 3, delay = 2000) {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await operation();
        } catch (err) {
          if (attempt === maxAttempts) throw err;
          console.log(`Attempt ${attempt} failed, retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    },
    showModalFunc() {
      this.$nextTick(() => {
        this.showModal = true;
        if ($ && typeof $.fn.modal === 'function') {
          $('#loginModal').modal('show');
        }
      });
    },
    numberFormat(number, precision) {
      return new Intl.NumberFormat('en-EN', { maximumFractionDigits: precision }).format(number)
    },

    renderUnstakingVals() {
      let unstakingToken = this.heTokenUnstakes.find(v => v.symbol == this.selTokenUp.symbol);
      if (unstakingToken) {
        return this.$t('unstaking_details').replace('_QTTY_', escapeHtml(unstakingToken.quantity))
          .replaceAll('_TOKEN_', escapeHtml(unstakingToken.symbol))
          .replace('_TXLEFT_', escapeHtml(unstakingToken.numberTransactionsLeft))
          .replace('_NXTDATE_', this.date(new Date(unstakingToken.nextTransactionTimestamp)))
          .replace('_TKNCOUNT_', escapeHtml(unstakingToken.quantityLeft))

      }
      return '';

    },

    adjustPowerDisplay(token, status) {
      console.log('adjust for ' + token + 'to ' + status)
      this.showPowerBreakdown[token.symbol] = status
      console.log(this.showPowerBreakdown);
      this.$forceUpdate();
    },
    powerDisplayOn(token) {
      return this.showPowerBreakdown[token.symbol];
    },

    /* for scrolling monitoring purposes */
    handleIntersection(entries) {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          //console.log('Element is visible');
          this.detailsViewable = true;
          // Do something when the element is visible
        } else {
          //console.log('Element is not visible');
          this.detailsViewable = false;
          // Do something when the element is not visible
        }
      });
    },

    renderToken(token) {
      //free-text search filter (empty search matches everything)
      if (!this.matchesTokenSearch(token && token.symbol)) return false;
      //check small balances flag
      if (this.hide_small_balances && this.usdVal(token, true) < 1) {
        return false;
      }
      //check show only tokens of interest flag
      if (!this.show_only_tokens_interest) return true;
      return this.show_only_tokens_interest && tokensOfInterest.includes(token.symbol)
    },
    // true when the symbol matches the current token-search box (empty search matches everything)
    matchesTokenSearch(symbol) {
      const q = (this.tokenSearch || '').trim().toLowerCase();
      if (!q) return true;
      return String(symbol || '').toLowerCase().indexOf(q) !== -1;
    },
    // true when ANY of the given symbols matches — used to show/hide a whole asset group heading
    groupMatchesSearch(symbols) {
      const q = (this.tokenSearch || '').trim().toLowerCase();
      if (!q) return true;
      return symbols.some((s) => String(s || '').toLowerCase().indexOf(q) !== -1);
    },
    // true when at least one engine token still passes the current filters (incl. search)
    engineHasSearchMatch() {
      if (!(this.tokenSearch || '').trim()) return true;
      return Array.isArray(this.tokensOfInterestBal) && this.tokensOfInterestBal.some((t) => this.renderToken(t));
    },
    openPendingRewards() {
      if (this.$refs.pendingRewardsKicker) this.$refs.pendingRewardsKicker.click();
    },
    closeMoreMenu() {
      this.moreOpen = false;
    },
    // Priority overflow: keep as many secondary pills visible as fit on one line; the rest
    // fold into the "More" menu. Pill widths are measured once (they don't change); only the
    // container width varies on resize.
    measureQuickActions() {
      const nav = this.$refs.quickActions;
      if (!nav) return;
      const pills = Array.prototype.slice.call(nav.querySelectorAll('[data-qa-pill]'));
      if (!pills.length) { this.visibleActionCount = 0; return; }
      // Cache pill widths the first time they're all rendered.
      if (this.actionPillWidths.length !== pills.length) {
        if (this.visibleActionCount < pills.length) { this.visibleActionCount = pills.length; this.$nextTick(this.measureQuickActions); return; }
        this.actionPillWidths = pills.map(function (p) { return p.getBoundingClientRect().width; });
      }
      const cs = window.getComputedStyle(nav);
      const gap = parseFloat(cs.columnGap || cs.gap) || 10;
      const primary = nav.querySelector('.wallet-pill.primary');
      const primaryW = primary ? primary.getBoundingClientRect().width : 0;
      const spin = nav.querySelector('.wallet-qa-spin');
      const spinW = spin ? spin.getBoundingClientRect().width + gap : 0;
      const total = nav.clientWidth - spinW;
      const widths = this.actionPillWidths;
      // Does everything fit without a More button?
      let sumAll = primaryW;
      for (let i = 0; i < widths.length; i++) sumAll += gap + widths[i];
      if (sumAll <= total) { this.visibleActionCount = widths.length; return; }
      // Otherwise reserve room for the More button.
      const moreReserve = 116;
      const avail = total - primaryW - gap - moreReserve;
      let used = 0, count = 0;
      for (let i = 0; i < widths.length; i++) {
        if (used + widths[i] + gap <= avail) { used += widths[i] + gap; count++; } else break;
      }
      this.visibleActionCount = count;
    },
    // Wire the action-bar overflow: measure now, then keep it in sync on resize; close the
    // More menu on an outside click. Safe to call more than once (guards against re-binding).
    setupQuickActionsOverflow() {
      if (!this.$refs.quickActions) return;
      this.measureQuickActions();
      if (!this._qaRO && typeof ResizeObserver !== 'undefined') {
        this._qaRO = new ResizeObserver(() => this.measureQuickActions());
        this._qaRO.observe(this.$refs.quickActions);
      }
      if (!this._qaBound) {
        this._qaClickHandler = (e) => {
          const wrap = this.$refs.quickActions && this.$refs.quickActions.querySelector('.wallet-more');
          if (this.moreOpen && wrap && !wrap.contains(e.target)) this.moreOpen = false;
        };
        this._qaResizeHandler = () => this.measureQuickActions();
        document.addEventListener('click', this._qaClickHandler);
        window.addEventListener('resize', this._qaResizeHandler);
        this._qaBound = true;
      }
    },

    switchTokenDisplay() {
      this.show_only_tokens_interest = !this.show_only_tokens_interest
    },

    switchHideSmall() {
      this.hide_small_balances = !this.hide_small_balances
    },
    async saveSettings() {
      this.save_progress = true;
      /*console.log(this.sel_node);
      console.log(this.testnet);
      console.log(this.chain_id);
      console.log(this.custom_node);
      console.log(this.custom_node_active);*/
      //return;
      try {
        if (!this.user_settings) {
          this.user_settings = new Object();
        }
        this.user_settings['hide_small_balances'] = this.hide_small_balances;
        this.user_settings['show_only_tokens_interest'] = this.show_only_tokens_interest;


        if (this.isKeychainLogin || this.isHiveauthLogin) {
          //in case of keychain login, broadcast to chain
          //broadcast the transaction to Steem BC
          let cstm_params = {
            required_auths: [],
            required_posting_auths: [this.user.account.name],
            id: 'actifit-settings',
            json: JSON.stringify(this.user_settings)
          };
          console.log(this.stdLogin);

          let res = await this.processTrxFunc('custom_json', cstm_params);
          console.log('post keychain');
          console.log(res);

          if (res.success) {
            //console.log(res.txID);
            let url = new URL(process.env.actiAppUrl + 'updateSettingsKeychain/' + res.txID + '/?user=' + this.user.account.name + '&operation=' + JSON.stringify([['custom_json', cstm_params]]));

            let res2 = await fetch(url);
            let outcome = await res2.json();
            console.log(outcome);
            if (outcome.success) {
              this.$notify({
                group: 'success',
                text: this.$t('successfully_updated_settings'),
                position: 'top center'
              })
            } else {
              this.$notify({
                group: 'error',
                text: this.$t('error'),
                position: 'top center'
              })
            }
          } else {
            this.$notify({
              group: 'error',
              text: this.$t('error'),
              position: 'top center'
            })
          }

        } else {
          let url = new URL(process.env.actiAppUrl + 'updateSettings/?user=' + this.user.account.name + '&settings=' + JSON.stringify(this.user_settings));
          //console.log(url);

          let accToken = localStorage.getItem('access_token')

          let reqHeads = new Headers({
            'Content-Type': 'application/json',
            'x-acti-token': 'Bearer ' + accToken,
          });
          let res = await fetch(url, {
            headers: reqHeads
          });
          let outcome = await res.json();
          //console.log(outcome);

          if (outcome.success) {
            this.$notify({
              group: 'success',
              text: this.$t('successfully_updated_settings'),
              position: 'top center'
            })
          } else {
            this.$notify({
              group: 'error',
              text: this.$t('error'),
              position: 'top center'
            })
          }
        }
      } catch (err) {
        console.log(err);
      }
      this.save_progress = false;
    },

    sortHistoryEntries(entries) {
      const direction = this.historyNewestFirst ? -1 : 1;
      return [...entries].sort((a, b) => {
        return (this.historyTimestamp(a.date) - this.historyTimestamp(b.date)) * direction;
      });
    },
    historyTimestamp(value) {
      if (!value) return 0;
      const normalizedValue = typeof value === 'string' && !value.endsWith('Z') && !value.includes('+')
        ? value + 'Z'
        : value;
      const timestamp = new Date(normalizedValue).getTime();
      return Number.isNaN(timestamp) ? 0 : timestamp;
    },
    formatHistoryDate(value) {
      const timestamp = this.historyTimestamp(value);
      if (!timestamp) return '';
      return new Date(timestamp).toLocaleString();
    },
    scrollToTransactionHistory() {
      this.$nextTick(() => {
        VueScrollTo.scrollTo('#transactionHistory', 1000, { easing: 'ease-in-out', offset: -70 })
      });
    },
    async fetchHiveFinancialHistory() {
      if (!this.displayUserData || !this.displayUserData.name) return;

      this.hiveHistoryLoading = true;
      try {
        if (!this.hasHivePerVestsRatio()) {
          await this.loadGlobalProperties();
        }

        const accountName = this.displayUserData.name.toLowerCase();
        const history = await hive.api.getAccountHistoryAsync(accountName, -1, 500);
        const financialOperations = [
          'transfer',
          'transfer_to_savings',
          'transfer_from_savings',
          'transfer_to_vesting',
          'fill_vesting_withdraw',
          'interest',
          'claim_reward_balance',
          'author_reward',
          'curation_reward',
          'producer_reward',
          'fill_convert_request',
          'fill_order'
        ];

        this.hiveTransactions = (Array.isArray(history) ? history : []).map(entry => {
          const historyIndex = entry[0];
          const transaction = entry[1] || {};
          const operation = transaction.op || [];
          const operationType = operation[0];
          const operationData = operation[1] || {};

          if (!financialOperations.includes(operationType)) return null;
          return this.normalizeHiveTransaction(historyIndex, transaction, operationType, operationData, accountName);
        }).filter(Boolean);
      } catch (error) {
        console.error('Error fetching HIVE financial history:', error);
        this.hiveTransactions = [];
      } finally {
        this.hiveHistoryLoading = false;
      }
    },
    normalizeHiveTransaction(historyIndex, transaction, operationType, operationData, accountName) {
      const amountFields = {
        transfer: ['amount'],
        transfer_to_savings: ['amount'],
        transfer_from_savings: ['amount'],
        transfer_to_vesting: ['amount'],
        fill_vesting_withdraw: ['deposited'],
        interest: ['interest'],
        claim_reward_balance: ['reward_hive', 'reward_hbd', 'reward_vests'],
        author_reward: ['hive_payout', 'hbd_payout', 'vesting_payout'],
        curation_reward: ['reward'],
        producer_reward: ['vesting_shares'],
        fill_convert_request: ['amount_out'],
        fill_order: ['current_pays', 'open_pays']
      };
      const amounts = (amountFields[operationType] || [])
        .map(field => operationData[field])
        .filter(amount => amount && parseFloat(amount) !== 0)
        .map(amount => this.formatHiveHistoryAmount(amount));
      const isOutgoing = operationData.from === accountName;
      const isIncoming = operationData.to === accountName;
      let counterparty = '';
      let counterpartyLabel = '';

      if (isOutgoing && operationData.to) {
        counterparty = operationData.to;
        counterpartyLabel = this.$t('To');
      } else if (isIncoming && operationData.from) {
        counterparty = operationData.from;
        counterpartyLabel = this.$t('From');
      }

      return {
        id: `${transaction.trx_id || transaction.block || 'hive'}-${historyIndex}`,
        date: transaction.timestamp,
        label: operationType.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' '),
        amount: amounts.join(' + ') || 'HIVE transaction',
        direction: isOutgoing ? 'negative' : (isIncoming || operationType.includes('reward') || operationType === 'interest' ? 'positive' : ''),
        counterparty,
        counterpartyLabel,
        memo: operationData.memo || ''
      };
    },
    formatHiveHistoryAmount(amount) {
      const [value, symbol] = amount.trim().split(' ');
      if (symbol !== 'VESTS') return amount;
      if (!this.hasHivePerVestsRatio()) return amount;

      const hp = parseFloat(value) * this.hivePerVestsRatio;
      return hp.toFixed(3) + ' HP';
    },
    hasHivePerVestsRatio() {
      return Boolean(
        this.properties &&
        this.cur_bchain === 'HIVE' &&
        this.properties.total_vesting_fund_hive &&
        this.properties.total_vesting_shares &&
        Number(this.properties.total_vesting_shares.split(' ')[0]) > 0
      );
    },
    closeAllWalletActions() {
      this.fundActivityMode = this.CLOSED_MODE;
      this.afitActivityMode = this.CLOSED_MODE;
      this.tokenActions = false;
      this.curTokenAction = '';
      this.selTokenUp = '';
    },

    /**
     * Scrolls down to content area.
     */
    scrollAction() {
      // Wait until the selected activity form is rendered before scrolling.
      // Otherwise the visibility observer can incorrectly suppress the first click.
      this.$nextTick(() => {
        const anchor = this.$refs.coreActionAnchor;
        const detailsArea = this.$refs.detailsArea;
        const actionPanel = this.$refs.coreActionPanel;

        if (anchor && anchor.parentNode && detailsArea && actionPanel) {
          anchor.parentNode.insertBefore(detailsArea, anchor.nextSibling);
          anchor.parentNode.insertBefore(actionPanel, detailsArea.nextSibling);
        }

        VueScrollTo.scrollTo('#coreActionPanel', 500, { easing: 'ease-in-out', offset: -70 })
      })
    },
    scrollTokenAction() {
      this.$nextTick(() => {
        if (this.tokenActions && this.$refs.engineActionPanel) {
          VueScrollTo.scrollTo('#engineActionPanel', 500, { easing: 'ease-in-out', offset: -70 })
        }
      })
    },
    scrollAfitAction() {
      this.$nextTick(() => {
        const anchor = this.$refs.afitActionAnchor;
        const actionPanel = this.$refs.afitActionPanel;

        if (anchor && anchor.parentNode && actionPanel) {
          anchor.parentNode.insertBefore(actionPanel, anchor.nextSibling);
          VueScrollTo.scrollTo('#afitActionPanel', 500, { easing: 'ease-in-out', offset: -70 })
        }
      })
    },

    showRewardError() {
      this.$notify({
        group: 'error',
        text: this.$t('no_pending_rewards'),
        position: 'top center'
      })
    },


    showClaimableRewards() {

      const hasPendingRewards = this.isClaimableDataAvailable;
      if (!hasPendingRewards) {
        //show error message
        this.showRewardError();

      } else {
        //scroll down to rewards section
        this.fundActivityMode = this.SHOW_CLAIMABLE_REW;
        this.error_proceeding = false;
        this.afitActivityMode = 0;
        this.curTokenAction = 0;
        this.scrollAction();
      }

    },
    getWalletAddress() {
      return this.bsc_wallet_typed === null ? this.bsc_wallet_address : this.bsc_wallet_typed;
    },
    async getBalance() {
      try {
        if (!this.bsc_wallet_address) return;

        try {
          const result = await afitContract.methods.balanceOf(this.bsc_wallet_address).call();
          this.afitBalanceBSC = web3.utils.fromWei(result);
        } catch (err) {
          console.log('Error getting AFIT balance:', err);
        }

        try {
          const result = await afitxContract.methods.balanceOf(this.bsc_wallet_address).call();
          this.afitxBalanceBSC = web3.utils.fromWei(result);
        } catch (err) {
          console.log('Error getting AFITX balance:', err);
        }

        try {
          let result = await afitBNBLPContract.methods.balanceOf(this.bsc_wallet_address).call();
          this.afitBNBLPBalanceBSC = web3.utils.fromWei(result);

          result = await afitxBNBLPContract.methods.balanceOf(this.bsc_wallet_address).call();
          this.afitxBNBLPBalanceBSC = web3.utils.fromWei(result);
        } catch (err) {
          console.log('Error getting LP balances:', err);
        }
      } catch (err) {
        console.error('Error in getBalance:', err);
      }
    },
    setUserWalletAddress(json) {
      //console.log('setUserWalletAddress');
      //console.log(json);
      const address = (Array.isArray(json) ? json : []).map((row) => bscAddress(row && row.wallet)).find(Boolean);
      if (address) {
        this.bsc_wallet_address = address;
        this.getBalance();
      } else {
        console.log('error fetching wallet');
      }
      //grab token count in wallet
    },
    /*setAirdropResults (json){
      this.airdropResults = json;
    },*/

    async deleteWalletAddress() {
      this.error_wallet = '';
      //also when nothing is shown: a stored entry that is not an address is not displayed
      let confirmPopup = confirm(this.$t('confirm_wallet_reset'));
      if (!confirmPopup) {
        return;
      }
      let accToken = localStorage.getItem('access_token')

      let url = new URL(process.env.actiAppUrl + 'deleteUserWalletAddress/?user=' + this.user.account.name);

      let reqHeads = new Headers({
        'Content-Type': 'application/json',
        'x-acti-token': 'Bearer ' + accToken,
      });
      let res = await fetch(url, {
        headers: reqHeads
      });
      let outcome = await res.json();
      console.log(outcome);
      if (outcome.error) {
        this.error_wallet = this.$gateMessage(outcome) || this.$t('error_resetting_wallet');
      } else {
        console.log('success');
        this.$refs['bsc-wallet-address'].value = '';
        this.bsc_wallet_typed = null;
        this.bsc_wallet_address = '';
        this.afitBalanceBSC = this.afitxBalanceBSC = this.afitBNBLPBalanceBSC = this.afitxBNBLPBalanceBSC = 0;
        this.$notify({
          group: 'success',
          text: this.$t('address_reset_successfully'),
          position: 'top center'
        })
      }
    },
    async updateWalletAddress() {
      //return this.bsc_wallet_address;
      this.error_wallet = '';

      const typed = this.$refs['bsc-wallet-address'].value.trim();

      if (typed == '') {
        this.error_wallet = this.$t('all_fields_required');
        return;
      }

      // anything but an address (a key or password pasted by mistake) stays in the browser
      const walletBSC = bscAddress(typed);
      if (!walletBSC) {
        this.$refs['bsc-wallet-address'].value = '';
        this.bsc_wallet_typed = '';
        this.error_wallet = this.$t('wallet_address_only');
        return;
      }

      if (typeof ethereum === 'undefined') {
        this.error_wallet = this.$t('wallet_extension_missing');
        return;
      }

      const atSave = this.bsc_wallet_typed;
      const nonce = this.generatePassword(2);
      try {
        await ethereum.request({
          method: 'eth_requestAccounts',
        });
        let sign = await web3.eth.personal.sign(nonce, walletBSC, "");
        //console.log(sign)

        //verify proper setup
        let accToken = localStorage.getItem('access_token')


        if (this.isKeychainLogin || this.isHiveauthLogin) {
          //in case of keychain login, broadcast to chain
          //broadcast the transaction to Steem BC
          let cstm_params = {
            required_auths: [],
            required_posting_auths: [this.user.account.name],
            id: 'actifit-bsc-wallet',
            json: JSON.stringify({ 'wallet': walletBSC })
          };

          let res = await this.processTrxFunc('custom_json', cstm_params);
          console.log('post call');
          console.log(res);

          if (res.success) {
            //console.log(res.txID);
            let url = new URL(process.env.actiAppUrl + 'verifySignBSCAddKeychain/' + res.txID + '/?user=' + this.user.account.name + '&wallet=' + walletBSC + '&operation=' + JSON.stringify([['custom_json', cstm_params]]) + '&sign=' + sign + '&nonce=' + nonce);

            let res2 = await fetch(url);
            let outcome = await res2.json();
            console.log(outcome);
            if (outcome.status == 'success') {
              if (this.bsc_wallet_typed === atSave) this.bsc_wallet_typed = null; // keep what was typed since
              this.bsc_wallet_address = walletBSC;
              this.getBalance();
              this.$notify({
                group: 'success',
                text: this.$t('successfully_updated_settings'),
                position: 'top center'
              })
            } else {
              this.$notify({
                group: 'error',
                text: this.$t('error'),
                position: 'top center'
              })
            }
          } else {
            this.$notify({
              group: 'error',
              text: this.$t('error'),
              position: 'top center'
            })
          }

        } else {
          let url = new URL(process.env.actiAppUrl + 'verifySignBSCAdd/?user=' + this.user.account.name + '&wallet=' + walletBSC + '&sign=' + sign + '&nonce=' + nonce);

          let reqHeads = new Headers({
            'Content-Type': 'application/json',
            'x-acti-token': 'Bearer ' + accToken,
          });
          let res = await fetch(url, {
            headers: reqHeads
          });
          let outcome = await res.json();
          console.log(outcome);
          if (outcome.error) {
            console.log('error');
            this.error_wallet = this.$gateMessage(outcome) || this.$t('error_saving_wallet');
            return;
          } else if (outcome.success) {
            console.log('success. Next lets save');

            //grab token
            let accToken = localStorage.getItem('access_token')

            let url = new URL(process.env.actiAppUrl + 'storeUserWalletAddress/?user=' + this.user.account.name + '&wallet=' + walletBSC);

            let reqHeads = new Headers({
              'Content-Type': 'application/json',
              'x-acti-token': 'Bearer ' + accToken,
            });
            let res = await fetch(url, {
              headers: reqHeads
            });
            let outcome = await res.json();
            console.log(outcome);
            if (outcome.error) {
              this.error_wallet = this.$gateMessage(outcome) || this.$t('error_saving_wallet');
            } else {
              console.log('success');
              if (this.bsc_wallet_typed === atSave) this.bsc_wallet_typed = null; // keep what was typed since
              this.bsc_wallet_address = walletBSC;
              this.getBalance();
              this.$notify({
                group: 'success',
                text: this.$t('address_successfully_stored'),
                position: 'top center'
              })
            }
            /*this.$notify({
            group: 'success',
            text: this.$t('address_successfully_stored'),
            position: 'top center'
            })*/
          }
        }

      } catch (err) {
        // also a request the user refused in the wallet
        console.log(err);
        this.error_wallet = this.$t('error_saving_wallet');
      }

    },
    async getPendingSavingsWithdrawals() {
      this.pendingSavingsWithdrawals = await hive.api.getSavingsWithdrawFromAsync(this.targetUserWallet);
      //console.log(this.pendingSavingsWithdrawals);
    },
    pendingSavingsWithdrawVal(cur) {
      const sum = this.pendingSavingsWithdrawals.reduce((acc, obj) => {
        if (obj.hasOwnProperty('amount') && obj.amount.includes(cur)) {
          const numericValue = parseFloat(obj.amount.split(' ')[0]);

          if (!isNaN(numericValue)) {
            acc += numericValue;
          }
        }
        return acc;
      }, 0);
      if (sum > 0) {
        return "(+" + sum + " " + cur + ")";
      }
    },
    hasPendingHBDSavingsWithdrawals() {
      return this.pendingSavingsWithdrawals.some(obj => obj.hasOwnProperty('amount') && obj.amount.includes('HBD'));
    },
    hasPendingHiveSavingsWithdrawals() {
      return this.pendingSavingsWithdrawals.some(obj => obj.hasOwnProperty('amount') && obj.amount.includes('HIVE'));
    },
    renderTransAmount(nofrmt) {
      if (this.transferType == 'SBD' || this.transferType == 'HBD') {
        return this.renderSBDBalance(this.cur_bchain, nofrmt)
      } else {
        return this.renderBalance(this.cur_bchain, nofrmt)
      }
    },
    showMaxBal() {
      console.log('showMaxBal');

      if (this.curTokenAction == this.POWERDOWN_FUNDS) {
        console.log('POWERDOWN_FUNDS')
        return this.selTokenUp.stake
      }
      return this.selTokenUp.balance;
    },
    fillPowerupAmount() {
      this.$refs['powerup-amount'].value = parseFloat(this.user.account.balance);//this.renderBalance(this.cur_bchain, true);
    },
    fillPowerdownAmount() {
      this.$refs['powerdown-amount'].value = this.steemPower;//this.renderSteemPower(1);
    },
    fillDelegateAmount() {
      this.$refs['delegate-amount'].value = this.steemPower;//this.renderSteemPower(1);
    },
    fillTokenTransAmount() {
      if (this.curTokenAction == this.POWERDOWN_FUNDS) {
        this.$refs['token-powerup-amount'].value = this.selTokenUp.stake
      } else {
        this.$refs['token-powerup-amount'].value = this.selTokenUp.balance;
      }
    },
    fillTransAmount() {
      this.$refs['transfer-amount'].value = this.renderTransAmount('1').split(' ')[0];
    },
    fillSavingsAmount() {
      if (this.transferType == this.cur_bchain) {
        //HIVE CASE
        this.$refs['transfer-amount'].value = this.renderSavings(this.cur_bchain, 1).split(' ')[0];
      } else {
        this.$refs['transfer-amount'].value = this.renderSBDSavings(this.cur_bchain, 1).split(' ')[0];
      }
      console.log(this.renderSBDSavings(this.cur_bchain, 1))
      console.log(this.renderSavings(this.cur_bchain, 1))
    },
    renderSavingsAmount() {
      if (this.transferType == this.cur_bchain) {
        //HIVE CASE
        return this.renderSavings(this.cur_bchain);
      } else {
        return this.renderSBDSavings(this.cur_bchain);
      }
    },
    resetTransAmount() {
      if (this.$refs['transfer-amount']) {
        this.$refs['transfer-amount'].value = '';
      }
    },
    editDelegation(delegation) {
      this.$refs['delegate-recipient'].value = delegation.delegatee;
      this.$refs['delegate-amount'].value = (delegation.power).toFixed(3);
    },
    cancelDelegation(delegation) {
      this.$refs['delegate-recipient'].value = delegation.delegatee;
      this.$refs['delegate-amount'].value = 0;
      return this.proceedDelegation(true);
    },
    editRCDelegation(delegation) {
      this.$refs['delegate-recipient'].value = delegation.to;
      this.$refs['delegate-amount'].value = delegation.delegated_rc;
    },
    cancelRCDelegation(delegation) {
      this.$refs['delegate-recipient'].value = delegation.to;
      this.$refs['delegate-amount'].value = 0;
      return this.proceedRCDelegation(true);
    },
    //grab account delegations
    async fetchDelegations(forceOpen) {
      if (!forceOpen) {
        this.delegateFunds();
      }
      let chainLnk = this.setProperNode();
      this.loadingDeleg = true;
      let max_limit = 1000;
      //let max_date = new Date(2016, 1, 1, 0, 0, 0, 0);
      try {
        let delg = await chainLnk.api.getVestingDelegationsAsync(this.displayUserData.name, '', max_limit);
        //console.log(delg);
        if (Array.isArray(delg) && delg.length > 0) {
          for (let i = 0; i < delg.length; i++) {
            delg[i].power = await this.vestsToSteemPower(delg[i].vesting_shares);
          }
        }
        this.activeDelegations = delg;
        //console.log('active delegations');
        //console.log(delg);
      } catch (err) {
        console.log(err);
      }
      this.loadingDeleg = false;
      //this.scrollAction();
    },

    //handles fetching new HF26 RC delegations
    async fetchRCDelegations(forceOpen) {
      if (!forceOpen) {
        this.delegateRCs();
      }
      this.loadingDeleg = true;
      let max_limit = 1000;
      //let max_date = new Date(2016, 1, 1, 0, 0, 0, 0);
      //let delg = await chainLnk.api.getVestingDelegationsAsync(this.user.account.name, max_date, max_limit);
      let delg = await hive.api.callAsync('rc_api.list_rc_direct_delegations', { start: [this.displayUserData.name, ''], limit: 1000 });
      //let delg;
      /*hive.api.call('rc_api.list_rc_direct_delegations', {start:[this.user.account.name, ''], limit: 1000}, function (err, result) {
        console.log(err, result);
      })*/
      this.activeRCDelegations = delg && Array.isArray(delg.rc_direct_delegations)
        ? delg.rc_direct_delegations
        : [];

      for (let j = 0; j < this.activeRCDelegations.length; j++) {
        //console.log('store val');
        await this.getRCHF26(this.activeRCDelegations[j].to);
      }
      //fetch RC count per user and allow rendering it


      //await this.fetchIncomingRCDelegations();
      //console.log(this.rcDelgArray);
      //console.log(this.rcDelgArray['vevita']);
      //this.$forceUpdate();
      this.loadingDeleg = false;
      //this.scrollAction();

    },
    /*
    getRCHF26Mod(user){
      return new Promise(resolve => {
        let res = await hive.api.callAsync('rc_api.find_rc_accounts', {accounts: [this.user.account.name]});
        console.log(res);
        if (!user){
          this.rc_data = res.rc_accounts[0];
        }else{
          return res.rc_accounts[0].rc_manabar.current_mana;
        }
      }
      }catch(err){
        console.log(err);
      }
      });
    },
    */
    showUserRC(type) {
      if (type == 1) {
        //show max RC
        return this.numberFormat(this.rc_data.max_rc, 3);
      } else if (type == 2) {
        //show delegated RC
        return this.numberFormat(this.rc_data.delegated_rc, 3);
      }
      return this.numberFormat(this.rc_data.rc_manabar.current_mana, 3);
    },
    async getRCHF26(user) {
      //console.log('get RCHF26');
      //only applies to HIVE
      try {
        if (this.cur_bchain == 'HIVE') {
          //return new Promise(resolve => {
          if (!user) {
            let res = await hive.api.callAsync('rc_api.find_rc_accounts', { accounts: [this.displayUserData.name] });
            this.rc_data = res.rc_accounts[0];
          } else {
            let res = await hive.api.callAsync('rc_api.find_rc_accounts', { accounts: [user] });
            //console.log(res.rc_accounts[0].rc_manabar.current_mana);
            //return res.rc_accounts[0].rc_manabar.current_mana;
            this.rcDelgArray[user] = res.rc_accounts[0].rc_manabar.current_mana;
          }
        }
      } catch (err) {
        console.log(err);
      }
      //});
    },
    renderRCVal(user) {
      //console.log('renderRCVal:'+user);
      //console.log(this.rcDelgArray);
      //console.log(Array.isArray(this.rcDelgArray));
      //console.log(this.rcDelgArray.length);
      if (Array.isArray(this.rcDelgArray)) {
        //console.log(this.rcDelgArray[user]);
        return this.rcDelgArray[user];
      }
      return '';
    },

    //handles setting proper token to be staked
    initiateStaking(token) {
      //only adjust open/close is same button is clicked, otherwise adjust token being staked
      if (this.selTokenUp == token && this.curTokenAction == this.POWERUP_FUNDS) {
        this.tokenActions = !this.tokenActions;
      } else {
        this.tokenActions = true;
      }
      this.fundActivityMode = 0;
      this.curTokenAction = this.POWERUP_FUNDS;
      this.selTokenUp = token;
      this.afitActivityMode = 0;
      this.scrollTokenAction();
    },
    initiateUnStaking(token) {
      //only adjust open/close is same button is clicked, otherwise adjust token being unstaked
      if (this.selTokenUp == token && this.curTokenAction == this.POWERDOWN_FUNDS) {
        this.tokenActions = !this.tokenActions;
      } else {
        this.tokenActions = true;
      }
      this.fundActivityMode = 0;
      this.curTokenAction = this.POWERDOWN_FUNDS;
      this.selTokenUp = token;
      this.afitActivityMode = 0;
      this.scrollTokenAction();
    },
    initiateDelegation(token) {
      //only adjust open/close is same button is clicked, otherwise adjust token being unstaked
      if (this.selTokenUp == token && this.curTokenAction == this.DELEGATE_FUNDS) {
        this.tokenActions = !this.tokenActions;
      } else {
        this.tokenActions = true;
      }
      this.fundActivityMode = 0;
      this.curTokenAction = this.DELEGATE_FUNDS;
      this.selTokenUp = token;
      this.afitActivityMode = 0;
      this.scrollTokenAction();
    },
    initiateTransfer(token) {
      //only adjust open/close is same button is clicked, otherwise adjust token being unstaked
      if (this.selTokenUp == token && this.curTokenAction == this.TRANSFER_FUNDS) {
        this.tokenActions = !this.tokenActions;
      } else {
        this.tokenActions = true;
      }
      this.fundActivityMode = 0;
      this.curTokenAction = this.TRANSFER_FUNDS;
      this.selTokenUp = token;
      this.afitActivityMode = 0;
      this.scrollTokenAction();
    },
    initiateBSCTransfer(token) {
      if (!this.bscBridgeAvailable) return;
      //only adjust open/close is same button is clicked, otherwise adjust token being unstaked
      if (this.selTokenUp == token && this.curTokenAction == this.TRANSFER_BSC) {
        this.tokenActions = !this.tokenActions;
      } else {
        this.tokenActions = true;
      }
      this.fundActivityMode = 0;
      this.curTokenAction = this.TRANSFER_BSC;
      this.selTokenUp = token;
      this.afitActivityMode = 0;
      this.scrollTokenAction();
    },
    initiateWithdraw(token) {
      //only adjust open/close is same button is clicked, otherwise adjust token being unstaked
      if (this.selTokenUp == token && this.curTokenAction == this.WITHDRAW_FUNDS) {
        this.tokenActions = !this.tokenActions;
      } else {
        this.tokenActions = true;
      }
      this.fundActivityMode = 0;
      this.curTokenAction = this.WITHDRAW_FUNDS;
      this.selTokenUp = token;
      this.afitActivityMode = 0;
      this.scrollTokenAction();
    },
    notifySwitchChain() {
      let notice = this.$t('notify_Switch_Chain_HE_Tokens');
      alert(notice);
    },
    topHolder(user) {
      if (Array.isArray(this.topAFITXHolders) && this.topAFITXHolders.length) {
        return this.topAFITXHolders.find(v => v.account == user)
      }
      return '';
    },
    topHolderBalance(rank) {
      if (Array.isArray(this.topAFITXHolders) && this.topAFITXHolders.length > rank) {
        return this.topAFITXHolders[rank];
      }
      return {};
    },
    minJoinTopHolders() {
      let holderCount = Array.isArray(this.topAFITXHolders) ? this.topAFITXHolders.length : 0;
      let lastTopHold = this.topHolderBalance(holderCount - 1);
      if (lastTopHold) {
        let missingAmount = lastTopHold.balance - this.afitx_se_balance;
        return this.numberFormat(missingAmount, 5);
      }
    },
    date(val) {
      let date = new Date(val)
      let minutes = date.getMinutes()
      return date.getDate() + '/'
        + (date.getMonth() + 1) + '/'
        + date.getFullYear() + ' '
        + date.getHours() + ':'
        + (minutes < 10 ? '0' + minutes : minutes)
    },
    formattedTotAccountVal() {
      this.totalAccountValue = 0;
      this.totalAccountValueReady = false;
      // Until every price is live the total is not shown: computed on the placeholder
      // prices, or with token prices missing, it was wrong and changed between reloads.
      const pricesLive = this.neededPrices.every(k => this.priceStatus[k] === 'ok');
      if (this.displayUserData && pricesLive && this.tokenMetricsStatus === 'ok') {

        this.detailCalculation = '';
        //get AFITX val
        /*let afitxData = this.tokenMetrics.find(v => v.symbol == 'AFITX');
        let afitxVal = this.afitx_se_balance * parseFloat(afitxData.lastPrice)
        this.totalAccountValue += afitxVal
        this.detailCalculation += this.afitx_se_balance + ' AFITX x '+ afitxData.lastPrice + ' AFITX/STEEM = ' + this.numberFormat(afitxVal, 4) + ' STEEM<br/>';

        //get AFIT SE val
        let afitData = this.tokenMetrics.find(v => v.symbol == 'AFIT');
        let afitseVal = this.afit_se_balance * parseFloat(afitData.lastPrice);
        this.totalAccountValue += afitseVal
        this.detailCalculation += this.afit_se_balance + ' AFIT S-E x '+ afitData.lastPrice + ' AFIT S-E/STEEM = ' + this.numberFormat(afitseVal, 4) + ' STEEM<br/>';*/

        //base currency (STEEM v/s HIVE)
        let baseCurrency = this.steemPrice
        let peggedCurrencyUnit = 'SBD';
        if (this.cur_bchain == 'HIVE') {
          baseCurrency = this.hivePrice
          peggedCurrencyUnit = 'HBD';
        } else if (this.cur_bchain == 'BLURT') {
          baseCurrency = this.blurtPrice;
          peggedCurrencyUnit = '';
        }
        //get AFIT standard val
        let afitCoreVal = this.userTokensWallet * this.afitPrice / baseCurrency;
        //console.log(afitCoreVal);
        this.totalAccountValue += afitCoreVal;

        //console.log('this.afitBSCValueUSD:'+this.afitBSCValueUSD)
        //console.log('this.afitxBSCValueUSD:'+this.afitxBSCValueUSD)
        this.detailCalculation += (this.afitBalanceKnown ? Number(this.userTokensWallet).toFixed(3) : '—') + ' AFIT x ' + this.numberFormat((this.afitPrice / baseCurrency), 8) + ' AFIT/' + this.cur_bchain + ' = ' + this.numberFormat(afitCoreVal, 4) + ' ' + this.cur_bchain + '<br/>';

        //add AFIT BSC and AFITX BSC, at the same prices as the AFIT and AFITX above
        const afitBSCVal = this.afitBSCValueUSD / baseCurrency;
        const afitxBSCVal = this.afitxBSCValueUSD / baseCurrency;
        this.totalAccountValue += afitBSCVal + afitxBSCVal;
        if (parseFloat(this.afitBalanceBSC) > 0) {
          this.detailCalculation += this.numberFormat(this.afitBalanceBSC, 3) + ' AFIT BSC x ' + this.numberFormat((this.afitPrice / baseCurrency), 8) + ' AFIT/' + this.cur_bchain + ' = ' + this.numberFormat(afitBSCVal, 4) + ' ' + this.cur_bchain + '<br/>';
        }
        if (parseFloat(this.afitxBalanceBSC) > 0) {
          this.detailCalculation += this.numberFormat(this.afitxBalanceBSC, 3) + ' AFITX BSC x ' + this.numberFormat((this.afitxHEPrice * this.hivePrice / baseCurrency), 8) + ' AFITX/' + this.cur_bchain + ' = ' + this.numberFormat(afitxBSCVal, 4) + ' ' + this.cur_bchain + '<br/>';
        }

        let par = this;
        const availableMetrics = Array.isArray(this.tokenMetrics) ? this.tokenMetrics : [];
        //grab tokens of interest vals as well
        this.tokensOfInterestBal.forEach(function (token, index) {
          par.showPowerBreakdown[token.symbol] = false;

          // no market price: not counted (SWAP.HIVE is pegged to HIVE)
          let tokenData = { lastPrice: heTokenPriceHive(token.symbol, availableMetrics) };
          //console.log(token);
          if (typeof token.stake === 'undefined' || token.stake === null || tokensNonStakable.includes(token.symbol)) {
            token.stake = 0;
            token.stakable = false;
          } else {
            token.stakable = true;
          }
          let tokenVal = token.balance * parseFloat(tokenData.lastPrice)
          tokenVal += token.stake * parseFloat(tokenData.lastPrice)
          par.totalAccountValue += tokenVal
          par.detailCalculation += escapeHtml('(' + token.balance + ' + ' + token.stake + ') ' + token.symbol + ' x ' + tokenData.lastPrice + ' ' + token.symbol) + '/' + par.cur_bchain + ' = ' + par.numberFormat(tokenVal, 4) + ' ' + par.cur_bchain + '<br/>';
          //console.log('value for '+token.symbol+ ' $ ' + tokenVal);
        });

        //grab claimable tokens of interest vals as well
        this.claimableSETokens.forEach(function (token, index) {
          let tokenData = availableMetrics.find(v => v.symbol == token.symbol);
          //console.log(token);
          //console.log(tokenData);
          if (tokenData && tokenData.lastPrice) {
            let prec = par.tokenOfInterestPrecision[token.symbol];
            //console.log(prec);
            let tokenVal = parseFloat(par.numberFormat(token.amount, prec)) * parseFloat(tokenData.lastPrice);
            par.totalAccountValue += tokenVal
            par.detailCalculation += escapeHtml(par.numberFormat(token.amount, prec) + ' ' + token.symbol + ' x ' + tokenData.lastPrice + ' ' + token.symbol) + '/' + par.cur_bchain + ' = ' + par.numberFormat(tokenVal, 4) + ' ' + par.cur_bchain + '<br/>';
          }
          //console.log('claimable value for '+token.symbol+ ' $ ' + tokenVal);
        });


        //append STEEM + SP amount
        let totSteem = parseFloat(this.displayUserData.balance) + parseFloat(this.steemPower);
        this.totalAccountValue += totSteem;

        this.detailCalculation += '(' + parseFloat(this.displayUserData.balance) + ' + ' + this.steemPower + ') ' + this.cur_bchain + ' x 1 = ' + this.numberFormat(totSteem, 4) + ' ' + this.cur_bchain + '<br/>';

        //append SBD amount after conversion to STEEM
        if (this.cur_bchain == 'STEEM') {
          let sbd_val = (parseFloat(this.displayUserData.sbd_balance) * this.sbdPrice / baseCurrency);;
          this.totalAccountValue += sbd_val;
          this.detailCalculation += parseFloat(this.displayUserData.sbd_balance) + ' ' + peggedCurrencyUnit + ' x ' + this.numberFormat((this.sbdPrice / baseCurrency), 4) + ' ' + peggedCurrencyUnit + '/' + this.cur_bchain + ' = ' + this.numberFormat(sbd_val, 4) + ' ' + this.cur_bchain + '<br/>';
        } else if (this.cur_bchain == 'BLURT') {
          //BLURT does not support pegged currency
          let sbd_val = 0;
          this.totalAccountValue += sbd_val;
          /*this.detailCalculation += parseFloat(this.user.account.sbd_balance) + ' '+peggedCurrencyUnit+' x '+ this.numberFormat((this.sbdPrice / baseCurrency), 4) + ' '+peggedCurrencyUnit+'/'+this.cur_bchain+' = ' + this.numberFormat(sbd_val, 4) + ' '+this.cur_bchain+'<br/>';*/
        } else {
          let sbd_val = (parseFloat(this.displayUserData.hbd_balance) * this.hbdPrice / baseCurrency);;
          this.totalAccountValue += sbd_val;
          this.detailCalculation += parseFloat(this.displayUserData.hbd_balance) + ' ' + peggedCurrencyUnit + ' x ' + this.numberFormat((this.hbdPrice / baseCurrency), 4) + ' ' + peggedCurrencyUnit + '/' + this.cur_bchain + ' = ' + this.numberFormat(sbd_val, 4) + ' ' + this.cur_bchain + '<br/>';
        }


        //append claimable STEEM + SP
        /*
        let totClaimSteem = parseFloat(this.claimSP) + parseFloat(this.claimSTEEM);
        console.log(totClaimSteem);
        this.totalAccountValue += totClaimSteem;

        this.detailCalculation += '(' + parseFloat(this.claimSTEEM) + ' + ' + parseFloat(this.claimSP) + ') '+this.cur_bchain+' x 1 = ' + this.numberFormat(totClaimSteem, 4) + ' '+this.cur_bchain+'<br/>';
        */
        //console.log(parseFloat(this.claimSBD) * this.sbdPrice / this.steemPrice);
        if (this.cur_bchain == 'STEEM') {
          let claim_sbd = (parseFloat(this.claimSBD) * this.sbdPrice / baseCurrency);
          this.totalAccountValue += claim_sbd;
          this.detailCalculation += parseFloat(this.claimSBD) + ' ' + peggedCurrencyUnit + ' x ' + this.numberFormat((this.sbdPrice / baseCurrency), 4) + ' ' + peggedCurrencyUnit + '/' + this.cur_bchain + ' = ' + this.numberFormat(claim_sbd, 4) + ' ' + this.cur_bchain + '<br/>';
        } else {
          let claim_sbd = (parseFloat(this.claimSBD) * this.hbdPrice / baseCurrency);
          this.totalAccountValue += claim_sbd;
          this.detailCalculation += parseFloat(this.claimSBD) + ' ' + peggedCurrencyUnit + ' x ' + this.numberFormat((this.hbdPrice / baseCurrency), 4) + ' ' + peggedCurrencyUnit + '/' + this.cur_bchain + ' = ' + this.numberFormat(claim_sbd, 4) + ' ' + this.cur_bchain + '<br/>';
        }
        this.detailCalculation += '-----<br/>';

        this.totalAccountValueSteem = this.totalAccountValue;

        //convert amount to STEEM price
        //console.log(this.totalAccountValue);
        this.totalAccountValue *= baseCurrency;
        this.detailCalculation += this.numberFormat(this.totalAccountValueSteem, 4) + ' ' + this.cur_bchain + ' x ' + baseCurrency + ' ' + this.cur_bchain + '/USD = $ ' + this.numberFormat(this.totalAccountValue, 4) + ' USD<br/>';

        //console.log(baseCurrency);
        //console.log(this.totalAccountValue);
        this.totalAccountValue = this.numberFormat(this.totalAccountValue, 2);
        this.totalAccountValueReady = true;
      }
    },
    renderSteemPower(type) {
      switch (type) {
        case 1: return this.numberFormat(this.steemPower, 3);

        case 2: return this.numberFormat(this.effectiveSteemPower, 3);

        case 3: return this.numberFormat(this.receivedSteemPower, 3);

        case 4: return this.numberFormat(this.delegatedSteemPower, 3);

        case 5: return this.numberFormat(this.powerDownRateVal, 3);
      }
    },
    usdVal(token, nofrmt) {
      if (Array.isArray(this.tokenMetrics) && this.tokenMetrics.length > 0) {
        let tokenData = this.tokenMetrics.find(v => v.symbol == token.symbol);

        if (tokenData && tokenData.lastPrice) {
          //console.log('stake:'+token.stake)
          let valueUSD = (parseFloat(token.balance) + parseFloat(token.stake)) * parseFloat(tokenData.lastPrice) * this.hivePrice;
          this.heTokenBalances[token.symbol] = valueUSD;
          //if (token.symbol == 'AFIT'){
          //console.log(token.symbol)
          //console.log(token.balance+ ' * ' + tokenData.lastPrice +' * ' + this.hivePrice + ' =' + token.balance * parseFloat(tokenData.lastPrice)) * this.hivePrice;
          //}
          if (nofrmt) {
            return parseFloat(valueUSD);
          }
          return this.numberFormat(valueUSD.toFixed(3), 2)
        } else if (token.symbol == 'SWAP.HIVE') {
          //console.log(tokenData.lastPrice)
          let valueUSD = token.balance * this.hivePrice;
          this.heTokenBalances[token.symbol] = valueUSD;
          if (nofrmt) {
            return parseFloat(valueUSD);
          }
          return this.numberFormat(valueUSD.toFixed(3), 2)
        }
        if (nofrmt) {
          return 0;
        }
        return '';
      }
      if (nofrmt) {
        return 0;
      }
      return '';
    },
    displayTokenUsd(token) {
      const value = this.usdVal(token);
      return value === '' ? '-' : `$${value}`;
    },
    renderBalance(type, nofrmt) {
      //handle case when balance is not yet available
      if (!this.displayUserData || !this.displayUserData.balance) {
        return <i class="fas fa-spin fa-spinner text-white"></i>; // Show loading or default text if balance is unavailable
      }

      if (nofrmt) {
        return this.displayUserData.balance;
      }

      return this.numberFormat(parseFloat(this.displayUserData.balance), 3) + ' ' + type;
    },
    renderSBDBalance(type, nofrmt) {
      if (nofrmt) {
        if (this.cur_bchain == 'STEEM') {
          return this.displayUserData.sbd_balance;
        } else {
          return this.displayUserData.hbd_balance;
        }
      }
      if (this.cur_bchain == 'STEEM') {
        return this.numberFormat(parseFloat(this.displayUserData.sbd_balance), 3) + ' ' + ((type == 'STEEM') ? this.$t('SBD') : this.$t('HBD'));
      } else {
        return this.numberFormat(parseFloat(this.displayUserData.hbd_balance), 3) + ' ' + ((type == 'STEEM') ? this.$t('SBD') : this.$t('HBD'));
      }
    },
    renderSavings(type, nofrmt) {
      if (nofrmt) {
        //if (this.cur_bchain == 'STEEM'){
        return this.displayUserData.savings_balance;
        /*}else{
          return this.user.account.savings_hbd_balance;
        }*/
      }
      return this.numberFormat(parseFloat(this.displayUserData.savings_balance), 3) + ' ' + type;
    },
    renderSBDSavings(type, nofrmt) {
      if (nofrmt) {
        if (this.cur_bchain == 'STEEM') {
          return this.displayUserData.savings_sbd_balance;
        } else {
          return this.displayUserData.savings_hbd_balance;
        }
      }
      if (this.cur_bchain == 'STEEM') {
        return this.numberFormat(parseFloat(this.displayUserData.savings_sbd_balance), 3) + ' ' + ((type == 'STEEM') ? this.$t('SBD') : this.$t('HBD'));
      } else {
        return this.numberFormat(parseFloat(this.displayUserData.savings_hbd_balance), 3) + ' ' + ((type == 'STEEM') ? this.$t('SBD') : this.$t('HBD'));
      }
    },
    setUserPDAfitStatus(result) {
      this.userPDAfit = result;
      //next power down takes place every day same time 10:00 AM UTC
      //console.log(result);
      //console.log(result.user);
      //only display if user is powering down AFIT
      if (result.user && result.daily_afit_transfer) {
        //check current time
        let curDate = new Date();
        let voteDate = new Date();
        let timeString = (curDate.getUTCHours() < 10 ? '0' + curDate.getUTCHours() : curDate.getUTCHours()) + '' + (curDate.getUTCMinutes() < 10 ? '0' + curDate.getUTCMinutes() : curDate.getUTCMinutes());

        //time passed, jump till tomorrow
        if (parseInt(timeString) > 1000) {//10:00 AM
          //add one day till next vote
          voteDate.setDate(voteDate.getDate() + 1);
        }
        voteDate.setUTCHours(10);
        voteDate.setUTCMinutes(0);
        voteDate.setUTCSeconds(0);

        this.nextAfitPDTarget = "" + voteDate;//"August 14, 2019 13:00 GMT";//
        this.afitPowerDownText = this.$t('next_afit_powerdown').replace('AFIT_AMOUNT', this.userPDAfit.daily_afit_transfer + ' AFIT');
        this.countDownReady = true;
      }
    },
    setUserAddedTokens(outcome) {
      if (outcome.error) {
        console.error(outcome);
      } else {
        //update user token count
        if (outcome.afit_se_power) {
          this.userAddedTokens = outcome.afit_amount;
        }
      }
    },
    async completeUserDataRefresh() {
      this.walletDataRefreshing = true;
      try {
        this.tokensLoaded = false;
        this.tokensOfInterestBal = [];
        this.tokenMetrics = [];
        this.tokenMetricsStatus = 'loading';
        this.totalAccountValue = 0;
        this.totalAccountValueReady = false;

        await this.fetchUserData();

        await this.$nextTick();
        this.$forceUpdate();

      } catch (err) {
        console.error('Error in completeUserDataRefresh:', err);
      } finally {
        this.walletDataRefreshing = false;
      }
    },
    fixUserData(newUserData) {
      this.displayUserData = newUserData;
    },
    async fetchUserData() {
      // The account held is another chain's while the "no account on this chain" notice shows.
      if (this.noAccountOnChain) return;
      if (this.accountStale && !(await this.rereadStaleAccount())) return;
      // Guard Clause: Ensure this function doesn't run if the primary user data isn't loaded yet.
      if (!this.displayUserData) {
        console.warn('fetchUserData called before displayUserData was ready. Aborting.');
        return;
      }

      if ((typeof this.user != 'undefined' && this.user != null) || this.displayUser != '') {

        //update user info from blockchain if using steemconnect
        if (!localStorage.getItem('std_login')) {
          try {
            let user_data = await this.$steemconnect.me();
            this.user.account = user_data.account;
          } catch (excp) {
            // It's okay if this fails (e.g., token expired), don't log as a critical error
            // console.log(excp);
          }
        }

        // This redundant assignment is now removed. The `mounted` hook handles setting `displayUserData`.

        // a failed fetch (network, 5xx, {error} body) never shows 0 and never overwrites a
        // balance loaded earlier
        let tokens = NaN;
        try {
          tokens = parseFloat(await this.$store.dispatch('fetchUserTokensReturn', this.displayUser, false));
        } catch (err) {
          console.error('Error fetching AFIT balance:', err);
        }
        if (Number.isFinite(tokens)) {
          this.userTokensWallet = tokens;
          this.tokensLoadFailed = false;
        } else {
          this.tokensLoadFailed = true;
        }
        this.tokensLoaded = true;

        this.$store.dispatch('fetchUserTokens')
        this.$store.dispatch('fetchTransactions', this.displayUser)
        this.fetchHiveFinancialHistory()
        this.$store.dispatch('fetchUserRank')
        this.$store.dispatch('fetchReferrals')
        this.fetchUserPendingRewards(this.targetUserWallet);

        //calculate savings params
        try {
          this.calculateSavingsRewardsParams();
        } catch (error) {
          console.log(error);
        }
        //let's check if user has a pending AFIT tokens exchange
        fetch(process.env.actiAppUrl + 'userHasPendingTokenSwap/' + this.displayUserData.name).then(
          res => {
            res.json().then(json => this.setUserTokenSwapStatus(json)).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //let's grab the full queue of pending AFIT tokens exchange
        fetch(process.env.actiAppUrl + 'getPendingTokenSwapTrans/').then(
          res => {
            res.json().then(json => this.setTokenSwapQueue(json)).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //let's grab the user's history AFIT tokens exchange
        fetch(process.env.actiAppUrl + 'getUserTokenSwapHistory/' + this.displayUserData.name).then(
          res => {
            res.json().then(json => this.setUserTokenSwapHistory(json)).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //grab user settings
        fetch(process.env.actiAppUrl + 'userSettings/' + this.displayUserData.name).then(
          res => {
            res.json().then(json => this.setUserSettings(json)).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //grab user pending withdrawals
        this.getPendingSavingsWithdrawals();

        //grab SP
        this.steemPower = await this.vestsToSteemPower(this.displayUserData.vesting_shares);
        //grab Delegated SP
        this.delegatedSteemPower = await this.vestsToSteemPower(this.displayUserData.delegated_vesting_shares);
        //grab received SP
        this.receivedSteemPower = await this.vestsToSteemPower(this.displayUserData.received_vesting_shares);
        //grab powerdown SP
        this.powerDownRateVal = await this.vestsToSteemPower(this.displayUserData.vesting_withdraw_rate.split(' ')[0]);
        //grab next power down withdrawal date
        this.powerDownWithdrawDate = this.date(this.displayUserData.next_vesting_withdrawal);
        //effective SP
        this.effectiveSteemPower = this.steemPower + this.receivedSteemPower - this.delegatedSteemPower - this.powerDownRateVal;

        //also update claimable amounts
        this.claimableSTEEMRewards();


        //fetch user's AFIT H-E balance
        this.fetchAFITHE();


        //fetch user's AFITX H-E balance
        this.fetchAFITXHE();

        //fetch user's AFITX Rank
        fetch(process.env.actiAppUrl + 'afitxData/' + this.displayUserData.name).then(
          res => {
            res.json().then(json => this.userAFITXRank = json.ind).catch(e => console.log(e))
          }).catch(e => console.log(e))


        // A Hive-Engine node error used to escape here and abort the rest of the wallet
        // load, leaving the total waiting for token prices forever.
        try {
          //fetch user's tokensOfInterest S-E balance
          let tokenData, tokenExtraDetails

          //new full token balance listing
          tokenData = await hsc.find('tokens', 'balances', { account: this.displayUserData.name });
          tokenData = Array.isArray(tokenData) ? tokenData : [];

          this.heTokenDelegations = await hsc.find('tokens', 'delegations', { from: this.displayUserData.name }, 200, 0, []);
          this.heTokenDelegations = Array.isArray(this.heTokenDelegations) ? this.heTokenDelegations : [];

          this.heTokenUnstakes = await hsc.find('tokens', 'pendingUnstakes', { account: this.displayUserData.name }, 200, 0, []);
          this.heTokenUnstakes = Array.isArray(this.heTokenUnstakes) ? this.heTokenUnstakes : [];

          //grab full token data
          tokenExtraDetails = await hsc.find('tokens', 'tokens', {});
          tokenExtraDetails = Array.isArray(tokenExtraDetails) ? tokenExtraDetails : [];

          //loop through tokenData and set proper icon
          for (let x = 0; x < tokenData.length; x++) {
            try {
              let matchEntry = tokenExtraDetails.find(v => v.symbol == tokenData[x].symbol);
              if (matchEntry && matchEntry.metadata) {
                tokenData[x].icon = JSON.parse(matchEntry.metadata).icon
              }
            } catch (parseErr) {
              console.log(parseErr);
            }
          }

          if (tokenData) {
            this.tokensOfInterestBal = tokenData;
            await this.sortTokenData(this.tokenSort, true);
          }

          //extract prices for all user balances
          await this.loadTokenMetrics(tokenData);
        } catch (err) {
          console.error('Error fetching Hive-Engine balances:', err);
          if (this.tokenMetricsStatus !== 'ok') this.tokenMetricsStatus = 'failed';
        }

        //let's grab the user's wallet address
        fetch(process.env.actiAppUrl + 'getUserWalletAddress?user=' + this.displayUserData.name).then(
          res => {
            res.json().then(json => this.setUserWalletAddress(json)).catch(e => console.log(e))
          }).catch(e => console.log(e))


        //check if user is powering down AFIT to SE
        fetch(process.env.actiAppUrl + 'isPoweringDown/' + this.displayUserData.name).then(
          res => {
            res.json().then(json => this.setUserPDAfitStatus(json)).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //grab list of top 25 AFITX token holders
        fetch(process.env.actiAppUrl + 'topAFITXHolders/?count=25').then(
          res => {
            res.json().then(json => {
              this.topAFITXHolders = Array.isArray(json) ? json : []
            }).catch(e => {
              this.topAFITXHolders = []
              console.log(e)
            })
          }).catch(e => console.log(e))

        //grab list of top 100 AFITX token holders
        fetch(process.env.actiAppUrl + 'topAFITXHolders/?count=100').then(
          res => {
            res.json().then(json => this.afitxHoldersList = json).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //grab list of top 100 AFIT token holders
        fetch(process.env.actiAppUrl + 'topAFITHolders/?count=100').then(
          res => {
            res.json().then(json => this.afitHoldersList = json).catch(e => console.log(e))
          }).catch(e => console.log(e))

        //fetch account RC
        this.getRCHF26();
      }
    },
    async sortTokenData(type, keepDir) {
      //sort alpha / default
      this.tokenSort = type;
      if (keepDir) {
        //
      } else {
        this.tsortDir *= -1;
      }
      let upRef = this;
      this.tokensOfInterestBal = this.tokensOfInterestBal.sort(function tokenEntry(a, b) {
        if (type == 'balance') {
          return parseFloat(b[type]) < parseFloat(a[type]) ? -1 * upRef.tsortDir
            : parseFloat(b[type]) > parseFloat(a[type]) ? upRef.tsortDir
              : 0;

        } else if (type == 'usdval') {
          return upRef.usdVal(b, true) < upRef.usdVal(a, true) ? -1 * upRef.tsortDir
            : upRef.usdVal(b, true) > upRef.usdVal(a, true) ? upRef.tsortDir
              : 0;
        }
        return b[type] < a[type] ? -1 * upRef.tsortDir
          : b[type] > a[type] ? upRef.tsortDir
            : 0;
      });
    },
    async setPendingRewards(json) {
      this.pendingRewards = json;
      console.log(this.pendingRewards);
      if (this.pendingRewards.pendingRewards.HIVE || this.pendingRewards.pendingRewards.STEEM || this.pendingRewards.pendingRewards.BLURT) {
        console.log('got results');
        console.log(this.pendingRewards);
      }
    },
    fetchUserPendingRewards(tgtUser) {

      fetch(process.env.actiAppUrl + 'pendingRewards/?user=' + tgtUser).then(
        res => {
          res.json().then(json => this.setPendingRewards(json)).catch(e => console.log(e))
        }).catch(e => console.log(e))
    },
    async fetchAFITHE() {
      if (!this.displayUserData) return;
      let bal = await hsc.findOne('tokens', 'balances', { account: this.displayUserData.name, symbol: 'AFIT' });
      if (bal) {
        this.afit_he_balance = bal.balance;
      }
    },
    fetchAFITXHE() {
      if (!this.displayUserData) return;
      let parnt = this
      hsc.findOne('tokens', 'balances', { account: this.displayUserData.name, symbol: 'AFITX' }).then(
        function (bal) {


          if (bal) {
            parnt.afitx_he_balance = bal.balance;
          }
        }
      )
    },

    setAFITPrice(_afitPrice) {
      const p = parseFloat(_afitPrice);
      if (!isNaN(p)) this.afitPrice = p;
      this.markPrice('afit', !isNaN(p));
    },
    // a price that loaded stays 'ok' even if a later refresh fails
    markPrice(key, loaded) {
      if (loaded) this.priceStatus[key] = 'ok';
      else if (this.priceStatus[key] !== 'ok') this.priceStatus[key] = 'failed';
    },
    // Prices for the tokens this account holds, plus the tokens of interest (claimable
    // rewards, and AFIT/AFITX, which also value its BSC holdings).
    async loadTokenMetrics(balances) {
      const symbols = metricsSymbols(tokensOfInterest, balances);
      const account = this.displayUserData && this.displayUserData.name;
      let fresh = null;
      try {
        fresh = await hsc.find('market', 'metrics', { symbol: { $in: symbols } }, 1000, 0, [], false);
      } catch (err) {
        console.log('Error fetching token metrics:', err);
      }
      // a failed periodic refresh keeps this account's last good prices
      const { metrics, status } = metricsAfterFetch(fresh, this.lastGoodMetrics, account);
      this.tokenMetrics = metrics;
      this.tokenMetricsStatus = status;
      if (Array.isArray(fresh)) this.lastGoodMetrics = { account, metrics: fresh };
    },
    // A wallet load that aborted half-way: anything the total still waits for will
    // never arrive, so show the dash instead of a spinner. A price that lands later
    // still flips back to 'ok'.
    failPendingTotalInputs() {
      this.tokenMetricsStatus = failPending(this.priceStatus, this.neededPrices, this.tokenMetricsStatus).tokenMetricsStatus;
    },
    // Fired without waiting: the total needs these whatever happens to the rest of the load.
    fetchPrices() {
      const fetchPrice = async (url, setter, key) => {
        try {
          const response = await this.retryOperation(async () => {
            const res = await fetch(url);
            return res.json();
          });
          setter(response);
        } catch (err) {
          console.error('Error fetching price:', err);
          if (key) this.markPrice(key, false);
        }
      };
      fetchPrice(`${process.env.actiAppUrl}curAFITPrice`,
        json => this.setAFITPrice(json.unit_price_usd), 'afit');
      fetchPrice(`${process.env.actiAppUrl}AFITBSCPrice`,
        json => this.setAFITBSCPrice(json.price));
      fetchPrice(`${process.env.actiAppUrl}AFITXBSCPrice`,
        json => this.setAFITXBSCPrice(json.price));
      fetchPrice('https://api.coingecko.com/api/v3/simple/price?ids=steem&vs_currencies=usd',
        json => this.setSteemPrice(json.steem.usd), 'steem');
      fetchPrice(`${process.env.actiAppUrl}hivePrice`,
        json => this.setHivePrice(json.hive.usd), 'hive');
      fetchPrice('https://api.coingecko.com/api/v3/simple/price?ids=blurt&vs_currencies=usd',
        json => this.setBlurtPrice(json.blurt.usd), 'blurt');
      fetchPrice('https://api.coingecko.com/api/v3/simple/price?ids=steem-dollars&vs_currencies=usd',
        json => this.setSBDPrice(json['steem-dollars'].usd), 'sbd');
      fetchPrice('https://api.coingecko.com/api/v3/simple/price?ids=hive_dollar&vs_currencies=usd',
        json => this.setHBDPrice(json['hive_dollar'].usd), 'hbd');
    },
    setAFITBSCPrice(_afitPrice) {
      const p = parseFloat(_afitPrice);
      if (!isNaN(p)) this.afitBSCPrice = p;
    },
    setAFITXBSCPrice(_afitxPrice) {
      const p = parseFloat(_afitxPrice);
      if (!isNaN(p)) this.afitxBSCPrice = p;
      console.log('afitxBSCPrice' + this.afitxBSCPrice);
    },
    setUserTokenSwapStatus(result) {
      //handles setting user token swap status
      if (result.user_pending_swap) {
        this.pendingTokenSwap = result.user_pending_swap
      } else {
        this.pendingTokenSwap = '';
      }
      //
    },
    setTokenSwapQueue(result) {
      //handles setting the current tokenSwapQueue
      this.tokenSwapQueue = result && typeof result === 'object' ? result : {}
      if (!Array.isArray(this.tokenSwapQueue.pendingTransactions)) {
        this.$set(this.tokenSwapQueue, 'pendingTransactions', [])
      }
      this.getUserQueueDetails();
    },
    getUserQueueDetails() {
      let entryList = Array.isArray(this.tokenSwapQueue.pendingTransactions)
        ? this.tokenSwapQueue.pendingTransactions
        : []
      //sets proper full entry for user's token queue exchange details
      this.userTokenSwapPending = '';
      for (let i = 0, max = entryList.length; i < max; i++) {
        if (entryList[i].user === this.displayUserData.name) {
          //found our user
          this.userTokenSwapPending = entryList[i];
          break;
        }
      }
    },
    setUserTokenSwapHistory(result) {
      //handles setting the user's token swap history
      this.userTokenSwapHistory = result;
    },
    renderBal(token) {
      let prec = this.tokenOfInterestPrecision[token.symbol];
      return this.numberFormat(token.balance, prec);
    },
    renderStake(token, type) {
      try {
        let totalStaked = 0;
        let prec = this.tokenOfInterestPrecision[token.symbol];
        if (type) {
          switch (type) {
            case 1: return this.numberFormat(parseFloat(token.stake), prec);
            case 2: return this.numberFormat(parseFloat(token.delegationsIn), prec);
            case 3: return this.numberFormat(parseFloat(token.pendingUnstake), prec);
            case 4: return this.numberFormat(parseFloat(token.delegationsOut), prec);
          }
        }
        totalStaked += parseFloat(token.delegationsIn) + parseFloat(token.stake) + parseFloat(token.delegationsOut);
        return this.numberFormat(totalStaked, prec);
      } catch (err) {
        console.log(err);
        return '';
      }
    },
    delegStake(token) {
      let prec = this.tokenOfInterestPrecision[token.symbol];
      return this.numberFormat(parseFloat(token.delegationsOut), prec);
    },
    renderTokenVal(amount, symbol) {
      if (this.tokenOfInterestPrecision[symbol]) {
        let prec = this.tokenOfInterestPrecision[symbol];
        return this.numberFormat(amount / Math.pow(10, prec), prec)
      }
    },
    setUserSettings(result) {
      //console.log('fetched user settings');
      //console.log(result)
      if (result && result.settings) {
        let val = result.settings
        console.log(val)
        this.user_settings = val;
        if (val.show_only_tokens_interest !== undefined || val.hide_small_balances !== undefined) {
          this.hide_small_balances = val.hide_small_balances;
          this.show_only_tokens_interest = val.show_only_tokens_interest;
          this.settings_set = true;
        }
      }
    },
    setUserClaimableSETokens(result) {
      let par = this;
      this.claimableSETokens = [];
      //loop through our tokens of interest to fetch them and allow users to claim their rewards
      tokensOfInterest.forEach(function (item, index) {
        try {
          let tokenDetails = result[item];
          //if we have pending rewards
          if (tokenDetails && tokenDetails.pending_token > 0) {
            par.claimableSETokens.push({ symbol: tokenDetails.symbol, amount: tokenDetails.pending_token });
          }
        } catch (e) {
          console.error(e);
        }
      });
    },
    // Each chain names its vesting fund after its coin (total_vesting_fund_hive / _blurt /
    // _steem), so properties loaded for another chain (or not yet) lack this chain's field.
    propertiesMatchChain() {
      return !!(this.properties && this.properties['total_vesting_fund_' + String(this.cur_bchain || 'HIVE').toLowerCase()]);
    },
    async vestsToSteemPower(vests) {
      //function handles converting Vests to SP
      try {
        let chainLnk = this.setProperNode();
        if (!this.propertiesMatchChain()) {
          this.properties = await chainLnk.api.getDynamicGlobalPropertiesAsync();
        }
        if (this.cur_bchain == 'STEEM') {
          let totalSteem = Number(this.properties.total_vesting_fund_steem.split(' ')[0]);
          let totalVests = Number(this.properties.total_vesting_shares.split(' ')[0]);
          vests = Number(vests.split(' ')[0]);
          return (totalSteem * (vests / totalVests));
        } else if (this.cur_bchain == 'BLURT') {
          let totalSteem = Number(this.properties.total_vesting_fund_blurt.split(' ')[0]);
          let totalVests = Number(this.properties.total_vesting_shares.split(' ')[0]);
          vests = Number(vests.split(' ')[0]);
          return (totalSteem * (vests / totalVests));
        } else {
          let totalSteem = Number(this.properties.total_vesting_fund_hive.split(' ')[0]);
          let totalVests = Number(this.properties.total_vesting_shares.split(' ')[0]);
          vests = Number(vests.split(' ')[0]);
          return (totalSteem * (vests / totalVests));
        }
      } catch (err) {
        console.error('vestsToSteemPower error:', err);
        return 0;
      }
    },
    async steemPowerToVests(steemPower) {
      //function handles conversting SP to Vests
      let chainLnk = this.setProperNode();
      if (!this.propertiesMatchChain()) {
        this.properties = await chainLnk.api.getDynamicGlobalPropertiesAsync();
      }
      if (this.cur_bchain == 'STEEM') {
        let totalSteem = Number(this.properties.total_vesting_fund_steem.split(' ')[0]);
        let totalVests = Number(this.properties.total_vesting_shares.split(' ')[0]);
        return parseFloat(steemPower * totalVests / totalSteem).toFixed(6);
      } else if (this.cur_bchain == 'BLURT') {
        let totalSteem = Number(this.properties.total_vesting_fund_blurt.split(' ')[0]);
        let totalVests = Number(this.properties.total_vesting_shares.split(' ')[0]);
        return parseFloat(steemPower * totalVests / totalSteem).toFixed(6);
      } else {
        let totalSteem = Number(this.properties.total_vesting_fund_hive.split(' ')[0]);
        let totalVests = Number(this.properties.total_vesting_shares.split(' ')[0]);
        return parseFloat(steemPower * totalVests / totalSteem).toFixed(6);
      }
    },
    claimableSTEEMRewards() {
      //function handles preparing claimable STEEM rewards
      if ((typeof this.user != 'undefined' && this.user != null) || this.displayUserData != '') {
        try {
          this.claimVests = this.displayUserData.reward_vesting_balance;
          if (this.cur_bchain == 'HIVE') {
            this.claimSTEEM = this.displayUserData.reward_hive_balance;
            this.claimSP = this.displayUserData.reward_vesting_hive + " POWER";
            this.claimSTEEM = this.claimSTEEM.replace('STEEM', 'HIVE');
            this.claimSBD = this.displayUserData.reward_hbd_balance;
          } else if (this.cur_bchain == 'STEEM') {
            this.claimSTEEM = this.displayUserData.reward_steem_balance;
            this.claimSP = this.displayUserData.reward_vesting_steem + " POWER";
            this.claimSBD = this.displayUserData.reward_sbd_balance;
          } else if (this.cur_bchain == 'BLURT') {
            this.claimSTEEM = this.displayUserData.reward_blurt_balance;
            this.claimSP = this.displayUserData.reward_vesting_blurt + " POWER";
            this.claimSBD = 0;
          }
          console.log('claimable rewards' + (this.claimSP + this.claimSTEEM + this.claimSBD));
          return this.claimSP + this.claimSTEEM + this.claimSBD;
        } catch (err) {
          console.error('claimableSTEEMRewards error:', err);
          return '';
        }
      }
      return '';
    },

    async calculateSavingsRewardsParams() {
      if (this.cur_bchain !== 'HIVE') return; // HBD savings interest exists only on Hive
      //current interest rate set by witnesses
      if (!this.propertiesMatchChain()) {
        let chainLnk = this.setProperNode();
        this.properties = await chainLnk.api.getDynamicGlobalPropertiesAsync();
      }
      const hbdInterestRate = this.properties.hbd_interest_rate;

      this.hbdInterestRate = hbdInterestRate;
      console.log(this.properties);
      console.log('hbdInterestRate:' + hbdInterestRate);

      const lastIPaymentRelative =
        this.displayUserData.savings_hbd_last_interest_payment == "1970-01-01T00:00:00"
          ? null
          : this.$dateToFullRelative(this.displayUserData.savings_hbd_last_interest_payment);

      this.lastIPaymentRelative = lastIPaymentRelative;
      const lastIPaymentDiff = this.$dayDiff(
        this.displayUserData.savings_hbd_last_interest_payment == "1970-01-01T00:00:00"
          ? this.displayUserData.savings_hbd_seconds_last_update
          : this.displayUserData.savings_hbd_last_interest_payment
      );

      //720hrs=30 days
      const remainingHours =
        720 -
        this.$hourDiff(
          this.displayUserData.savings_hbd_last_interest_payment == "1970-01-01T00:00:00"
            ? this.displayUserData.savings_hbd_seconds_last_update
            : this.displayUserData.savings_hbd_last_interest_payment
        );
      console.log('remaininghours:' + remainingHours);
      this.remainingHours = remainingHours;

      const secondsSincePayment = this.$secondDiff(this.displayUserData.savings_hbd_seconds_last_update);
      console.log('secondsSincePayment :' + secondsSincePayment)
      const pendingSeconds = parseFloat(this.displayUserData.savings_hbd_balance) * secondsSincePayment;
      console.log('pendingSeconds :' + pendingSeconds)
      const secondsToEstimate = this.displayUserData.savings_hbd_seconds / 1000 + pendingSeconds;
      console.log('secondsToEstimate :' + secondsToEstimate)
      const estimatedUIn = (secondsToEstimate / (60 * 60 * 24 * 365)) * (this.hbdInterestRate / 10000);
      console.log('last payment made:' + lastIPaymentRelative)
      const estimatedInterest = this.numberFormat(estimatedUIn, 3);
      console.log('estimatedInterest :$' + estimatedInterest)
      this.estimatedInterest = estimatedInterest;
      const remainingDays = 30 - lastIPaymentDiff;
      console.log('remainingDays :' + remainingDays)
      this.remainingDays = remainingDays;
    },


    async claimSavingsRewards() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;

      //check if we need active key
      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        //check for active key
        if (this.$refs["claim-savings-rew-act-key"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
        /*let confirmPopup = confirm(this.$t('confirm_cancel_withdraw'));
        if (!confirmPopup){
          return;
        }*/
      }

      //to claim rewards, need to issue 2 ops, transfer + cancel transfer
      let request_id = Math.floor(Date.now() / 1000)//timestamp
      let opname = 'transfer_from_savings';
      let params = {
        "from": this.user.account.name,
        "to": this.user.account.name,
        "request_id": request_id,//timestamp
        "amount": parseFloat("0.001").toFixed(3) + ' HBD',
        "memo": this.$t('claim_rewards_trx'),
      };
      let opname2 = 'cancel_transfer_from_savings';
      let params2 = {
        "from": this.user.account.name,
        "request_id": request_id
      };
      this.claiming_rewards = true;
      let res;
      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {

        res = await hive.broadcast.sendAsync(
          { operations: [[opname, params], [opname2, params2]], extensions: [] },
          { active: this.$refs["claim-savings-rew-act-key"].value }).catch(err => {
            console.log(err);
          });
      } else {
        res = await this.processTrxFunc(opname, params, true, opname2, params2);
      }
      console.log(res);
      this.confirmCompletion('claimrewards', 0, res);

      this.claiming_rewards = false;
      /*let res = await this.processTrxFunc('custom_json', cstm_params);
      const rid = new Date().getTime() >>> 0;
      const op: Operation = [
        "transfer_from_savings",
        {
        from,
        to,
        amount,
        memo,
        request_id: rid
        }
      ];
      const cop: Operation = [
        "cancel_transfer_from_savings",
        {
        from,
        request_id: rid
        }
      ];
      */
    },
    async claimTokenRewards() {
      //function handles claiming token rewards
      this.claimingTokens = true;
      //build list of claimable tokens
      let claimableTokens = [];
      this.claimableSETokens.forEach(function (item, index) {
        claimableTokens.push({ symbol: item.symbol });
      });
      //broadcast the transaction to Steem BC
      let cstm_params = {
        required_auths: [],
        required_posting_auths: [this.user.account.name],
        id: 'scot_claim_token',
        json: JSON.stringify(claimableTokens)
      };
      console.log(this.stdLogin);

      let res = await this.processTrxFunc('custom_json', cstm_params);

      console.log('trx status:' + res.success);
      if (res.success) {
        this.$notify({
          group: 'success',
          text: this.$t('tokens_claimed_successfully'),
          position: 'top center'
        })
        //reset claimable tokens
        this.claimableSETokens = [];

        //also run after 30 seconds a refresh on token count
        setTimeout(this.fetchTokenBalance, 20);
      }
      this.claimingTokens = false;
    },
    async fetchTokenBalance() {
      if (!this.displayUserData) {
        console.warn('fetchTokenBalance called before displayUserData was ready. Aborting.');
        return;
      }
      try {
        const tokenData = await hsc.find('tokens', 'balances', { account: this.displayUserData.name });
        const tokenExtraDetails = await hsc.find('tokens', 'tokens', {});

        if (this.cur_bchain == 'HIVE' && Array.isArray(tokenExtraDetails)) {
          this.tokenOfInterestPrecision = [];
          tokensOfInterest.forEach(symbol => {
            const entry = tokenExtraDetails.find(v => v.symbol === symbol);
            if (entry && entry.precision != null) {
              this.tokenOfInterestPrecision[symbol] = entry.precision;
            }
          });
        }

        if (Array.isArray(tokenData)) {
          tokenData.forEach(token => {
            try {
              const matchEntry = tokenExtraDetails.find(v => v.symbol == token.symbol);
              if (matchEntry && matchEntry.precision != null) this.tokenPrecision[token.symbol] = matchEntry.precision;
              if (matchEntry && matchEntry.metadata) {
                try {
                  const metadata = JSON.parse(matchEntry.metadata);
                  token.icon = metadata.icon;
                } catch (parseErr) {
                  console.log('Error parsing metadata for token:', token.symbol);
                }
              }
            } catch (err) {
              console.log('Error processing token:', token.symbol);
            }
          });
        }

        if (tokenData) {
          this.tokensOfInterestBal = tokenData;
          await this.sortTokenData(this.tokenSort, true);
        }

        await this.loadTokenMetrics(Array.isArray(tokenData) ? tokenData : []);

      } catch (err) {
        console.error('Error in fetchTokenBalance:', err);
      }
    },
    zeroClaimableDisplay() {
      // Reflect a just-succeeded claim immediately. The claimable section is driven
      // by these values, and node propagation lags the tx, so without an optimistic
      // clear the just-claimed pending balance intermittently keeps showing.
      this.claimVests = '0.000000 VESTS';
      this.claimSP = '0.000 POWER';
      this.claimSBD = (this.cur_bchain === 'STEEM') ? '0.000 SBD' : '0.000 HBD';
      this.claimSTEEM = (this.cur_bchain === 'BLURT') ? '0.000 BLURT'
        : (this.cur_bchain === 'STEEM') ? '0.000 STEEM' : '0.000 HIVE';
    },
    rewardBalancesCleared(acct) {
      // true once the chain shows no unclaimed reward balances on the account
      const num = v => parseFloat((v || '0').toString().split(' ')[0]) || 0;
      return num(acct.reward_vesting_balance) === 0
        && num(acct.reward_hive_balance || acct.reward_steem_balance || acct.reward_blurt_balance) === 0
        && num(acct.reward_hbd_balance || acct.reward_sbd_balance) === 0;
    },
    async pollClaimableUntilCleared(attempts = 5, delayMs = 3000) {
      // A single fixed-delay refetch is unreliable — the node may not have applied
      // the claim yet, so the pending balance reappears (the reported intermittent
      // bug). Poll until the chain confirms the reward balances are zero, then sync
      // displayUserData and re-derive the claimable values.
      const chainLnk = this.setProperNode();
      for (let i = 0; i < attempts; i++) {
        await new Promise(r => setTimeout(r, delayMs));
        try {
          const res = await chainLnk.api.getAccountsAsync([this.displayUser]);
          if (res && res.length && this.rewardBalancesCleared(res[0])) {
            this.displayUserData = res[0];
            this.claimableSTEEMRewards();
            break;
          }
        } catch (e) {
          console.error('pollClaimableUntilCleared error:', e);
        }
      }
      this.fetchUserData();
    },
    async claimRewards() {
      //function handles claiming STEEM rewards
      this.error_proceeding = false;
      this.error_msg = '';
      if (this.refuseOtherChain()) return;
      if (!localStorage.getItem('std_login')) {
        var link = this.$steemconnect.sign('claim-reward-balance', {
          account: this.user.account.name,
          reward_hive: this.claimSTEEM,
          reward_hbd: this.claimSBD,
          reward_vests: this.claimVests,
          auto_return: true,
        }, this.signReturnUrl('claim rewards'));

        window.open(link);
        // The claim is signed in the SC popup; we don't get a success callback here,
        // so poll the chain and only clear the section once it confirms zero rewards.
        this.pollClaimableUntilCleared();

        //Below would have been preferred approach, but claimRewardBalance keeps failing as it requires more authority. Keeping here for future further exploration
        /*
        console.log(this.claimSTEEM.split(' ')[0]);
        console.log(this.claimSBD.split(' ')[0]);
        console.log(this.claimVests.split(' ')[0]);
        await this.$steemconnect.claimRewardBalance(this.user.account.name, this.claimSTEEM, this.claimSBD, this.claimSP);
        console.log('done');*/
      } else {
        this.claimRewardsProcess = true;
        let chainLnk = this.setProperNode();
        console.log('claiming rewards');
        //TODO: below replace functions are needed for compatibility now with steem-js still using STEEM & SBD terminology for HIVE
        let cstm_params = {
          "account": this.user.account.name,
          "reward_steem": this.claimSTEEM,
          "reward_sbd": this.claimSBD,
          "reward_vests": this.claimVests
        };

        if (this.cur_bchain == 'HIVE') {
          cstm_params = {
            "account": this.user.account.name,
            "reward_hive": this.claimSTEEM,
            "reward_hbd": this.claimSBD,
            "reward_vests": this.claimVests
          };
        } else if (this.cur_bchain == 'BLURT') {
          cstm_params = {
            "account": this.user.account.name,
            "reward_blurt": this.claimSTEEM,
            //"reward_hbd": this.claimSBD,
            "reward_vests": this.claimVests
          };
        }
        let res = await this.processTrxFunc('claim_reward_balance', cstm_params);
        console.log('done with claim')
        console.log(res.success);
        if (res.success) {
          this.confirmCompletion('claimrewards', 0, res);
          this.claimRewardsProcess = false;
          // Broadcast confirmed: clear the section immediately, then reconcile with
          // the chain (rides out node-propagation lag instead of one fixed 3s guess).
          this.zeroClaimableDisplay();
          this.pollClaimableUntilCleared();
        } else {
          this.signFailed();
        }
        /*steem.broadcast.claimRewardBalanceAsync(this.user.account.name,this.claimSTEEM, this.claimSBD, this.claimSP).then(
          res => ).catch(err=>console.log(err));*/
      }
    },
    transferToSavings(cur) {
      this.fundActivityMode = this.TRANSFER_FUNDS_SAVINGS;
      this.transferType = cur;
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    transferFromSavings(cur) {
      this.fundActivityMode = this.REMOVE_FUNDS_SAVINGS;
      this.transferType = cur;
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    transferFunds(cur) {
      //function handles opening/closing transfer section

      //set proper Fund Activity Mode controlling the display
      //if (this.fundActivityMode == this.TRANSFER_FUNDS ){
      //  this.fundActivityMode = 0;
      //}else{
      this.fundActivityMode = this.TRANSFER_FUNDS;
      //this.$refs['transfer-type'].value = cur;
      this.transferType = cur;
      //}
      //hide upper activity section
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    powerUpFunds() {
      //function handles opening/closing of power up section

      //set proper Fund Activity Mode controlling the display
      //if (this.fundActivityMode == this.POWERUP_FUNDS ){
      //  this.fundActivityMode = 0;
      //}else{
      this.fundActivityMode = this.POWERUP_FUNDS;
      //}
      //hide upper activity section
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    powerDownFunds() {
      //function handles opening/closing of power up section

      //set proper Fund Activity Mode controlling the display
      //if (this.fundActivityMode == this.POWERDOWN_FUNDS ){
      //  this.fundActivityMode = 0;
      //}else{
      this.fundActivityMode = this.POWERDOWN_FUNDS;
      //}
      //hide upper activity section
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    delegateFunds() {
      //function handles opening/closing of delegation section

      //set proper Fund Activity Mode controlling the display
      //if (this.fundActivityMode == this.DELEGATE_FUNDS ){
      //  this.fundActivityMode = 0;
      //}else{
      this.fundActivityMode = this.DELEGATE_FUNDS;
      //}
      //hide upper activity section
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    showBSCAddress() {
      this.fundActivityMode = 0;
      //}
      //hide upper activity section
      this.afitActivityMode = this.showBSCDetails;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    delegateRCs() {
      //function handles opening/closing of RC delegation section

      //set proper Fund Activity Mode controlling the display
      //if (this.fundActivityMode == this.DELEGATE_RCS ){
      //  this.fundActivityMode = 0;
      //}else{
      this.fundActivityMode = this.DELEGATE_RCS;
      //}
      //hide upper activity section
      this.afitActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAction();
    },
    async cancelSavingsWithdrawal(request_id) {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        //check for active key
        if (this.$refs["cancel-withdraw-act-key"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
        let confirmPopup = confirm(this.$t('confirm_cancel_withdraw'));
        if (!confirmPopup) {
          return;
        }
      }

      this.error_proceeding = false;
      this.error_msg = '';
      //const recipient = this.$refs["transfer-recipient"].$refs['input'].value.trim().toLowerCase();
      /*if (!localStorage.getItem('std_login')) {

        //https://steemconnect.com/sign/transfer?from=mcfarhat&to=mcfarhat&amount=20.000%20STEEM&memo=test
        var link = this.$steemconnect.sign('transfer', {
          from: this.user.account.name,
          to: recipient,
          amount: this.$refs["transfer-amount"].value + ' ' + this.transferType,
          memo: this.$refs["transfer-memo"].value,
          auto_return: true,
        }, window.location.origin + '/wallet?op=transfer&status=success');
        //launch the SC window
        window.open(link);
      } else*/
      if ((localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) ||
        (localStorage.getItem('acti_login_method') == 'hiveauth')) {
        console.log(this.transferType);
        console.log('>>pop')
        /*return new Promise((resolve) => {
          window.hive_keychain.requestTransfer(this.user.account.name, this.$refs["transfer-recipient"].value, parseFloat(this.$refs["transfer-amount"].value).toFixed(3),this.$refs["transfer-memo"].value,this.transferType,(response) => {
          console.log(response);
          this.confirmCompletion('transfer', this.$refs["transfer-amount"].value, response)
          }, true);
        });	*/
        let opname = 'cancel_transfer_from_savings';
        let params = {
          "from": this.user.account.name,
          "request_id": request_id
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('cancel-savings-withdraw', '', res)
        } else {
          this.signFailed();
        }

      } else if (!localStorage.getItem('std_login')) {
        // no HiveSigner link for this one
        this.signFailed();
      } else {
        this.transferProcess = true;
        let chainLnk = this.setProperNode();

        console.log(this.transferType)
        //return;
        //transferToVesting(wif, from, to, amount)
        let res = await chainLnk.broadcast.cancelTransferFromSavingsAsync(this.$refs["cancel-withdraw-act-key"].value, this.user.account.name, //from
          request_id
        ).then(
          res => this.confirmCompletion('cancel-savings-withdraw', '', res)).catch(this.signFailed);
      }
    },
    // Runs one signing action; until it is answered a second press asks for nothing.
    async signOnce(action, ...args) {
      if (this.signing) return;
      const turn = { panel: action === this.cancelSavingsWithdrawal || action === this.claimSavingsRewards };
      this.signing = turn;
      try {
        return await action(...args);
      } finally {
        if (this.signing === turn) this.signing = null;
      }
    },
    typedTokenAmount(ref, symbol) {
      return tokenAmount(this.$refs[ref].value, this.tokenPrecision[symbol]) || '';
    },
    signFailed(err) {
      if (err) console.log(err);
      this.error_proceeding = true;
      this.error_msg = this.$t('error_performing_operation');
      this.transferProcess = this.powerUpProcess = this.powerDownProcess = this.delegateProcess = this.claimRewardsProcess = false;
    },
    // Keychain, HiveAuth and HiveSigner sign on Hive only, whichever chain the wallet shows
    refuseOtherChain() {
      const typedKey = this.isStdLogin && !(this.isKeychainLogin || this.isHiveauthLogin);
      if (this.cur_bchain === 'HIVE' || typedKey) return false;
      this.error_proceeding = true;
      this.error_msg = this.$t('switch_to_hive');
      return true;
    },
    // where HiveSigner comes back to: the own wallet by name, which loads without waiting for a login
    signReturnUrl(op) {
      return window.location.origin + this.localePath('/@' + this.user.account.name + '/wallet') + '?op=' + encodeURIComponent(op) + '&status=success';
    },
    engineSignLink(contractName, contractAction, contractPayload, opKey) {
      return this.$steemconnect.sign('custom_json', {
        required_auths: JSON.stringify([this.user.account.name]),
        required_posting_auths: '[]',
        id: process.env.hiveEngineChainId,
        json: JSON.stringify({ contractName, contractAction, contractPayload }),
        authority: 'active',
        auto_return: true,
      }, this.signReturnUrl(this.$t(opKey)));
    },
    async proceedRemoveSavings() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (looksLikeKey(this.$refs["transfer-memo"].value)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('key_in_text');
        return;
      }
      //console.log(this.user.account);
      //function handles sending to savings
      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        let confirmPopup = confirm(this.$t('confirm_transfer'));
        if (!confirmPopup) {
          return;
        }
      }

      this.error_proceeding = false;
      this.error_msg = '';
      //ensure we have proper values
      if (this.$refs["transfer-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }
      const amount = chainAmount(this.$refs["transfer-amount"].value);
      if (!(amount > 0)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-trans"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }

      /*const recipient = this.$refs["transfer-recipient"].$refs['input'].value.trim().toLowerCase();

      if (!localStorage.getItem('std_login')) {

        //https://steemconnect.com/sign/transfer?from=mcfarhat&to=mcfarhat&amount=20.000%20STEEM&memo=test
        var link = this.$steemconnect.sign('transfer', {
          from: this.user.account.name,
          to: recipient,
          amount: this.$refs["transfer-amount"].value + ' ' + this.transferType,
          memo: this.$refs["transfer-memo"].value,
          auto_return: true,
        }, window.location.origin + '/wallet?op=transfer&status=success');
        //launch the SC window
        window.open(link);
      } else*/
      if (!localStorage.getItem('std_login')) {
        // no HiveSigner link for this one
        this.signFailed();
      } else if ((localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) ||
        (localStorage.getItem('acti_login_method') == 'hiveauth')) {
        console.log(this.transferType);
        console.log('>>pop')
        /*return new Promise((resolve) => {
          window.hive_keychain.requestTransfer(this.user.account.name, this.$refs["transfer-recipient"].value, parseFloat(this.$refs["transfer-amount"].value).toFixed(3),this.$refs["transfer-memo"].value,this.transferType,(response) => {
          console.log(response);
          this.confirmCompletion('transfer', this.$refs["transfer-amount"].value, response)
          }, true);
        });	*/
        let opname = 'transfer_from_savings';
        let params = {
          "from": this.user.account.name,
          "to": this.user.account.name,
          "request_id": Math.floor(Date.now() / 1000),//timestamp
          "amount": amount + ' ' + this.transferType,
          "memo": this.$refs["transfer-memo"].value
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('transfer', amount, res)
        } else {
          this.signFailed();
        }

      } else {
        this.transferProcess = true;
        let chainLnk = this.setProperNode();

        console.log(this.transferType)
        //return;
        //transferToVesting(wif, from, to, amount)
        let res = await chainLnk.broadcast.transferFromSavingsAsync(this.$refs["p-ac-key-trans"].value, this.user.account.name, //from
          Math.floor(Date.now() / 1000),//timestamp
          this.user.account.name,
          amount + ' ' + this.transferType,
          this.$refs["transfer-memo"].value).then(
            res => this.confirmCompletion('transfer', amount, res)).catch(this.signFailed);
      }
    },
    async proceedTransferSavings() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (looksLikeKey(this.$refs["transfer-memo"].value)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('key_in_text');
        return;
      }
      //function handles sending to savings
      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        let confirmPopup = confirm(this.$t('confirm_transfer'));
        if (!confirmPopup) {
          return;
        }
      }

      const recipient = this.$refs["transfer-recipient"].$refs['input'].value.trim().toLowerCase();

      this.error_proceeding = false;
      this.error_msg = '';
      if (recipient && !isValidHiveAccountName(recipient)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('invalid_account_name');
        return;
      }
      //ensure we have proper values
      if (recipient == '' ||
        this.$refs["transfer-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }
      const amount = chainAmount(this.$refs["transfer-amount"].value);
      if (!(amount > 0)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-trans"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }

      //make sure user is fine sending to this recipient
      if (badActors.includes(recipient)) {
        let confirmPopup = confirm(this.$t('confirm_bad_actor_transfer'));
        if (!confirmPopup) {
          return;
        }
      }

      if (!localStorage.getItem('std_login')) {

        //https://steemconnect.com/sign/transfer?from=mcfarhat&to=mcfarhat&amount=20.000%20STEEM&memo=test
        var link = this.$steemconnect.sign('transfer-to-savings', {
          from: this.user.account.name,
          to: recipient,
          amount: amount + ' ' + this.transferType,
          memo: this.$refs["transfer-memo"].value,
          auto_return: true,
        }, this.signReturnUrl('transfer'));
        //launch the SC window
        window.open(link);
      } else if ((localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) ||
        (localStorage.getItem('acti_login_method') == 'hiveauth')) {
        //console.log(this.transferType);
        //console.log('>>pop')
        /*return new Promise((resolve) => {
          window.hive_keychain.requestTransfer(this.user.account.name, this.$refs["transfer-recipient"].value, parseFloat(this.$refs["transfer-amount"].value).toFixed(3),this.$refs["transfer-memo"].value,this.transferType,(response) => {
          console.log(response);
          this.confirmCompletion('transfer', this.$refs["transfer-amount"].value, response)
          }, true);
        });	*/
        let opname = 'transfer_to_savings';
        let params = {
          "from": this.user.account.name,
          "to": recipient,
          "amount": amount + ' ' + this.transferType,
          "memo": this.$refs["transfer-memo"].value
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('transfer', amount, res)
        } else {
          this.signFailed();
        }

      } else {
        this.transferProcess = true;
        let chainLnk = this.setProperNode();

        //console.log(this.transferType)
        //return;
        //transferToVesting(wif, from, to, amount)
        let res = await chainLnk.broadcast.transferToSavingsAsync(this.$refs["p-ac-key-trans"].value, this.user.account.name, recipient, amount + ' ' + this.transferType, this.$refs["transfer-memo"].value).then(
          res => this.confirmCompletion('transfer', amount, res)).catch(this.signFailed);
      }
    },

    async proceedTransfer() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (looksLikeKey(this.$refs["transfer-memo"].value)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('key_in_text');
        return;
      }
      //function handles the actual processing of the transfer

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        let confirmPopup = confirm(this.$t('confirm_transfer'));
        if (!confirmPopup) {
          return;
        }
      }

      const recipient = this.$refs["transfer-recipient"].$refs['input'].value.trim().toLowerCase();//.value.trim().toLowerCase();
      const memo = this.$refs["transfer-memo"].value.trim();
      if (recipient && !isValidHiveAccountName(recipient)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('invalid_account_name');
        return;
      }

      //make sure user is fine sending to this recipient
      if (badActors.includes(recipient)) {
        let confirmPopup = confirm(this.$t('confirm_bad_actor_transfer'));
        if (!confirmPopup) {
          return;
        }
      }

      //check if user is sending funds to an exchange
      // Case-insensitive check
      const matchExch = process.env.exchangesList.find(exchange => exchange.address.toLowerCase() === recipient);
      if (matchExch) {
        //exchanges don't support HBD, if he is trying to send HBD, bail out
        if (this.transferType == 'HBD') {
          this.error_proceeding = true;
          this.error_msg = this.$t('exchange_do_not_allow_hbd');
          this.$notify({
            group: 'error',
            text: this.$t('exchange_do_not_allow_hbd'),
            position: 'top center'
          })
          return;
        }
        //also check for memo
        if (memo == "") {
          this.error_proceeding = true;
          this.error_msg = this.$t('exchange_requires_memo');
          this.$refs["transfer-memo"].focus();
          this.$notify({
            group: 'error',
            text: this.$t('exchange_requires_memo'),
            position: 'top center'
          })
          return;
        }
      }

      //return;

      this.error_proceeding = false;
      this.error_msg = '';
      //ensure we have proper values
      if (recipient == '' ||
        this.$refs["transfer-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }
      const amount = chainAmount(this.$refs["transfer-amount"].value);
      if (!(amount > 0)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-trans"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }

      if (!localStorage.getItem('std_login')) {

        //https://steemconnect.com/sign/transfer?from=mcfarhat&to=mcfarhat&amount=20.000%20STEEM&memo=test
        var link = this.$steemconnect.sign('transfer', {
          from: this.user.account.name,
          to: recipient,
          amount: amount + ' ' + this.transferType,
          memo: memo,
          auto_return: true,
        }, this.signReturnUrl('transfer'));
        //launch the SC window
        window.open(link);
      } else if ((localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain)) {
        console.log(this.transferType);
        console.log('>>pop')
        return new Promise((resolve) => {
          window.hive_keychain.requestTransfer(this.user.account.name, recipient, amount, memo, this.transferType, (response) => {
            resolve();
            console.log(response);
            this.confirmCompletion('transfer', amount, response)
          }, true);
        });
      } else if (this.isHiveauthLogin) {
        let opname = 'transfer';
        let params = {
          "from": this.user.account.name,
          "to": recipient,
          "amount": amount + ' ' + this.transferType,
          "memo": memo
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('transfer', amount, res)
        } else {
          this.signFailed();
        }
      } else {
        this.transferProcess = true;
        let chainLnk = this.setProperNode();

        console.log(this.transferType)
        //return;
        //transferToVesting(wif, from, to, amount)
        let res = await chainLnk.broadcast.transferAsync(this.$refs["p-ac-key-trans"].value, this.user.account.name, recipient, amount + ' ' + this.transferType, memo).then(
          res => this.confirmCompletion('transfer', amount, res)).catch(this.signFailed);
      }
    },
    transferTypeChange(e) {
      //handles the drop down select option to ensure we have proper value
      if (e.target.options.selectedIndex > -1) {
        this.transferType = e.target.options[e.target.options.selectedIndex].value;
      }
    },
    calculateHBDAmount(e) {
      //only call upon it if transfer AFIT to BSC and calculate needed HBD amount
      if (this.curTokenAction == this.TRANSFER_BSC) {
        let afitVal = this.$refs['token-powerup-amount'].value.trim()
        let hbdVal = this.$refs['token-hbd-amount'].value.trim()
        let matchHbd = parseFloat(afitVal) * this.afitHBDRate;
        matchHbd = parseFloat(matchHbd.toFixed(2));
        if (matchHbd < 0.1) matchHbd = 0.1;
        this.$refs['token-hbd-amount'].value = matchHbd;
      }
      /*if (isNaN(hbdVal) || this.$refs["token-powerup-amount"].value == 0){
      this.error_proceeding = true;
      this.error_msg = this.$t('amount_positive_int');
      return;
      }
      console.log(afitVal)
      console.log(hbdVal)*/

    },
    async proceedPowerUp() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (this.refuseOtherChain()) return;
      //function handles the actual processing of the power up
      if (!this.isKeychainLogin && !this.isHiveauthLogin) {
        let confirmPopup = confirm(this.$t('confirm_power_up'));
        if (!confirmPopup) {
          return;
        }
      }
      this.error_proceeding = false;
      this.error_msg = '';
      const recipient = this.$refs["powerup-recipient"].value.trim().toLowerCase();
      //ensure we have proper values
      if (recipient == '' ||
        this.$refs["powerup-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }
      if (!isValidHiveAccountName(recipient)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('invalid_account_name');
        return;
      }
      const amount = chainAmount(this.$refs["powerup-amount"].value);
      if (!(amount > 0)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-up"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }

      //make sure user is fine sending to this recipient
      if (badActors.includes(recipient)) {
        let confirmPopup = confirm(this.$t('confirm_bad_actor_transfer'));
        if (!confirmPopup) {
          return;
        }
      }

      if (!localStorage.getItem('std_login')) {

        //https://steemconnect.com/sign/transfer?from=mcfarhat&to=mcfarhat&amount=20.000%20STEEM&memo=test
        var link = this.$steemconnect.sign('transfer-to-vesting', {
          from: this.user.account.name,
          to: recipient,
          amount: amount + ' ' + 'HIVE',
          auto_return: true,
        }, this.signReturnUrl('power up'));
        //launch the SC window
        window.open(link);
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          window.hive_keychain.requestPowerUp(this.user.account.name, recipient, amount, (response) => {
            resolve();
            console.log(response);
            this.confirmCompletion('powerup', amount, response)
          });
        });
      } else if (this.isHiveauthLogin) {
        let opname = 'transfer_to_vesting';
        let params = {
          "from": this.user.account.name,
          "to": recipient,
          "amount": amount + ' ' + this.cur_bchain
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('powerup', amount, res)
        } else {
          this.signFailed();
        }
      } else {
        this.powerUpProcess = true;
        let chainLnk = this.setProperNode();
        //transferToVesting(wif, from, to, amount)
        let res = await chainLnk.broadcast.transferToVestingAsync(this.$refs["p-ac-key-up"].value, this.user.account.name, recipient, amount + ' ' + this.cur_bchain).then(
          res => this.confirmCompletion('powerup', amount, res)).catch(this.signFailed);
      }
    },

    async proceedDelegation(cancellation) {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (this.refuseOtherChain()) return;
      //function handles the actual processing of delegation
      let note = this.$t('confirm_delegation')
      if (cancellation == true) {
        note = this.$t('confirm_delegation_cancel')
      }
      let confirmPopup = confirm(note);

      if (!confirmPopup) {
        return;
      }
      this.error_proceeding = false;
      this.error_msg = '';
      const recipient = this.$refs["delegate-recipient"].value.trim().toLowerCase();
      //ensure we have proper values
      if (recipient == '' ||
        this.$refs["delegate-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }
      if (!isValidHiveAccountName(recipient)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('invalid_account_name');
        return;
      }
      const amount = chainAmount(this.$refs["delegate-amount"].value);
      // 0 cancels: a smaller amount than the chain knows must not become one
      if (amount === null || (amount == 0 && this.$refs["delegate-amount"].value > 0)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-delg"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }

      if (!localStorage.getItem('std_login')) {
        // no HiveSigner link for this one
        this.signFailed();
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          window.hive_keychain.requestDelegation(this.user.account.name, recipient, amount, 'HP', (response) => {
            resolve();
            console.log(response);
            this.confirmCompletion('delegate', amount, response)
          });
        });
      } else if (this.isHiveauthLogin) {
        let vestsValue = await this.steemPowerToVests(amount);
        let opname = 'delegate_vesting_shares';
        let params = {
          "delegator": this.user.account.name,
          "delegatee": recipient,
          "vesting_shares": vestsValue + ' ' + 'VESTS'
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('delegate', amount, res)
        } else {
          this.signFailed();
        }
      } else {
        this.delegateProcess = true;
        let chainLnk = this.setProperNode();
        //transferToVesting(wif, from, to, amount)
        let vestsValue = await this.steemPowerToVests(amount);
        let res = await chainLnk.broadcast.delegateVestingSharesAsync(this.$refs["p-ac-key-delg"].value, this.user.account.name, recipient, vestsValue + ' ' + 'VESTS').then(
          res => this.confirmCompletion('delegate', amount, res)).catch((err) => {
            console.log(err);
            this.error_proceeding = true;
            this.error_msg = 'Error Processing. Make sure you are using your private active key';
            this.delegateProcess = false
          });
      }
    },

    async proceedRCDelegation(cancellation) {
      //legacy HiveSigner sessions (no std_login) relied on the retired server-side /delegateRC
      if (!localStorage.getItem('std_login')) {
        this.error_proceeding = true;
        this.error_msg = this.$t('rc_delegation_login_needed');
        return;
      }
      let note = this.$t('confirm_rc_delegation')
      if (cancellation == true) {
        note = this.$t('confirm_rc_delegation_cancel')
      }
      let confirmPopup = confirm(note);
      if (!confirmPopup) {
        return;
      }
      this.error_proceeding = false;
      this.error_msg = '';
      const recipient = this.$refs["delegate-recipient"].value.trim().toLowerCase();
      //ensure we have proper values
      if (recipient == '' ||
        this.$refs["delegate-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }

      if (!isValidHiveAccountName(recipient)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('invalid_account_name');
        return;
      }
      if (!/^\d+$/.test(this.$refs["delegate-amount"].value.trim())) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }


      //Keychain, HiveAuth and typed-key sessions all sign in the browser via processTrxFunc
      //(typed key: $broadcastWithKey with the posting key) - /delegateRC (server-side signing) is gone
      const op_name = 'custom_json';
      const json_data = JSON.stringify(['delegate_rc', {
        from: this.user.account.name,
        delegatees: [recipient],
        max_rc: Number(this.$refs["delegate-amount"].value)
      }]);
      const transId = 'rc';
      const cstm_params = {
        required_auths: [],
        required_posting_auths: [this.user.account.name],
        id: transId,
        json: json_data
      }

      this.delegateProcess = true;
      let res;
      try {
        res = await this.processTrxFunc(op_name, cstm_params);
      } catch (err) {
        console.log(err);
        res = { success: false };
      }
      this.delegateProcess = false;

      console.log('trx status:' + res.success);
      if (res.success) {
        //success
        this.$notify({
          group: 'success',
          text: this.$t('rc_delegation_success'),
          position: 'top center'
        });
        //update RC delegations
        this.fetchRCDelegations(true);
      } else if (!res.cancelled) {
        //error (a cancelled key prompt already showed its own message)
        this.$notify({
          group: 'error',
          text: this.$t('error_performing_operation'),
          position: 'top center'
        })
      }
    },

    async proceedPowerDown() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (this.refuseOtherChain()) return;
      //function handles the actual processing of the power down
      if (!this.isKeychainLogin && !this.isHiveauthLogin) {
        let confirmPopup = confirm(this.$t('confirm_power_down'));
        if (!confirmPopup) {
          return;
        }
      }
      this.error_proceeding = false;
      this.error_msg = '';
      //ensure we have proper values
      if (this.$refs["powerdown-amount"].value.trim() == '') {
        this.error_proceeding = true;
        this.error_msg = this.$t('all_fields_required');
        return;
      }
      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }
      const amount = chainAmount(this.$refs["powerdown-amount"].value);
      // 0 cancels: a smaller amount than the chain knows must not become one
      if (amount === null || (amount == 0 && this.$refs["powerdown-amount"].value > 0)) {
        this.error_proceeding = true;
        this.error_msg = this.$t('amount_positive_int');
        return;
      }
      let vestsValue = await this.steemPowerToVests(amount);
      //https://steemconnect.com/sign/transfer?from=mcfarhat&to=mcfarhat&amount=20.000%20STEEM&memo=test

      if (!localStorage.getItem('std_login')) {
        var link = this.$steemconnect.sign('withdraw-vesting', {
          account: this.user.account.name,
          vesting_shares: vestsValue + ' ' + 'VESTS',
          auto_return: true,
        }, this.signReturnUrl('power down'));
        //launch the SC window
        window.open(link);
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          window.hive_keychain.requestPowerDown(this.user.account.name, amount, (response) => {
            resolve();
            console.log(response);
            this.confirmCompletion('powerdown', amount, response)
          });
        });
      } else if (this.isHiveauthLogin) {
        let opname = 'withdraw_vesting';
        let params = {
          "account": this.user.account.name,
          "vesting_shares": vestsValue + ' ' + 'VESTS'
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('powerdown', amount, res)
        } else {
          this.signFailed();
        }
      } else {
        this.powerDownProcess = true;
        let chainLnk = this.setProperNode();
        let res = await chainLnk.broadcast.withdrawVestingAsync(this.$refs["p-ac-key"].value, this.user.account.name, vestsValue + ' VESTS').then(
          res => this.confirmCompletion('powerdown', amount, res)).catch(this.signFailed);
      }
    },
    async confirmCompletion(type, amount, res, extraAFITTrx) {
      console.log(res);
      if (res && (res.ref_block_num || res.success)) {

        let note = 'Power down cancelled successfully!';
        let power_type = 'SP';
        if (this.cur_bchain == 'HIVE') {
          power_type = 'HP';
        } else if (this.cur_bchain == 'BLURT') {
          power_type = 'BP';
        }
        if (type == 'powerdown' && amount > 0) {
          note = 'Power down of ' + amount + ' ' + power_type + ' started successfully!';
        }
        if (type == 'powerup') {
          note = 'Power up of ' + amount + ' ' + power_type + ' completed successfully!';
        }
        if (type == 'claimrewards') {
          note = 'Rewards claimed successfully!';
          this.claimRewardsProcess = false;
          this.claimSP = '';
          this.claimSTEEM = '';
          this.claimVests = '';
          this.claimSBD = 0;
          //this.isClaimableDataAvailableTEMP = false;


          await this.$store.dispatch('steemconnect/refreshUser');

          // Not this.user.account: the store keeps the Hive account, and on Blurt its vests
          // would be converted at Blurt's rate (6.6M BP for 4,135).
          try {
            const res = await this.setProperNode().api.getAccountsAsync([this.user.account.name]);
            if (res && res.length) this.fixUserData(res[0]);
          } catch (e) {
            console.error('Reloading the account after the claim failed:', e);
          }

          //console.log(this.user);

          //this.fetchUserData();

          /*setTimeout(async () => {
            await this.fetchUserData();
            await this.fetchTokenBalance();
            if (this.cur_bchain == 'HIVE') {
              await this.fetchAFITHE();
            }
            this.$forceUpdate();
          }, 3000);*/
        }
        if (type == 'delegate') {
          note = 'Delegation completed successfully!';
        }
        if (type == 'transfer') {
          note = 'Transfer completed successfully!';
        }
        if (type == 'cancel-savings-withdraw') {
          note = 'Savings withdrawal cancelled.'
        }
        if (type == 'transfer-bsc') {
          //note = 'Transfer completed. Your AFIT will appear on your BSC wallet shortly.'
        } else {
          this.$notify({
            group: 'success',
            text: note,
            position: 'top center'
          })
          this.$store.dispatch('steemconnect/refreshUser');
        }
      } else {
        this.$notify({
          group: 'error',
          text: this.$t('error_performing_operation'),
          position: 'top center'
        })
      }
      if (type == 'powerup') {
        this.powerUpProcess = false;
      } else if (type == 'powerdown') {
        this.powerDownProcess = false;
      } else if (type == 'claimrewards') {
        this.claimRewardsProcess = false;
      } else if (type == 'delegate') {
        this.delegateProcess = false;
        this.fetchDelegations(true);
      } else if (type == 'transfer' || type == 'cancel-savings-withdraw') {
        this.transferProcess = false;
      } else if (type == 'transfer-bsc') {
        //res is HBD
        //extraAFITTrx is AFIT H-E


        console.log(res.ref_block_num);

        //store transfer transaction for validation


        //grab token
        let accToken = localStorage.getItem('access_token')

        let url = new URL(process.env.actiAppUrl + 'appendBridgeTransaction/?user=' + this.user.account.name + '&wallet=' +//this.$refs['bsc-wallet-address'].value
          this.bsc_wallet_address
          + '&afitTrx=' + extraAFITTrx.id + '&hbdTrx=' + res.id);

        let reqHeads = new Headers({
          'Content-Type': 'application/json',
          'x-acti-token': 'Bearer ' + accToken,
        });

        res = await fetch(url, {
          headers: reqHeads
        });
        let outcome = await res.json();
        console.log(outcome);
        if (outcome.error) {
          this.afit_se_power_error_proceeding = true;
          this.afit_se_power_err_msg = this.$t('need_set_bsc_wallet');
        } else {
          console.log('success');
          this.$notify({
            group: 'success',
            text: 'Fund Transfer completed. Your AFIT will appear on your BSC wallet shortly.',
            position: 'top center'
          })
        }



        this.movingFunds = false;

      }
      //update balances
      //setTimeout(this.fetchTokenBalance , 5);
    },
    async cancelPowerDown() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      if (this.refuseOtherChain()) return;
      //function handles cancelling the power down

      let confirmPopup = confirm(this.$t('confirm_cancel_power_down'));
      if (!confirmPopup) {
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key"].value == '') {
          this.error_proceeding = true;
          this.error_msg = this.$t('all_fields_required');
          return;
        }
      }
      if (!localStorage.getItem('std_login')) {
        var link = this.$steemconnect.sign('withdraw-vesting', {
          account: this.user.account.name,
          vesting_shares: '0.000000 VESTS',
          auto_return: true,
        }, this.signReturnUrl('cancel power down'));
        //launch the SC window
        window.open(link);
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          window.hive_keychain.requestPowerDown(this.user.account.name, '0.000', (response) => {
            resolve();
            console.log(response);
            this.confirmCompletion('powerdown', 0, response)
          });
        });
      } else if (this.isHiveauthLogin) {
        let opname = 'withdraw_vesting';
        let params = {
          "account": this.user.account.name,
          "vesting_shares": '0.000000' + ' ' + 'VESTS'
        };
        let res = await this.processTrxFunc(opname, params, true);

        if (res.success) {
          this.confirmCompletion('powerdown', 0, res)
        } else {
          this.signFailed();
        }
      } else {
        this.powerDownProcess = true;
        //steem.api.setOptions({ url: "https://api.steemit.com" });
        let chainLnk = this.setProperNode();
        let res = await chainLnk.broadcast.withdrawVestingAsync(this.$refs["p-ac-key"].value, this.user.account.name, '0.000000 VESTS').then(
          res => this.confirmCompletion('powerdown', 0, res)).catch(this.signFailed);
      }
    },
    setProperNode(selectChain) {
      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
      if (selectChain) {
        cur_bchain = selectChain;
      }
      let properNode = hive;
      if (cur_bchain == 'STEEM') {
        properNode = steem;
      } else if (cur_bchain == 'BLURT') {
        properNode = blurt;
      }
      console.log(cur_bchain);
      return properNode;
    },
    exchangeAFITforSTEEM() {
      //function handles opening/closing exchanging AFIT tokens for STEEM upvotes  section

      //set proper AFIT Activity Mode controlling the display
      //if (this.afitActivityMode == this.EXCHANGE_AFIT_STEEM ){
      //  this.afitActivityMode = 0;
      //}else{
      this.afitActivityMode = this.EXCHANGE_AFIT_STEEM;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    moveAFITXseHE() {
      //set proper AFIT Activity Mode controlling the display
      /*if (this.afitActivityMode == this.MOVE_AFITX_SE_HE ){
      this.afitActivityMode = 0;
      }else{*/
      this.afitActivityMode = this.MOVE_AFITX_SE_HE;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    moveAFITXheSE() {
      //set proper AFIT Activity Mode controlling the display
      /*if (this.afitActivityMode == this.MOVE_AFITX_HE_SE ){
      this.afitActivityMode = 0;
      }else{*/
      this.afitActivityMode = this.MOVE_AFITX_HE_SE;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    moveAFITseHE() {
      //set proper AFIT Activity Mode controlling the display
      /*if (this.afitActivityMode == this.MOVE_AFIT_SE_HE ){
      this.afitActivityMode = 0;
      }else{*/
      this.afitActivityMode = this.MOVE_AFIT_SE_HE;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    moveAFITheSE() {
      //set proper AFIT Activity Mode controlling the display
      /*if (this.afitActivityMode == this.MOVE_AFIT_HE_SE ){
      this.afitActivityMode = 0;
      }else{*/
      this.afitActivityMode = this.MOVE_AFIT_HE_SE;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    buyAFITwithSTEEM() {
      //function handles opening/closing exchanging AFIT tokens for STEEM upvotes  section

      //set proper AFIT Activity Mode controlling the display
      if (this.afitActivityMode == this.BUY_AFIT_STEEM) {
        this.afitActivityMode = 0;
      } else {
        this.afitActivityMode = this.BUY_AFIT_STEEM;
      }
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    moveAFITSEtoAFITPOWER() {
      //function handles opening/closing exchanging AFIT tokens for STEEM upvotes  section

      //set proper AFIT Activity Mode controlling the display
      /*if (this.afitActivityMode == this.MOVE_AFIT_SE ){
      this.afitActivityMode = 0;
      }else{*/
      this.afitActivityMode = this.MOVE_AFIT_SE;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    initiateAFITtoSE() {
      //function handles opening/closing moving AFIT to SE

      //set proper AFIT Activity Mode controlling the display
      /*if (this.afitActivityMode == this.INIT_AFIT_TO_SE ){
      this.afitActivityMode = 0;
      }else{*/
      this.afitActivityMode = this.INIT_AFIT_TO_SE;
      //}
      //hide lower section for STEEM actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    initiateTipUser() {
      this.afitActivityMode = this.INIT_AFIT_TIP;
      //hide lower section for other actions
      this.fundActivityMode = 0;
      this.curTokenAction = 0;
      this.scrollAfitAction();
    },
    generatePassword(multip) {
      //generate random 11 characters password
      let passString = '';
      for (let i = 0; i < multip; i++) {
        passString += Math.random().toString(36).substr(2, 13);
      }
      return passString;
    },
    //true when the API response indicates the session token was missing/expired/invalid
    isAuthFailure(outcome) {
      if (!outcome) return false;
      return outcome.success === false
        || (typeof outcome.message === 'string' && /token|auth/i.test(outcome.message))
        || (typeof outcome.error === 'string' && /authentication|token/i.test(outcome.error));
    },
    //silently re-mint a server session token via the keychain challenge-response.
    //used to transparently refresh an expired/invalid token for checkHdrs actions,
    //so keychain users are never bounced to a re-login for these actions.
    async ensureKeychainToken() {
      if (!(localStorage.getItem('acti_login_method') === 'keychain' && window.hive_keychain)) {
        return null;
      }
      const username = this.user.account.name;
      const bchain = this.cur_bchain || 'HIVE';
      try {
        let chRes = await fetch('/api/proxy/loginKeychain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username, bchain: bchain })
        });
        let chJson = await chRes.json();
        if (!chJson || !chJson.message) return null;
        //ask keychain to decrypt the challenge (proves the user holds the posting key)
        const decrypted = await new Promise((resolve) => {
          window.hive_keychain.requestVerifyKey(username, chJson.message, 'Posting', (response) => {
            resolve(response && response.success ? response.result : null);
          });
        });
        if (!decrypted) return null;
        let vRes = await fetch('/api/proxy/loginKeychainVerify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username, decrypted: decrypted, bchain: bchain })
        });
        let vJson = await vRes.json();
        if (vJson && vJson.success && vJson.token) {
          localStorage.setItem('access_token', vJson.token);
          return vJson.token;
        }
        return null;
      } catch (e) {
        console.error('keychain token refresh failed:', e);
        return null;
      }
    },
    async processTrxFunc(op_name, cstm_params, active, op2, params2) {
      if (!localStorage.getItem('std_login')) {
        //if (!this.stdLogin){
        let res = await this.$steemconnect.broadcast([[op_name, cstm_params]]);
        //console.log(res);
        if (res && res.result && res.result.ref_block_num) {
          console.log('success');
          return { success: true, trx: res.result };
        } else {
          //console.log(err);
          return { success: false, trx: null };
        }
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let operation = [[op_name, cstm_params]];
          if (op2 && params2) {
            operation.push([op2, params2]);
          }
          window.hive_keychain.requestBroadcast(
            this.user.account.name,
            operation,
            active ? 'Active' : 'Posting', (response) => {
              console.log(response);
              //a cancelled / failed request comes back as success:false with no result:
              //still settle, or the caller's spinner and disabled buttons never reset
              resolve({
                success: !!(response && response.success),
                txID: response && response.result ? response.result.id : null
              })
            });
        });
      } else if (localStorage.getItem('acti_login_method') == 'hiveauth') {
        const auth = {
          username: this.user.account.name,
          token: localStorage.getItem('hiveauth_has_token'),//should be changed in V1 (current V0.8)
          expire: localStorage.getItem('expires'),
          key: localStorage.getItem('key')
        }
        // without these the library's broadcast never answers
        if (!auth.token || !auth.key || !(await this.$HAS.connect())) return { success: false };
        return new Promise((resolve) => {
          let operation = [
            [op_name, cstm_params]
          ];
          if (op2 && params2) {
            operation.push([op2, params2]);
          }
          this.$HAS.broadcast(auth, active ? 'active' : 'posting', operation, (evt) => {
            console.log(evt)    // process sign_wait message
            let msg = this.$t('verify_hiveauth_app');
            this.$notify({
              group: 'warn',
              text: msg,
              duration: -1, //keep alive till clicked
              position: 'top center'
            })
          })
            .then(response => {
              console.log(response);
              this.$notify({
                group: 'warn',
                clean: true
              })
              if (response && response.cmd === 'sign_ack') {
                resolve({ success: true, txID: response.data })
              } else {
                //sign_nack, sign_err, expired...: always settle
                resolve({ success: false })
              }
            }) // transaction approved and successfully broadcasted
            .catch(err => {
              this.$notify({
                group: 'warn',
                clean: true
              })
              console.log(err);
              resolve({ success: false })
            })
        });
      } else {
        let operation = [
          [op_name, cstm_params]
        ];
        if (op2 && params2) {
          operation.push([op2, params2]);
        }
        console.log('broadcasting');
        console.log(operation);

        //console.log(this.$steemconnect.accessToken);
        //console.log(this.$store.state.accessToken);
        //grab token
        let accToken = localStorage.getItem('access_token')

        let op_json = JSON.stringify(operation)

        let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : '');

        // Signed IN THE BROWSER with the user's own key - /performTrx is gone.
        // Same response shape as before, so the handling below is unchanged.
        let outcome = await this.$broadcastWithKey(operation, { active: !!active, bchain: cur_bchain });
        console.log(outcome);
        if (outcome.error) {
          console.log(outcome.error);

          //if this is authority error, means needs to be logged out
          //example "missing required posting authority:Missing Posting Authority"
          let err_msg = outcome.trx.tx.error;
          if (err_msg.includes('missing') && err_msg.includes('authority')) {
            //clear entry
            localStorage.removeItem('access_token');
            //this.$store.commit('setStdLoginUser', false);
            this.error_msg = this.$t('session_expired_login_again');
            this.$store.dispatch('steemconnect/logout');
          }

          this.$notify({
            group: 'error',
            text: err_msg,
            position: 'top center'
          })
          return { success: false, trx: null, cancelled: !!outcome.cancelled };
          //this.$router.push('/login');
        } else {
          return { success: true, trx: outcome.trx };
        }
      }
    },
    async cancelMoveToSE() {
      //one request at a time: don't even ask while another one runs
      if (this.initiateInProgress) return;
      this.afit_se_move_err_msg = '';
      let userConf = confirm(this.$t('Cancel_Transfer_Confirm'));
      if (!userConf) {
        return;
      }


      this.initiateInProgress = true;

      //authorised by the login session (the server cancels for the session user), no
      //funds password; silently refresh + retry once if the keychain token expired.
      //Keeps the HTTP status so a plain-text 429 reads as "too many attempts".
      const sendCancel = () => requestCancelAfitMove({
        apiUrl: process.env.actiAppUrl,
        user: this.user.account.name,
        sessionToken: localStorage.getItem('access_token')
      });
      let status = 0;
      let outcome = {};
      try {
        ({ status, outcome } = await sendCancel());
        if (this.isAuthFailure(outcome) && await this.ensureKeychainToken()) {
          ({ status, outcome } = await sendCancel());
        }
      } catch (err) {
        console.error('cancelAFITMoveSE failed:', err);
      }
      this.initiateInProgress = false;
      if (outcome.status != 'Success') {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = exchangeErrorText(status, outcome, (k) => this.$t(k), (o) => this.$gateMessage(o));
        return;
      }
      //cancelled server side: show it now, even if recording the custom_json below fails
      //or the user dismisses the signing prompt
      this.$notify({
        group: 'success',
        text: this.$t('afit_power_down_canceled'),
        position: 'top center'
      })
      this.userPDAfit = false

      let afitCancPDTransaction = { action: 'Cancel AFIT To S-E Power Down' };
      //record the transaction on chain
      let cstm_params = {
        required_auths: [],
        required_posting_auths: [this.user.account.name],
        id: 'actifit',
        json: JSON.stringify(afitCancPDTransaction)
      };
      try {
        await this.processTrxFunc('custom_json', cstm_params);
      } catch (err) {
        console.error('recording the AFIT move cancel custom_json failed:', err);
      }
    },
    async proceedTipActivity() {
      //one send at a time: a double click must not send the AFIT twice
      if (this.tipInProgress) return;
      this.tipError = '';
      const checked = validateAfitTip({
        sender: this.user && this.user.account.name,
        recipient: this.$refs['tip-recipient'].value,
        amount: this.$refs['tip-amount'].value,
        balance: this.userTokensWallet
      });
      if (checked.error) {
        this.tipError = this.$t(checked.error);
        return;
      }
      this.tipInProgress = true;
      try {
        //authorised by the login session, no funds password; silently refresh + retry once
        //if the keychain token expired. Keeps the HTTP status so a 503 (switched off for
        //security maintenance) or a plain-text 429 reads as such.
        const sendTip = () => requestAfitTip({
          apiUrl: process.env.actiAppUrl,
          targetUser: checked.recipient,
          amount: checked.amount,
          sessionToken: localStorage.getItem('access_token')
        });
        let { status, outcome } = await sendTip();
        if (this.isAuthFailure(outcome) && await this.ensureKeychainToken()) {
          ({ status, outcome } = await sendTip());
        }
        if (outcome.status != 'Success') {
          this.tipError = sessionActionErrorText(status, outcome, (k) => this.$t(k), (o) => this.$gateMessage(o), 'afit_tips_unavailable');
          return;
        }
        //the AFIT has moved server side: confirm it and clear the form, so the user does not
        //send again if recording the custom_json below fails
        this.$refs['tip-amount'].value = '';
        this.$refs['tip-recipient'].value = '';
        this.tipInProgress = false;
        this.$notify({
          group: 'success',
          text: this.$t('tip_successfully_sent'),
          position: 'top center'
        });
        //refresh the sender's balance and transactions now: the record below may never settle
        this.refreshBalance();
        this.$store.dispatch('fetchUserTokens');
        this.$store.dispatch('fetchTransactions');
        //record the tip on chain; the tip itself is done, so a failure here is only logged
        const tipTransaction = { action: 'Tip', amount: outcome.tipAmount, recipient: checked.recipient };
        const cstm_params = {
          required_auths: [],
          required_posting_auths: [this.user.account.name],
          id: 'actifit',
          json: JSON.stringify(tipTransaction)
        };
        try {
          await this.$processTrxFunc('custom_json', cstm_params);
        } catch (err) {
          console.error('recording the tip custom_json failed:', err);
        }
      } catch (err) {
        console.error('tipAccount failed:', err);
        this.tipError = this.$t('error_performing_operation');
      } finally {
        this.tipInProgress = false;
      }
    },
    async proceedMoveToSE() {
      //one request at a time (double click, or Adjust while a cancel is running)
      if (this.initiateInProgress) return;

      this.afit_se_move_error_proceeding = false;
      this.afit_se_move_err_msg = '';

      //a plain number with at most 3 decimals, at least 0.1, within the AFIT balance
      const amountRaw = this.$refs["afit-move-to-se"].value;
      const amountErr = afitAmountError(amountRaw, this.userTokensWallet);
      if (amountErr || parseFloat(amountRaw) < 0.1) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t(
          amountErr === 'amount_above_balance' ? 'max_amount_AFIT_power_SE'
            : amountErr === 'amount_max_3_decimals' ? amountErr
              : 'min_amount_AFIT_move_he');
        return;
      }
      let amount_to_powerdown = parseFloat(amountRaw);
      this.initiateInProgress = true;

      try {
        //check if the user has enough AFITX S-E amount allowing him the transfers daily
        let bal_he = await hsc.findOne('tokens', 'balances', { account: this.user.account.name, symbol: 'AFITX' });

        this.afitx_se_balance = 0;
        this.afitx_he_balance = 0;
        if (bal_he) {
          this.afitx_he_balance = parseFloat(bal_he.balance);
        }
        let free_movable_afit_day = 500;
        let afitx_afit_move_ratio = 100;
        if (amount_to_powerdown > free_movable_afit_day) {
          if (bal_he) {

            let tot_afitx_bal = this.afitx_se_balance + this.afitx_he_balance;
            //console.log('AFITX balance: '+this.afitx_se_balance);

            //make sure user has at least 0.1 AFITX to move tokens
            /*if (tot_afitx_bal < 0.1){
              this.afit_se_move_error_proceeding = true;
              this.afit_se_move_err_msg = this.$t('no_proper_afitx_funds');
              this.initiateInProgress = false;
              return;
            }*/
            //console.log(amount_to_powerdown);
            //console.log(this.afitx_se_balance);
            //calculate amount that can be transferred daily
            if ((amount_to_powerdown - free_movable_afit_day) / afitx_afit_move_ratio > tot_afitx_bal) {
              this.afit_se_move_error_proceeding = true;
              this.afit_se_move_err_msg = this.$t('cannot_move_amount_afitx_needed').replace('AFIT_AMNT', amount_to_powerdown);
              this.initiateInProgress = false;
              return;
            }
          } else {
            this.afit_se_move_error_proceeding = true;
            this.afit_se_move_err_msg = this.$t('no_proper_afitx_funds');
            this.initiateInProgress = false;
            return;
          }
        }
      } catch (err) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('unable_fetch_bal_try_again');
        this.initiateInProgress = false;
        return;
      }
      //otherwise we're good, let's register the move


      //register the move, authorised by the login session (silently refresh + retry once if
      //the keychain token expired). Keeps the HTTP status so a 503 (switched off for security
      //maintenance) or a plain-text 429 reads as such.
      const sendMove = () => requestAfitMoveToHe({
        apiUrl: process.env.actiAppUrl,
        amount: amount_to_powerdown,
        sessionToken: localStorage.getItem('access_token')
      });
      let status = 0;
      let outcome = {};
      try {
        ({ status, outcome } = await sendMove());
        if (this.isAuthFailure(outcome) && await this.ensureKeychainToken()) {
          ({ status, outcome } = await sendMove());
        }
      } catch (err) {
        console.error('initiateAFITMoveSE failed:', err);
      }
      this.initiateInProgress = false;
      if (outcome.status == 'Success') {
        //the move is registered server side: show it now (Adjust / Cancel), even if
        //recording the custom_json below fails, so the user does not register it twice
        this.$notify({
          group: 'success',
          text: this.$t('power_down_successfully_initiated'),
          position: 'top center'
        })
        this.setUserPDAfitStatus(outcome.trx);

        let afitPDTransaction = { action: 'AFIT To S-E Power Down', amount: amount_to_powerdown };
        //record the transaction on chain
        let cstm_params = {
          required_auths: [],
          required_posting_auths: [this.user.account.name],
          id: 'actifit',
          json: JSON.stringify(afitPDTransaction)
        };
        try {
          await this.processTrxFunc('custom_json', cstm_params);
        } catch (err) {
          console.error('recording the AFIT move custom_json failed:', err);
        }
        //check if user is powering down AFIT to SE
        /*fetch(process.env.actiAppUrl+'isPoweringDown/'+this.user.account.name).then(
          res => {res.json().then(json => this.setUserPDAfitStatus (json) ).catch(e => console.log(e))
        }).catch(e => console.log(e))*/

      } else {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = sessionActionErrorText(status, outcome, (k) => this.$t(k), (o) => this.$gateMessage(o), 'afit_move_he_unavailable');
      }
    },
    async proceedMoveSEPower() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //handles checking for proper confirmation of account via STEEM transfer
      //this.movingFunds = true
      //function handles the actual processing of the transfer
      this.afit_se_move_error_proceeding = false;
      this.afit_se_move_err_msg = '';

      let amount_to_power = this.typedTokenAmount('afit-se-move-power', 'AFIT');
      //ensure we have proper values
      if (!(parseFloat(amount_to_power) >= 0.01)) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('min_amount_AFIT_power');
        //this.movingFunds = false;
        return;
      }
      //ensure user is powering up value he has
      if (parseFloat(amount_to_power) > parseFloat(this.afit_he_balance)) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('max_amount_AFIT_power');
        //this.movingFunds = false;
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-power"].value == '') {
          this.afit_se_move_error_proceeding = true;
          this.afit_se_move_err_msg = this.$t('all_fields_required');
          return;
        }
      }

      //store the transaction to Steem BC according to S-E protocol for transfer

      if (!localStorage.getItem('std_login')) {
        let link = this.engineSignLink('tokens', 'transfer', { symbol: 'AFIT', to: 'actifit.h-e', quantity: amount_to_power, memo: '' }, 'Move_AFIT_to_Wallet');

        //redirect to proper action
        window.location = link;

      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
          }

          let json_data = {
            contractName: 'tokens',
            contractAction: 'transfer',
            contractPayload: {
              symbol: 'AFIT',
              to: targetAcct,
              quantity: '' + amount_to_power,//needs to be string
              memo: ''
            }
          }


          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('MOVE_AFIT_HE_AFIT_POWER'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {

              this.$notify({
                group: 'success',
                text: this.$t('Move_AFIT_to_Wallet') + ' ' + this.$t('Scheduled_successfully'),
                position: 'top center'
              })

              //initiate call to adjust AFIT token count

              let url = new URL(process.env.actiAppUrl + 'confirmAFITSEReceipt/?user=' + this.user.account.name + '&bchain=' + this.cur_bchain);
              //connect with our service to confirm AFIT received to proper wallet
              try {
                fetch(url, { headers: { 'x-acti-token': 'Bearer ' + localStorage.getItem('access_token') } }).then(
                  res => {
                    res.json().then(json => { this.setUserAddedTokens(json); this.movingFunds = false; }).catch(e => { console.log(e); this.movingFunds = false; })
                  }).catch(e => console.log(e))

              } catch (err) {
                console.error(err);
                //this.checkingFunds = false;
              }
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });
      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'transfer',
          contractPayload: {
            symbol: 'AFIT',
            to: targetAcct,
            quantity: '' + amount_to_power,//needs to be string
            memo: ''
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        if (response.success) {

          this.$notify({
            group: 'success',
            text: this.$t('Move_AFIT_to_Wallet') + ' ' + this.$t('Scheduled_successfully'),
            position: 'top center'
          })

          //initiate call to adjust AFIT token count

          let url = new URL(process.env.actiAppUrl + 'confirmAFITSEReceipt/?user=' + this.user.account.name + '&bchain=' + this.cur_bchain);
          //connect with our service to confirm AFIT received to proper wallet
          try {
            fetch(url, { headers: { 'x-acti-token': 'Bearer ' + localStorage.getItem('access_token') } }).then(
              res => {
                res.json().then(json => { this.setUserAddedTokens(json); this.movingFunds = false; }).catch(e => { console.log(e); this.movingFunds = false; })
              }).catch(e => console.log(e))

          } catch (err) {
            console.error(err);
            //this.checkingFunds = false;
          }
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }


      } else {

        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'transfer',
          contractPayload: {
            symbol: 'AFIT',
            to: targetAcct,
            quantity: '' + amount_to_power,//needs to be string
            memo: ''
          }
        }

        let userKey = this.$refs["p-ac-key-power"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('Move_AFIT_to_Wallet') + ' ' + this.$t('Scheduled_successfully'),
            position: 'top center'
          })

          //initiate call to adjust AFIT token count

          let url = new URL(process.env.actiAppUrl + 'confirmAFITSEReceipt/?user=' + this.user.account.name + '&bchain=' + this.cur_bchain);
          //connect with our service to confirm AFIT received to proper wallet
          try {

            fetch(url, { headers: { 'x-acti-token': 'Bearer ' + localStorage.getItem('access_token') } }).then(
              res => {
                res.json().then(json => { this.setUserAddedTokens(json); this.movingFunds = false; }).catch(e => { console.log(e); this.movingFunds = false; })
              }).catch(e => console.log(e))


          } catch (err) {
            console.error(err);
            //this.checkingFunds = false;
          }
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
          this.movingFunds = false;
        }
      }

    },
    async refreshBalance() {
      this.refreshinBal = true;
      let pntr = this;
      const accToken = localStorage.getItem('access_token');
      fetch(process.env.actiAppUrl + 'recalculateUserTokens?user=' + this.user.account.name, {
        headers: { 'x-acti-token': 'Bearer ' + accToken },
      }).then(
        res => {
          res.json().then(json => { this.fetchUserData(); }).catch(e => console.log(e))
        }).catch(e => console.log(e))
      //after 10 seconds of waiting, cancel spinner
      setTimeout(function () { pntr.refreshinBal = false; }, 10000);
    },
    async proceedMoveAFIT(direction) {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //TODO: if we are to reinstate this functionality after SE goes back online, we need to setup code for keychain support

      //direction = 1: SE to HE
      //direction = 2: HE to SE

      //handles checking for proper confirmation of account via STEEM transfer
      //this.movingFunds = true
      //function handles the actual processing of the transfer
      this.afit_se_move_error_proceeding = false;
      this.afit_se_move_err_msg = '';


      let amount_to_move = this.typedTokenAmount('afit-se-he', 'AFIT');


      let confirmPopup = confirm(this.$t('confirm_transfer_afit_exchange').replace('_CUR_', amount_to_move + ' AFIT').replace('_EXCH1_', (direction == 1 ? 'SE' : 'HE')).replace('_EXCH2_', (direction == 1 ? 'HE' : 'SE')));
      if (!confirmPopup) {
        return;
      }


      //ensure we have proper values
      if (!(parseFloat(amount_to_move) >= 0.01)) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('min_amount_AFIT');
        //this.movingFunds = false;
        return;
      }
      //ensure user is moving value he has
      let afit_bal = this.afit_he_balance;
      if (direction == 1) {
        //if (this.cur_bchain == 'STEEM'){
        afit_bal = this.afit_se_balance;
      }
      if (parseFloat(amount_to_move) > parseFloat(afit_bal)) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('max_amount_AFIT');
        //this.movingFunds = false;
        return;
      }

      //if (!this.isKeychainLogin){
      if (this.$refs["p-ac-key-afit"].value == '') {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('all_fields_required');
        return;
      }
      //}

      this.movingAFIT = true;
      //standard is moving tokens from S-E to H-E, which requires sending bcast to Steem.

      let targetAcct = 'afit.h-e';
      let transId = process.env.hiveEngineChainId;
      //let targetBchain = 'STEEM';
      //other option is moving tokens from H-E to S-E
      if (direction == 1) {
        //if (this.cur_bchain == 'STEEM'){
        targetAcct = 'afit.s-e';
        transId = 'ssc-mainnet1';
        //targetBchain = 'HIVE';
      }

      let json_data = {
        contractName: 'tokens',
        contractAction: 'transfer',
        contractPayload: {
          symbol: 'AFIT',
          to: targetAcct,
          quantity: '' + amount_to_move,//needs to be string
          memo: ''
        }
      }

      /*if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain){
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;

          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('MOVE_AFIT_SE_HE'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success && response.result.id){
              //register the AFIT transition for this transfer
            fetch(process.env.actiAppUrl+'proceedAfitTransition/?user='+this.user.account.name+'&txid='+response.result.id+'&amount='+amount_to_move+'&bchain='+(direction==1?'STEEM':'HIVE')).then(
              res => {res.json().then(json =>
                {

                  if (parseFloat(json.afit_amount) > 0){
                    //notify of success
                    this.$notify({
                    group: 'success',
                    text: this.$t('afit_transfer_complete'),
                    position: 'top center'
                    });

                    //update balances
                    setTimeout(this.fetchAFITSE, 3000);
                    setTimeout(this.fetchAFITHE, 3000);
                  }else{
                    this.$notify({
                    group: 'error',
                    text: this.$t('afit_transfer_error'),
                    position: 'top center'
                    });
                  }
                  this.movingAFIT = false;

                }).catch(e => {console.log(e);
                  this.$notify({
                  group: 'error',
                  text: this.$t('afit_transfer_error'),
                  position: 'top center'
                  });
                  this.movingAFIT = false;
                  })
                }).catch(e => {console.log(e);
                    this.$notify({
                    group: 'error',
                    text: this.$t('afit_transfer_error'),
                    position: 'top center'
                    });
                    this.movingAFIT = false;})

            }else{
              //notify of success
              this.$notify({
              group: 'error',
              text: this.$t('error_performing_operation'),
              position: 'top center'
              })
            }
          });
        });

      }else{*/

      let userKey = this.$refs["p-ac-key-afit"].value;

      //send out transaction to blockchain
      let chainLnk = this.setProperNode((direction == 1 ? 'STEEM' : 'HIVE'));
      let tx = await chainLnk.broadcast.customJsonAsync(
        userKey,
        [this.user.account.name],
        [],
        transId,
        JSON.stringify(json_data)
      ).catch(err => {
        console.log(err.message);
      });

      //console.log(tx.block_num);
      console.log(tx);

      if (tx && tx.ref_block_num) {

        //proceed with moving tokens over to recipient

        //register the AFIT transition for this transfer
        fetch(process.env.actiAppUrl + 'proceedAfitTransition/?user=' + this.user.account.name + '&txid=' + tx.id + '&amount=' + amount_to_move + '&bchain=' + (direction == 1 ? 'STEEM' : 'HIVE')).then(
          res => {
            res.json().then(json => {

              if (parseFloat(json.afit_amount) > 0) {
                //notify of success
                this.$notify({
                  group: 'success',
                  text: this.$t('afit_transfer_complete'),
                  position: 'top center'
                });

                //update balances
                //disable: EOL for S-E
                //setTimeout(this.fetchAFITSE, 3000);
                setTimeout(this.fetchAFITHE, 3000);
              } else {
                this.$notify({
                  group: 'error',
                  text: this.$t('afit_transfer_error'),
                  position: 'top center'
                });
              }
              this.movingAFIT = false;

            }).catch(e => {
              console.log(e);
              this.$notify({
                group: 'error',
                text: this.$t('afit_transfer_error'),
                position: 'top center'
              });
              this.movingAFIT = false;
            })
          }).catch(e => {
            console.log(e);
            this.$notify({
              group: 'error',
              text: this.$t('afit_transfer_error'),
              position: 'top center'
            });
            this.movingAFIT = false;
          })


      } else {
        this.$notify({
          group: 'error',
          text: this.$t('afit_transfer_error'),
          position: 'top center'
        })
        this.movingAFIT = false;
      }
      //}
    },
    async proceedMoveAFITX(direction) {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //TODO: if we are to reinstate this functionality after SE goes back online, we need to setup code for keychain support
      //direction = 1: SE to HE
      //direction = 2: HE to SE

      //handles checking for proper confirmation of account via STEEM transfer
      //this.movingFunds = true
      //function handles the actual processing of the transfer
      this.afit_se_move_error_proceeding = false;
      this.afit_se_move_err_msg = '';

      let amount_to_move = this.typedTokenAmount('afitx-se-he', 'AFITX');

      let confirmPopup = confirm(this.$t('confirm_transfer_afit_exchange').replace('_CUR_', amount_to_move + ' AFITX').replace('_EXCH1_', (direction == 1 ? 'SE' : 'HE')).replace('_EXCH2_', (direction == 1 ? 'HE' : 'SE')));
      if (!confirmPopup) {
        return;
      }

      //ensure we have proper values
      if (!(parseFloat(amount_to_move) >= 0.01)) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('min_amount_AFITX');
        //this.movingFunds = false;
        return;
      }
      //ensure user is moving value he has
      let afitx_bal = this.afitx_he_balance;
      if (direction == 1) {
        //if (this.cur_bchain == 'STEEM'){
        afitx_bal = this.afitx_se_balance;
      }
      if (parseFloat(amount_to_move) > parseFloat(afitx_bal)) {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('max_amount_AFITX');
        //this.movingFunds = false;
        return;
      }

      if (this.$refs["p-ac-key-afitx"].value == '') {
        this.afit_se_move_error_proceeding = true;
        this.afit_se_move_err_msg = this.$t('all_fields_required');
        return;
      }

      this.movingAFITX = true;
      //standard is moving tokens from S-E to H-E, which requires sending bcast to Steem.

      let targetAcct = 'afitx.h-e';
      let transId = process.env.hiveEngineChainId;
      //let targetBchain = 'STEEM';
      //other option is moving tokens from H-E to S-E
      if (direction == 1) {
        //if (this.cur_bchain == 'STEEM'){
        targetAcct = 'afitx.s-e';
        transId = 'ssc-mainnet1';
        //targetBchain = 'HIVE';
      }

      let json_data = {
        contractName: 'tokens',
        contractAction: 'transfer',
        contractPayload: {
          symbol: 'AFITX',
          to: targetAcct,
          quantity: '' + amount_to_move,//needs to be string
          memo: ''
        }
      }

      let userKey = this.$refs["p-ac-key-afitx"].value;

      //send out transaction to blockchain
      let chainLnk = this.setProperNode((direction == 1 ? 'STEEM' : 'HIVE'));
      let tx = await chainLnk.broadcast.customJsonAsync(
        userKey,
        [this.user.account.name],
        [],
        transId,
        JSON.stringify(json_data)
      ).catch(err => {
        console.log(err.message);
      });

      //console.log(tx.block_num);
      console.log(tx);

      if (tx && tx.ref_block_num) {

        //proceed with moving tokens over to recipient

        //register the AFITX transition for this transfer
        fetch(process.env.actiAppUrl + 'proceedAfitxTransition/?user=' + this.user.account.name + '&txid=' + tx.id + '&amount=' + amount_to_move + '&bchain=' + (direction == 1 ? 'STEEM' : 'HIVE')).then(
          res => {
            res.json().then(json => {
              if (parseFloat(json.afitx_amount) > 0) {
                //notify of success
                this.$notify({
                  group: 'success',
                  text: this.$t('afitx_transfer_complete'),
                  position: 'top center'
                });
                //update balances
                //Disable: EOL for S-E
                //setTimeout(this.fetchAFITXSE, 3000);
                setTimeout(this.fetchAFITXHE, 3000);
              } else {
                this.$notify({
                  group: 'error',
                  text: this.$t('afitx_transfer_error'),
                  position: 'top center'
                });
              }
              this.movingAFITX = false;

            }).catch(e => {
              console.log(e);
              this.$notify({
                group: 'error',
                text: this.$t('afitx_transfer_error'),
                position: 'top center'
              });
              this.movingAFITX = false;
            })
          }).catch(e => {
            console.log(e);
            this.$notify({
              group: 'error',
              text: this.$t('afitx_transfer_error'),
              position: 'top center'
            });
            this.movingAFITX = false;
          })


      } else {
        this.$notify({
          group: 'error',
          text: this.$t('afitx_transfer_error'),
          position: 'top center'
        })
        this.movingAFITX = false;
      }
    },
    async proceedPowerUpToken() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //handles performing a token power up/staking
      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';

      let tokenMaxVal = this.selTokenUp.balance;

      let amount_to_power = this.typedTokenAmount('token-powerup-amount', this.selTokenUp.symbol);
      //ensure we have proper values
      if (!(parseFloat(amount_to_power) >= 0.01)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_token_power');
        //this.movingFunds = false;
        return;
      }
      //ensure user is powering up value he has
      if (parseFloat(amount_to_power) > parseFloat(tokenMaxVal)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_token_power');
        //this.movingFunds = false;
        return;
      }

      if (!localStorage.getItem('std_login')) {
        //store the transaction to Steem BC according to S-E protocol for power up
        let link = this.engineSignLink('tokens', 'stake', { symbol: this.selTokenUp.symbol, to: this.user.account.name, quantity: amount_to_power, memo: '' }, 'Power_up_token');

        //redirect to proper action
        window.location = link;

      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
          }

          let json_data = {
            contractName: 'tokens',
            contractAction: 'stake',
            contractPayload: {
              symbol: this.selTokenUp.symbol,
              to: this.user.account.name,
              quantity: '' + amount_to_power,//needs to be string
              memo: ''
            }
          }

          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('Power_Up'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {
              this.$notify({
                group: 'success',
                text: this.$t('Power_up_token') + ' ' + this.$t('completed_success'),
                position: 'top center'
              })
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });

      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'stake',
          contractPayload: {
            symbol: this.selTokenUp.symbol,
            to: this.user.account.name,
            quantity: '' + amount_to_power,//needs to be string
            memo: ''
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        //notify of success
        if (response.success) {
          this.$notify({
            group: 'success',
            text: this.$t('Power_up_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }

      } else {
        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'stake',
          contractPayload: {
            symbol: this.selTokenUp.symbol,
            to: this.user.account.name,
            quantity: '' + amount_to_power,//needs to be string
            memo: ''
          }
        }

        let userKey = this.$refs["p-ac-key-trans-token"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('Power_up_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })

        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })

        }

        this.movingFunds = false;
      }

    },

    async proceedDelegateToken() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;

      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';



      let tokenMaxVal = this.selTokenUp.stake;
      let recipient = this.$refs["token-delegate-recipient"].value.trim().toLowerCase();
      let amount_to_powerdown = this.typedTokenAmount('token-powerup-amount', this.selTokenUp.symbol);
      //ensure we have proper values
      if (!(parseFloat(amount_to_powerdown) >= 0.01)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_token_power');
        return;
      }
      if (recipient == '') {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('all_fields_required');
        return;
      }
      if (!isValidHiveAccountName(recipient)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('invalid_account_name');
        return;
      }
      //ensure user is delegating amount he has staked
      if (parseFloat(amount_to_powerdown) > parseFloat(tokenMaxVal)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_token_powerdown');
        return;
      }


      if (!localStorage.getItem('std_login')) {
        //store the transaction to Steem BC according to S-E protocol for power down
        let link = this.engineSignLink('tokens', 'delegate', { to: recipient, symbol: this.selTokenUp.symbol, quantity: amount_to_powerdown, memo: '' }, 'delegate_token');

        //redirect to proper action
        window.location = link;

      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
          }

          let json_data = {
            contractName: 'tokens',
            contractAction: 'delegate',
            contractPayload: {
              to: recipient,
              symbol: this.selTokenUp.symbol,
              quantity: '' + amount_to_powerdown,//needs to be string
              memo: ''
            }
          }

          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('Power_Down'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {
              this.$notify({
                group: 'success',
                text: this.$t('delegate_token') + ' ' + this.$t('completed_success'),
                position: 'top center'
              })
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });


      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'delegate',
          contractPayload: {
            to: recipient,
            symbol: this.selTokenUp.symbol,
            quantity: '' + amount_to_powerdown,//needs to be string
            memo: ''
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        //notify of success
        if (response.success) {
          this.$notify({
            group: 'success',
            text: this.$t('delegate_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }

      } else {
        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'delegate',
          contractPayload: {
            to: recipient,
            symbol: this.selTokenUp.symbol,
            quantity: '' + amount_to_powerdown,//needs to be string
            memo: ''
          }
        }

        let userKey = this.$refs["p-ac-key-trans-token"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('delegate_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })

        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })

        }

        this.movingFunds = false;
      }
    },

    async proceedUnDelegateToken(delegation) {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;

      if (!confirm(this.$t('confirm_delegation_cancel'))) return;
      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';



      //let tokenMaxVal = this.selTokenUp.stake;
      let recipient = delegation.to;
      let amount_to_powerdown = '' + delegation.quantity;
      let tokenSymbol = delegation.symbol;
      //ensure we have proper values
      if (!(parseFloat(amount_to_powerdown) >= 0.01)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_token_power');
        return;
      }
      if (recipient == '') {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('all_fields_required');
        return;
      }
      //ensure user is delegating amount he has staked
      /*if (parseFloat(amount_to_powerdown) > parseFloat(tokenMaxVal)){
      this.afit_se_power_error_proceeding = true;
      this.afit_se_power_err_msg = this.$t('max_amount_token_powerdown');
      return;
      }*/


      if (!localStorage.getItem('std_login')) {
        //store the transaction to Steem BC according to S-E protocol for power down
        let link = this.engineSignLink('tokens', 'undelegate', { from: recipient, symbol: tokenSymbol, quantity: amount_to_powerdown, memo: '' }, 'undelegate_token');

        //redirect to proper action
        window.location = link;

      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
          }

          let json_data = {
            contractName: 'tokens',
            contractAction: 'undelegate',
            contractPayload: {
              from: recipient,
              symbol: tokenSymbol,
              quantity: '' + amount_to_powerdown,//needs to be string
              memo: ''
            }
          }

          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('Power_Down'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {
              this.$notify({
                group: 'success',
                text: this.$t('undelegate_token') + ' ' + this.$t('completed_success'),
                position: 'top center'
              })
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });


      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'undelegate',
          contractPayload: {
            from: recipient,
            symbol: tokenSymbol,
            quantity: '' + amount_to_powerdown,//needs to be string
            memo: ''
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        //notify of success
        if (response.success) {
          this.$notify({
            group: 'success',
            text: this.$t('undelegate_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }

      } else {
        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'undelegate',
          contractPayload: {
            from: recipient,
            symbol: tokenSymbol,
            quantity: '' + amount_to_powerdown,//needs to be string
            memo: ''
          }
        }

        let userKey = this.$refs["p-ac-key-trans-token"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('undelegate_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })

        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })

        }

        this.movingFunds = false;
      }
    },



    async proceedPowerDownToken() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //handles performing a token power down/unstaking
      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';



      let tokenMaxVal = this.selTokenUp.stake;
      let amount_to_powerdown = this.typedTokenAmount('token-powerup-amount', this.selTokenUp.symbol);
      //ensure we have proper values
      if (!(parseFloat(amount_to_powerdown) >= 0.01)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_token_power');
        return;
      }
      //ensure user is powering down amount he has staked
      if (parseFloat(amount_to_powerdown) > parseFloat(tokenMaxVal)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_token_powerdown');
        return;
      }


      if (!localStorage.getItem('std_login')) {
        //store the transaction to Steem BC according to S-E protocol for power down
        let link = this.engineSignLink('tokens', 'unstake', { symbol: this.selTokenUp.symbol, quantity: amount_to_powerdown, memo: '' }, 'Power_down_token');

        //redirect to proper action
        window.location = link;

      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
          }

          let json_data = {
            contractName: 'tokens',
            contractAction: 'unstake',
            contractPayload: {
              symbol: this.selTokenUp.symbol,
              quantity: '' + amount_to_powerdown,//needs to be string
              memo: ''
            }
          }

          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('Power_Down'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {
              this.$notify({
                group: 'success',
                text: this.$t('Power_down_token') + ' ' + this.$t('completed_success'),
                position: 'top center'
              })
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });


      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'unstake',
          contractPayload: {
            symbol: this.selTokenUp.symbol,
            quantity: '' + amount_to_powerdown,//needs to be string
            memo: ''
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        //notify of success
        if (response.success) {
          this.$notify({
            group: 'success',
            text: this.$t('Power_down_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }

      } else {
        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'unstake',
          contractPayload: {
            symbol: this.selTokenUp.symbol,
            quantity: '' + amount_to_powerdown,//needs to be string
            memo: ''
          }
        }

        let userKey = this.$refs["p-ac-key-trans-token"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('Power_down_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })

        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })

        }

        this.movingFunds = false;
      }
    },
    async proceedTransferToken() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //handles performing a token power down/unstaking
      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';



      let tokenMaxVal = this.selTokenUp.balance;
      let amount_to_send = this.typedTokenAmount('token-powerup-amount', this.selTokenUp.symbol);


      let target_account = this.$refs["token-target-account"].$refs['input'].value.trim().toLowerCase();//this.$refs["token-target-account"].value.trim();
      let memo = this.$refs["token-transfer-memo"].value.trim();
      if (looksLikeKey(memo)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('key_in_text');
        return;
      }

      //ensure we have proper values
      //confirm target account set
      if (!target_account) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('missing_target_account');
        return;
      }
      if (!isValidHiveAccountName(target_account)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('invalid_account_name');
        return;
      }

      if (!(parseFloat(amount_to_send) >= 0.01)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_token_power');
        return;
      }
      //ensure user is powering down amount he has staked
      if (parseFloat(amount_to_send) > parseFloat(tokenMaxVal)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_token_power');
        return;
      }

      //make sure user is fine sending to this recipient
      if (badActors.includes(target_account)) {
        let confirmPopup = confirm(this.$t('confirm_bad_actor_transfer'));
        if (!confirmPopup) {
          return;
        }
      }



      if (!localStorage.getItem('std_login')) {
        //store the transaction to Steem BC according to S-E protocol for transfer
        let link = this.engineSignLink('tokens', 'transfer', { symbol: this.selTokenUp.symbol, to: target_account, quantity: amount_to_send, memo: memo }, 'Transfer_token');

        //redirect to proper action
        window.location = link;

      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
          }

          let json_data = {
            contractName: 'tokens',
            contractAction: 'transfer',
            contractPayload: {
              symbol: this.selTokenUp.symbol,
              to: target_account,
              quantity: '' + amount_to_send,//needs to be string
              memo: memo
            }
          }
          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('Transfer_token'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {
              this.$notify({
                group: 'success',
                text: this.$t('Transfer_token') + ' ' + this.$t('completed_success'),
                position: 'top center'
              })
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });


      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'transfer',
          contractPayload: {
            symbol: this.selTokenUp.symbol,
            to: target_account,
            quantity: '' + amount_to_send,//needs to be string
            memo: memo
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        //notify of success
        if (response.success) {
          this.$notify({
            group: 'success',
            text: this.$t('Transfer_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }

      } else {
        if (this.$refs["p-ac-key-trans-token"].value == '') {
          this.afit_se_power_error_proceeding = true;
          this.afit_se_power_err_msg = this.$t('all_fields_required');
          return;
        }


        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
        }

        let json_data = {
          contractName: 'tokens',
          contractAction: 'transfer',
          contractPayload: {
            symbol: this.selTokenUp.symbol,
            to: target_account,
            quantity: '' + amount_to_send,//needs to be string
            memo: memo
          }
        }

        let userKey = this.$refs["p-ac-key-trans-token"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('Transfer_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })

          //initiate call to adjust AFIT token count

          /*let url = new URL(process.env.actiAppUrl + 'confirmAFITSEReceipt/?user='+this.user.account.name+'&bchain='+this.cur_bchain);
          //connect with our service to confirm AFIT received to proper wallet
          try{

            fetch(url).then(
            res => {res.json().then(json => {this.setUserAddedTokens(json);this.movingFunds = false;}).catch(e => {console.log(e);this.movingFunds = false;})
            }).catch(e => console.log(e))


          }catch(err){
            console.error(err);
            //this.checkingFunds = false;
          }		*/
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })

        }

        this.movingFunds = false;

      }
    },
    async proceedTransferBSC() {
      //handles locking and moving tokens over to BSC
      //the bridge is paused: never broadcast the AFIT lock + HBD fee to the bridge account
      if (!this.bscBridgeAvailable) return;
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';

      let tokenMaxVal = parseFloat(this.selTokenUp.balance);
      console.log(tokenMaxVal);
      let amount_to_withdraw = this.$refs["token-powerup-amount"].value.trim();
      //ensure we have proper values
      console.log(amount_to_withdraw);
      if (amount_to_withdraw == '' || isNaN(amount_to_withdraw) || parseFloat(amount_to_withdraw) < process.env.minAfitBSCTransfer) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_transf_bsc');
        return;
      }
      console.log((parseFloat(amount_to_withdraw) > tokenMaxVal));
      if (parseFloat(amount_to_withdraw) > tokenMaxVal) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_transf_bsc');
        return;
      }
      if (parseFloat(amount_to_withdraw) > process.env.maxAfitBSCTransfer) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_limit_transf_bsc');
        return;
      }

      //make sure proper HBD amount is being sent
      let hbd_amount = this.$refs['token-hbd-amount'].value.trim();
      if (isNaN(hbd_amount) || parseFloat(hbd_amount) < 0.1) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_transf_bsc');
        return;
      }
      //console.log(hbd_amount);
      //console.log(this.user.account.hbd_balance);
      let hbd_bal = parseFloat(this.user.account.hbd_balance.split(' ')[0]);
      console.log(hbd_bal)
      if (parseFloat(hbd_amount) > hbd_bal) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_transf_bsc');
        return;
      }

      if (!this.isKeychainLogin && !this.isHiveauthLogin && this.isStdLogin) {
        if (this.$refs["p-ac-key-trans-token"].value == '') {
          this.afit_se_power_error_proceeding = true;
          this.afit_se_power_err_msg = this.$t('all_fields_required');
          return;
        }
      }

      //make sure user has a set wallet address
      if (this.bsc_wallet_address == '') {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('need_set_bsc_wallet');
        return;
      }

      //check if user has a pending transaction for today already

      let url = new URL(process.env.actiAppUrl + 'userBridgeEligible/' + '?user=' + this.user.account.name);
      try {
        let res = await fetch(url);
        let outcome = await res.json();
        console.log('eligible to transact?');
        console.log(outcome);
        if (!outcome.eligible) {
          this.afit_se_power_error_proceeding = true;
          this.afit_se_power_err_msg = this.$t('have_transacted_today');
          return;
        }
      } catch (err) {
        console.log(err);
      }


      //let's go

      this.movingFunds = true;

      let targetAcct = process.env.bscBridgeAccount;
      let transId = process.env.hiveEngineChainId;
      /*if (this.cur_bchain == 'STEEM'){
        targetAcct = 'actifit.s-e';
        transId = 'ssc-mainnet1';
      }*/

      let json_data = {
        contractName: 'tokens',
        contractAction: 'transfer',
        contractPayload: {
          symbol: 'AFIT',
          to: targetAcct,
          quantity: '' + amount_to_withdraw,//needs to be string
          memo: ''
        }
      }

      let userKey = this.$refs["p-ac-key-trans-token"].value;

      //send out transaction to blockchain
      //only works on hive
      let chainLnk = hive;//this.setProperNode();
      let tx = await chainLnk.broadcast.customJsonAsync(
        userKey,
        [this.user.account.name],
        [],
        transId,
        JSON.stringify(json_data)
      ).catch(err => {
        console.log(err.message);
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = err.message;
        this.movingFunds = false;
      });

      /*
      let hive_operations = [

      ];
      let hivepost = await hive.broadcast.sendAsync(
       { operations: hive_operations, extensions: [] },
       { posting: posting_key }).catch(err => {

       });

      */
      if (this.afit_se_power_error_proceeding) {
        return;
      }
      //console.log(tx.block_num);
      console.log(tx.id);

      //send HBD as well
      //only works on hive
      //let chainLnk = hive;//this.setProperNode ();
      //transferToVesting(wif, from, to, amount)
      let outc;
      let res = await chainLnk.broadcast.transferAsync(
        userKey,
        this.user.account.name,
        targetAcct,
        parseFloat(hbd_amount).toFixed(3) + ' HBD',
        'BSC bridge').then(
          outc => this.confirmCompletion('transfer-bsc', 0, outc, tx)).catch(err => {
            console.log(err)
            this.afit_se_power_error_proceeding = true;
            this.afit_se_power_err_msg = err.message;
            this.movingFunds = false;
          });

      if (this.afit_se_power_error_proceeding) {
        return;
      }


      /*if (tx && tx.ref_block_num){
        //notify of success
        this.$notify({
        group: 'success',
        text: this.$t('Move_AFIT_to_Wallet')+ ' ' +this.$t('Scheduled_successfully'),
        position: 'top center'
        })

        //initiate call to adjust AFIT token count

        //let url = new URL(process.env.actiAppUrl + 'confirmAFITSEReceipt/?user='+this.user.account.name+'&bchain='+this.cur_bchain);

        //connect with our service to confirm AFIT received to proper wallet
        try{

          fetch(url).then(
          res => {res.json().then(json => {this.setUserAddedTokens(json);this.movingFunds = false;}).catch(e => {console.log(e);this.movingFunds = false;})
          }).catch(e => console.log(e))


        }catch(err){
          console.error(err);
          //this.checkingFunds = false;
        }
      }else{
        //notify of success
        this.$notify({
        group: 'error',
        text: this.$t('error_performing_operation'),
        position: 'top center'
        })
        this.movingFunds = false;
      }*/


    },
    async proceedWithdrawToken() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //handles performing a token power down/unstaking
      this.afit_se_power_error_proceeding = false;
      this.afit_se_power_err_msg = '';



      // the operation names no token: it would take SWAP.HIVE whatever was selected
      if (!this.withdrawableTokens.includes(this.selTokenUp.symbol)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('error_performing_operation');
        return;
      }

      let tokenMaxVal = this.selTokenUp.balance;
      // paid out in HIVE, which has 3 decimals
      let amount_to_withdraw = tokenAmount(this.$refs["token-powerup-amount"].value, 3);
      //ensure we have proper values

      if (!(parseFloat(amount_to_withdraw) >= 0.01)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('min_amount_token_power');
        return;
      }
      //ensure user is powering down amount he has staked
      if (parseFloat(amount_to_withdraw) > parseFloat(tokenMaxVal)) {
        this.afit_se_power_error_proceeding = true;
        this.afit_se_power_err_msg = this.$t('max_amount_token_power');
        return;
      }

      if (!localStorage.getItem('std_login')) {

        //store the transaction to Steem BC according to S-E protocol for withdraw
        let link = this.engineSignLink('hivepegged', 'withdraw', { quantity: amount_to_withdraw }, 'Withdraw_token');

        //redirect to proper action
        window.location = link;


      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {

          let targetAcct = 'actifit.h-e';
          let transId = process.env.hiveEngineChainId;
          let curr = 'hivepegged';
          if (this.cur_bchain == 'STEEM') {
            targetAcct = 'actifit.s-e';
            transId = 'ssc-mainnet1';
            curr = 'steempegged';
          }



          let json_data = {
            contractName: curr,
            contractAction: 'withdraw',
            contractPayload: {
              quantity: '' + amount_to_withdraw,//needs to be string
            }
          }


          window.hive_keychain.requestCustomJson(this.user.account.name, transId, 'Active', JSON.stringify(json_data), this.$t('Withdraw_token'), (response) => {
            resolve();
            console.log(response);
            //notify of success
            if (response.success) {
              this.$notify({
                group: 'success',
                text: this.$t('Withdraw_token') + ' ' + this.$t('completed_success'),
                position: 'top center'
              })
            } else {
              //notify of success
              this.$notify({
                group: 'error',
                text: this.$t('error_performing_operation'),
                position: 'top center'
              })
            }
          });
        });
      } else if (this.isHiveauthLogin) {
        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        let curr = 'hivepegged';
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
          curr = 'steempegged';
        }



        let json_data = {
          contractName: curr,
          contractAction: 'withdraw',
          contractPayload: {
            quantity: '' + amount_to_withdraw,//needs to be string
          }
        }

        let op_name = 'custom_json';
        let cstm_params = {
          required_auths: [this.user.account.name],
          required_posting_auths: [],
          id: transId,
          json: JSON.stringify(json_data)
        };
        let operation = [
          [op_name, cstm_params]
        ];

        let response = await this.processTrxFunc(op_name, cstm_params, true);

        //notify of success
        if (response.success) {
          this.$notify({
            group: 'success',
            text: this.$t('Withdraw_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })
        }


      } else {
        if (this.$refs["p-ac-key-trans-token"].value == '') {
          this.afit_se_power_error_proceeding = true;
          this.afit_se_power_err_msg = this.$t('all_fields_required');
          return;
        }


        this.movingFunds = true;

        let targetAcct = 'actifit.h-e';
        let transId = process.env.hiveEngineChainId;
        let curr = 'hivepegged';
        if (this.cur_bchain == 'STEEM') {
          targetAcct = 'actifit.s-e';
          transId = 'ssc-mainnet1';
          curr = 'steempegged';
        }



        let json_data = {
          contractName: curr,
          contractAction: 'withdraw',
          contractPayload: {
            quantity: '' + amount_to_withdraw,//needs to be string
          }
        }

        let userKey = this.$refs["p-ac-key-trans-token"].value;

        //send out transaction to blockchain
        let chainLnk = this.setProperNode();
        let tx = await chainLnk.broadcast.customJsonAsync(
          userKey,
          [this.user.account.name],
          [],
          transId,
          JSON.stringify(json_data)
        ).catch(err => {
          console.log(err.message);
        });

        //console.log(tx.block_num);
        console.log(tx);

        if (tx && tx.ref_block_num) {
          //notify of success
          this.$notify({
            group: 'success',
            text: this.$t('Withdraw_token') + ' ' + this.$t('completed_success'),
            position: 'top center'
          })

          //initiate call to adjust AFIT token count

          /*let url = new URL(process.env.actiAppUrl + 'confirmAFITSEReceipt/?user='+this.user.account.name+'&bchain='+this.cur_bchain);
          //connect with our service to confirm AFIT received to proper wallet
          try{

            fetch(url).then(
            res => {res.json().then(json => {this.setUserAddedTokens(json);this.movingFunds = false;}).catch(e => {console.log(e);this.movingFunds = false;})
            }).catch(e => console.log(e))


          }catch(err){
            console.error(err);
            //this.checkingFunds = false;
          }		*/
        } else {
          //notify of success
          this.$notify({
            group: 'error',
            text: this.$t('error_performing_operation'),
            position: 'top center'
          })

        }

        this.movingFunds = false;
      }
    },
    async proceedBuyAFIT() {
      //function handles the actual processing of the buy event
      this.checkingBought = true;
      this.afit_buy_error_proceeding = false;
      this.afit_buy_err_msg = '';
      this.transConfirmed = false;

      let afit_amount_to_buy = this.$refs["afit-amount-buy"].value.trim();
      //ensure we have proper values
      if (isNaN(afit_amount_to_buy) || parseFloat(afit_amount_to_buy) < 1) {
        this.afit_buy_error_proceeding = true;
        this.afit_buy_err_msg = this.$t('min_amount_AFIT_buy');
        this.checkingBought = false;
        return;
      }

      var link = this.$steemconnect.sign('transfer', {
        from: this.user.account.name,
        to: this.target_buy_account,
        amount: this.getMatchingSTEEM() + ' ' + 'STEEM',
        memo: '',//no memo needed
        auto_return: true,
      });

      //launch the SC window
      window.open(link);

      //also start verification process
      let url = new URL(process.env.actiAppUrl + 'confirmBuyAction');
      //compile all needed data and send it along the request for processing
      let params = {
        from: this.user.account.name,
        user: this.user.account.name,
        afit_amount: afit_amount_to_buy,
        steem_amount: this.getMatchingSTEEM(),
      }
      Object.keys(params).forEach(key => url.searchParams.append(key, params[key]))
      try {
        let res = await fetch(url, { headers: { 'x-acti-token': 'Bearer ' + localStorage.getItem('access_token') } });
        let outcome = await res.json();

        if (outcome.paymentReceivedTx != '') {
          //notify user
          this.transConfirmed = true;
        }
        //update user data according to result
        this.fetchUserData();
      } catch (err) {
        console.error(err);
      }

      this.checkingBought = false;
    },
    async exchangeTokensUpvote() {
      //function handles actual exchange of AFIT tokens to STEEM upvote via recording this
      this.performingSwap = true
      this.error_swap = '';
      this.swapResult = '';
      this.buyMore = false;
      if (!(this.userTokensWallet >= this.min_tokens_required)) {
        this.error_swap = this.$t('need_at_least') + this.numberFormat(this.min_tokens_required, 2) + this.$t('afit_tokens_to_exchange');
        this.performingSwap = false;
        this.buyMore = true;
        return;
      }

      //proceed with storing the swap and decreasing user AFIT tokens count
      try {
        // Authorised by the login session, not a funds password (utils/afitExchange.js).
        const { status, outcome } = await requestAfitExchange({
          apiUrl: process.env.actiAppUrl,
          user: this.user.account.name,
          tokens: this.afit_val_exchange,
          sessionToken: localStorage.getItem('access_token')
        });
        if (outcome.status == 'Success') {
          //map exchange amount to exchange category
          let exchange_cat = 1;
          switch (String(this.afit_val_exchange)) {
            case '50': exchange_cat = 1; break;
            case '100': exchange_cat = 2; break;
            case '150': exchange_cat = 3; break;
            case '200': exchange_cat = 4; break;
            default: exchange_cat = -1;
          }

          //store the transaction to Steem BC
          let cstm_params = {
            required_auths: [],
            required_posting_auths: [this.user.account.name],
            id: 'actifit',
            json: "{ \"afit_upvote_exchange_type\": \"" + exchange_cat + "\"}"
          };


          let res = await this.processTrxFunc('custom_json', cstm_params);

          console.log('trx status:' + res.success);
          /*if (res.success){

          }*/

          this.swapResult = this.$t('afit_steem_swap_success');
          //update user data
          this.fetchUserData();
        } else {
          this.error_swap = exchangeErrorText(status, outcome, (k) => this.$t(k), (o) => this.$gateMessage(o));
        }
      } catch (err) {
        console.error(err);
        this.error_swap = this.$t('error_performing_operation');
      }
      this.performingSwap = false;
    },
    getMatchingSTEEM() {
      return parseFloat(this.afitBuyAmount * this.afitPrice / this.steemPrice).toFixed(3);
    },
    setSteemPrice(_steemPrice) {
      const p = parseFloat(_steemPrice);
      if (!isNaN(p)) this.steemPrice = p;
      this.markPrice('steem', !isNaN(p));
    },
    setSBDPrice(_sbdPrice) {
      const p = parseFloat(_sbdPrice);
      if (!isNaN(p)) this.sbdPrice = p;
      this.markPrice('sbd', !isNaN(p));
    },
    setHivePrice(_hivePrice) {
      const p = parseFloat(_hivePrice);
      if (!isNaN(p)) this.hivePrice = p;
      this.markPrice('hive', !isNaN(p));
    },
    setHBDPrice(_hbdPrice) {
      const p = parseFloat(_hbdPrice);
      if (!isNaN(p)) this.hbdPrice = p;
      this.markPrice('hbd', !isNaN(p));
    },
    setBlurtPrice(_blurtPrice) {
      const p = parseFloat(_blurtPrice);
      if (!isNaN(p)) this.blurtPrice = p;
      this.markPrice('blurt', !isNaN(p));
    },
    async loadGlobalProperties() {
      try {
        let chainLnk = this.setProperNode();
        this.properties = await chainLnk.api.getDynamicGlobalPropertiesAsync();
        console.log('Global properties loaded:', this.properties); // For debugging
      } catch (error) {
        console.error("Error loading global properties:", error);
        // Handle error, e.g., set a default or show a message
      }
    },
    // After a chain switch that could not read the account: read it on the selected chain.
    // True once the account held is this chain's again.
    async rereadStaleAccount() {
      const chain = this.cur_bchain;
      const chainLnk = this.setProperNode(chain);
      let properties = null;
      let accounts = null;
      try {
        properties = await chainLnk.api.getDynamicGlobalPropertiesAsync();
        accounts = await chainLnk.api.getAccountsAsync([this.walletUserName]);
      } catch (err) {
        console.error('Re-reading the account failed:', err);
      }
      // a newer chain switch took over meanwhile
      if (chain !== this.cur_bchain) return false;
      if (!properties || !Array.isArray(accounts)) return false;
      this.accountStale = false;
      if (accounts.length === 0) {
        if (NOTICE_CHAINS.includes(chain)) this.noAccountOnChain = chain;
        return false;
      }
      this.properties = properties;
      this.displayUserData = accounts[0];
      // the wallet comes back in place of the banner: set its action bar up again
      this.$nextTick(this.setupQuickActionsOverflow);
      return true;
    },
    chainLabel(chain) {
      return { HIVE: 'Hive', BLURT: 'Blurt', STEEM: 'Steem' }[chain] || chain;
    },
    // Same as picking Hive in the header's chain list; the bchain watcher reloads the wallet.
    // The store can already say HIVE while the saved choice said otherwise (another tab);
    // then the watcher does not fire, so do its part here.
    async switchWalletToHive() {
      const storeChanges = this.bchain !== 'HIVE';
      localStorage.setItem('cur_bchain', 'HIVE');
      this.$store.commit('setBchain', 'HIVE');
      if (storeChanges) return;
      this.cur_bchain = 'HIVE';
      this.noAccountOnChain = '';
      this.accountStale = false;
      if (this.walletInitialized) {
        await this.refreshAllWalletData();
      } else {
        await this.initWallet(this.walletUserName);
        this.$nextTick(this.setupQuickActionsOverflow);
      }
    },
    async initWallet(userToFetch) {
      if (this.walletInitialized) return; // already set up (guards double-init)
      this.walletInitialized = true;
      try {

        this.displayUser = userToFetch;
        // before the read: the conversions use cur_bchain, the read uses the saved chain
        if (localStorage.getItem('cur_bchain')) this.cur_bchain = localStorage.getItem('cur_bchain');

        // Step 3: Fetch the core account data and WAIT for it before doing anything else. This is the critical fix.
        // From the selected chain: the powers are converted with that chain's vests rate, and
        // Hive vests at Blurt's rate showed 6.6M BP for an account holding 4,135.
        const accountChain = this.setProperNode();
        if (accountChain === blurt) blurt.api.setOptions({ url: process.env.blurtApiNode });
        const account_res = await this.retryOperation(async () => {
          return await accountChain.api.getAccountsAsync([this.displayUser]);
        });

        // Step 4: Handle the case where the user account does not exist.
        if (!account_res || account_res.length === 0) {
          console.error(`Account ${this.displayUser} not found.`);
          if (NOTICE_CHAINS.includes(this.cur_bchain)) this.noAccountOnChain = this.cur_bchain;
          this.walletInitialized = false; // let a later user change retry (e.g. transient node miss)
          this.loading = false;
          return; // Stop execution
        }

        this.displayUserData = account_res[0];
        // e.g. the previous user (Switch User, or log in again) had no account on this chain
        this.noAccountOnChain = '';

        // Step 5: Now that displayUserData is safely populated, proceed with all other initializations.
        this.afitTokenAddress = afitTokenAddress;
        this.afitxTokenAddress = afitxTokenAddress;
        this.afitBNBLPTokenAddress = afitBNBLPTokenAddress;
        this.afitxBNBLPTokenAddress = afitxBNBLPTokenAddress;

        if (typeof window.ethereum !== 'undefined') {
          web3 = new Web3(window.ethereum);
        }

        if (localStorage.getItem('cur_bchain')) {
          this.cur_bchain = localStorage.getItem('cur_bchain');
        }
        this.transferType = this.cur_bchain;

        steem.api.setOptions({ url: process.env.steemApiNode });
        if (process.env.hiveTestNetOn) {
          hive.config.set('chain_id', '4200000000000000000000000000000000000000000000000000000000000000');
        } else {
          hive.config.set('alternative_api_endpoints', process.env.altHiveNodes);
        }
        hive.api.setOptions({ url: process.env.hiveApiNode });
        blurt.api.setOptions({ url: process.env.blurtApiNode });

        const chainLnk = this.setProperNode();
        this.$store.dispatch('steemconnect/login');
        // before fetchUserData, which can throw: the total must not wait on it
        this.fetchPrices();
        await this.fetchUserData(); // This can now be called safely.

        try {
          this.properties = await this.retryOperation(async () => {
            return await chainLnk.api.getDynamicGlobalPropertiesAsync();
          });
        } catch (err) {
          console.error('Error getting properties:', err);
        }


        this.screenWidth = screen.width;

        if (this.$route.query.op && this.$route.query.status) {
          const op = this.$route.query.op;
          // only the names our own HiveSigner links return with: any link can fill this address
          if (RETURN_OPS.includes(op) || RETURN_OP_KEYS.some((key) => this.$t(key) === op)) {
            this.$notify({
              group: 'success',
              text: this.$t('Your') + ' "' + op + '" ' + this.$t('completed_success'),
              position: 'top center'
            });
          }
          if (history && history.pushState) {
            history.pushState('wallet', document.title, window.location.href.split('?')[0]);
          }
        }

        if (this.$route.query.action === 'buy_afit') {
          this.afitActivityMode = this.BUY_AFIT_STEEM;
        } else if (this.$route.query.action === 'set_funds_pass') {
          //funds passwords are retired; old links land on the AFIT exchange, which now
          //uses the login session instead
          this.afitActivityMode = this.EXCHANGE_AFIT_STEEM;
        } else if (this.$route.query.action === 'delegate') {
          this.afitActivityMode = 0;
          this.fundActivityMode = this.DELEGATE_FUNDS;
        } else if (this.$route.query.action === 'delegate_rc') {
          this.afitActivityMode = 0;
          this.fundActivityMode = this.DELEGATE_RCS;
        } else if (this.$route.query.action === 'power_up') {
          this.afitActivityMode = 0;
          this.fundActivityMode = this.POWERUP_FUNDS;
        } else if (this.$route.query.action === 'lock_afit') {
          this.afitActivityMode = this.MOVE_AFIT_SE;
          this.fundActivityMode = 0;
        }

        this.loading = false;
        this.transferType = this.cur_bchain;

      } catch (err) {
        console.error('Error initializing wallet:', err);
        this.walletInitialized = false; // allow a retry (e.g. on next user/chain change)
        this.loading = false;
        this.failPendingTotalInputs();
      }
    },
  },
  created() {
    // created() also runs during server rendering, where destroyed() never does: an
    // interval started there was never cleared and kept the whole rendered app in
    // memory (~1 MB per wallet render). Refresh only in the browser.
    if (process.client) {
      this.runningInterval = setInterval(this.fetchUserData, 60 * 1000);
    }

  },
  destroyed() {
    clearInterval(this.runningInterval);
    if (this._qaRO) { this._qaRO.disconnect(); this._qaRO = null; }
    if (this._qaClickHandler) document.removeEventListener('click', this._qaClickHandler);
    if (this._qaResizeHandler) window.removeEventListener('resize', this._qaResizeHandler);
  },
  updated: function () {
    this.$nextTick(function () {
      // Code that will run only after the
      // entire view has been re-rendered
      //console.log('updated');
      //console.log(this.$refs['detailsArea']);
      //monitor visibility of details area to avoid multiple scrolls there
      /***************/
      if (!this.observerSet) {
        const observer = new IntersectionObserver(this.handleIntersection, {
          rootMargin: '0px',
          threshold: 1.0
        });
        //console.log(this.$refs);
        const element = this.$refs['detailsArea'];
        //console.log(element);
        if (element) {
          observer.observe(this.$refs['detailsArea']);
          console.log('observer set')
          this.observerSet = true;
        }
      }
      /***************/
    })
  },
  async mounted() {
    this.loadGlobalProperties();

    // Determine the target user from the route or the logged-in state.
    let userToFetch = null;
    if (this.$route.params && this.$route.params.username) {
      userToFetch = this.$route.params.username.startsWith('@')
        ? this.$route.params.username.substring(1)
        : this.$route.params.username;
    } else if (this.user && this.user.account && this.user.account.name) {
      userToFetch = this.user.account.name;
    }

    // Logged out and visiting /wallet: don't initialize now. The user.account
    // watcher runs initWallet() once the visitor logs in — otherwise the login
    // watchers fire against an uninitialized page (properties/displayUserData
    // never set) and the screen errors out.
    if (!userToFetch) {
      this.loading = false;
      this.mountedDone = true;
      return;
    }

    await this.initWallet(userToFetch);
    this.mountedDone = true;
    this.$nextTick(this.setupQuickActionsOverflow);
  },
}
</script>

<style lang="sass">
	.history
	  max-width: 500px
  </style>
<style>
.wallet-no-account { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
@media screen and (max-width: 600px) {
  .modal-content {
    padding: .3rem;
  }
}

.afit-ex-option {
  border-style: solid;
  display: inline-block;
}

.afit-ex-option label {
  height: 60px;
  width: 100px;
}

#ttip-area {
  display: table;
  margin: 0 auto;
}

.row-sep {
  border: 2px solid red;
  border-radius: 5px;
}

.row-sep-in {
  border: 2px solid red;
}

.row-sep-in h4,
.row-sep-in .token-title {
  border-bottom: 1px dashed red;
  height: 40px;
}

.token-logo {
  width: 40px;
  height: 40px;
}

.token-entry {
  padding-bottom: 1px;
  padding-top: 1px;
  border-bottom: inset;
  /* border-bottom-color: red; */
  border-bottom-width: 1px;
  margin: 0px;
}

.light-bottom {
  border-bottom-width: 1px !important;
}

.thick-bottom {
  border-bottom-width: 2px !important;
}

.no-bottom {
  border-bottom-width: 0px;
}

.mini-token-logo {
  width: 25px;
  height: 25px;
}

.grid {
  background-color: var(--background-color-2) !important;
  border: 2px solid red;
  border-radius: 5px;
  box-shadow: 3px 3px 3px rgb(255 0 0 / 20%);
}

.text-center.grid.p-2,
.calc-data {
  border: 2px solid red;
  border-radius: 5px;
}

.small-pad-row {
  padding-left: 5px;
  padding-right: 5px;
}

.fas {
  cursor: pointer;
}

.clickable {
  cursor: pointer;
}

.btn-brand {
  min-width: 34px;
  min-height: 34px;
}

.btn-brand a {
  color: white;
}

.main-token {
  background-color: whitesmoke;
}

.wallet-container {
  /* background-color: red;
	  opacity: 0.7; */
  background-color: beige;
  /* border: 2px solid red; */
  border-radius: 3px;
  margin-bottom: 5px;
  min-width: 600px;
  /* make it scroll friendly on mobile size */

  /* 3D look */
  /* -moz-box-shadow: 0px 1px 1px rgba(000,000,000,0.5), inset 1px 2px 0px rgba(255,255,255,0.4);
	  -webkit-box-shadow: 0px 1px 1px rgb(0 0 0 / 50%), inset 1px 2px 0px rgb(255 255 255 / 40%);
	  box-shadow: 0px 1px 1px rgb(0 0 0 / 50%), inset 1px 2px 0px rgb(255 255 255 / 40%);
	  text-shadow: 1px 1px 2px rgb(0 0 0 / 70%), 0px 1px 0px rgb(255 255 255 / 40%);
	  box-shadow: 0 70px 40px -20px rgb(0 0 0 / 20%); */

}

.head-title {
  min-height: 40px;
  background-color: red;
  color: white;
}

.wallet-container .token-entry.row div {
  /* border: none; */
  /* font-size: 16px; */
  box-shadow: 3px 3px 3px rgb(255 0 0 / 20%);
}

.head-title div {
  box-shadow: 3px 3px 3px rgb(255 255 255 / 60%) !important;
}

.pro-name {
  background: radial-gradient(red, transparent);
  color: #fff;
}

.action-box {
  background-color: beige;
}

.token_actions .btn {
  margin: 3px;
}

.break-val {
  line-break: anywhere;
}

.token-entry li {
  list-style: none;
}

.user-wallet-avatar {
  width: 30px;
  height: 30px;
  background-position: center center;
  background-size: cover;
  border-radius: 50%;
  border: solid 1px #ddd;
}

.wallet-page {
  --wallet-bg: #f7f5f5;
  --wallet-surface: #ffffff;
  --wallet-surface-2: #f5f1f1;
  --wallet-surface-3: #ece7e7;
  --wallet-grid-bg: #fae6e9;
  --wallet-border: #e4dada;
  --wallet-border-soft: #eee8e8;
  --wallet-text: #211a1a;
  --wallet-muted: #6f6464;
  --wallet-faint: #958989;
  --wallet-green: #33d199;
  --wallet-blue: #5b8cff;
  --wallet-amber: #ffb648;
  background: transparent;
  color: var(--wallet-text);
  border-radius: 22px;
  min-height: calc(100vh - 90px);
}

.dark-mode .wallet-page {
  --wallet-bg: #0a0a0b;
  --wallet-surface: #151516;
  --wallet-surface-2: #1b1b1d;
  --wallet-surface-3: #232324;
  --wallet-grid-bg: var(--wallet-surface);
  --wallet-border: #34292a;
  --wallet-border-soft: #241d1e;
  --wallet-text: #f3eeee;
  --wallet-muted: #aaa0a0;
  --wallet-faint: #796f6f;
}

.wallet-page.wallet-shell {
  max-width: 1280px;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.wallet-page h1,
.wallet-page h2,
.wallet-page h3,
.wallet-page h4 {
  color: var(--wallet-text);
}

.wallet-hero {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 8px 0 20px;
}

.wallet-hero-main,
.wallet-stat-card {
  background: linear-gradient(165deg, var(--wallet-surface), var(--wallet-surface-2));
  border: 1px solid var(--wallet-border);
  border-radius: 22px;
}

.wallet-hero-main {
  padding: 22px 24px;
  position: relative;
  overflow: hidden;
}

.wallet-hero-main::after {
  background: radial-gradient(circle, rgba(237, 28, 36, .18), transparent 68%);
  border-radius: 50%;
  content: "";
  height: 280px;
  position: absolute;
  right: -75px;
  top: -85px;
  width: 280px;
  pointer-events: none;
}

.wallet-eyebrow,
.wallet-stat-card > span {
  color: var(--wallet-faint);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.wallet-total {
  align-items: baseline;
  display: flex;
  font-family: "Courier New", monospace;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  margin-top: 7px;
}

.wallet-total small {
  color: var(--wallet-text);
  font-size: 1em;
  margin-right: 3px;
}

.wallet-total-loading {
  align-items: center;
  color: var(--wallet-muted);
  font-size: 28px;
  min-height: 57px;
}

.wallet-hero-side { display: contents; }
.wallet-stat-card { display: flex; flex-direction: column; justify-content: center; padding: 19px 21px; }
.wallet-stat-card strong { color: var(--wallet-text); font-family: "Courier New", monospace; font-size: 28px; line-height: 1.1; margin-top: 7px; }
.wallet-stat-card small { color: var(--wallet-muted); margin-top: 4px; }

.wallet-quick-actions {
  align-items: center;
  display: flex;
  flex-wrap: nowrap;
  gap: 10px;
  margin-bottom: 22px;
  padding: 1px 1px 5px;
}

.wallet-pill {
  align-items: center;
  background: var(--wallet-surface);
  border: 1px solid var(--wallet-border);
  border-radius: 999px;
  color: var(--wallet-text);
  display: inline-flex;
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 600;
  gap: 8px;
  min-height: 42px;
  padding: 10px 17px;
  transition: border-color .15s, color .15s, transform .15s;
}

.wallet-pill:hover { border-color: #ed1c24; color: #ff5258; transform: translateY(-1px); }
.wallet-pill.primary { background: #ed1c24; border-color: #ed1c24; color: #fff; }
.wallet-pill.primary:hover { color: #fff; }
.wallet-pill { cursor: pointer; white-space: nowrap; }

/* action-bar overflow ("More") menu */
.wallet-more { position: relative; flex: 0 0 auto; }
.wallet-more-btn { cursor: pointer; }
.wallet-more-caret { font-size: 10px; margin-left: 2px; }
.wallet-more-menu {
  background: var(--wallet-surface);
  border: 1px solid var(--wallet-border);
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, .18);
  display: flex;
  flex-direction: column;
  gap: 2px;
  /* anchor to the button's right edge so it opens leftward and never spills past the viewport on mobile */
  right: 0;
  left: auto;
  max-width: calc(100vw - 24px);
  min-width: 230px;
  overflow: hidden;
  padding: 6px;
  position: absolute;
  top: calc(100% + 8px);
  z-index: 30;
}
.wallet-more-item {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 8px;
  color: var(--wallet-text);
  cursor: pointer;
  display: flex;
  font-size: 13px;
  font-weight: 600;
  gap: 10px;
  padding: 9px 11px;
  text-align: left;
  white-space: nowrap;
  width: 100%;
}
.wallet-more-item:hover { background: var(--wallet-surface-2); color: #ff5258; }
.wallet-more-item i, .wallet-more-item img { width: 16px; text-align: center; }
.wallet-qa-spin { flex: 0 0 auto; color: var(--wallet-muted); }

/* token search in the list toolbar */
.wallet-toolbar-search {
  align-items: center;
  background: var(--wallet-surface);
  border: 1px solid var(--wallet-border);
  border-radius: 9px;
  display: flex;
  gap: 8px;
  margin: 0 0 1px auto;
  max-width: 340px;
  min-width: 0;
  padding: 0 12px;
}
.wallet-search-icon { color: var(--wallet-muted); font-size: 13px; flex: 0 0 auto; }
.wallet-search-input {
  background: transparent;
  border: 0;
  color: var(--wallet-text);
  flex: 1 1 auto;
  font-size: 13px;
  min-width: 0;
  outline: none;
  padding: 9px 0;
}
.wallet-search-input::placeholder { color: var(--wallet-muted); }
.wallet-toolbar-search:focus-within { border-color: #ed1c24; }
.wallet-search-clear {
  background: transparent;
  border: 0;
  color: var(--wallet-muted);
  cursor: pointer;
  flex: 0 0 auto;
  font-size: 13px;
  padding: 0;
}
.wallet-search-clear:hover { color: #ff5258; }
.wallet-no-match {
  color: var(--wallet-muted);
  grid-column: 1 / -1;
  padding: 26px 12px;
  text-align: center;
}

.wallet-page .top-action-container {
  align-items: center;
  background: var(--wallet-grid-bg);
  border: 1px solid var(--wallet-border);
  border-radius: 16px;
  margin: 0 0 14px;
  padding: 10px;
}

.wallet-page .top-action-container .pl-2 { display: none; }
.wallet-page .wallet-toolbar-left {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.wallet-page .wallet-toolbar-right { white-space: nowrap; }
.wallet-page .top-action-container .btn-brand i:not(.fa-floppy-disk):not(.fa-spinner):not(.fa-battery-empty):not(.fa-filter),
.wallet-page .top-action-container .btn-brand a,
.wallet-page .top-action-container .btn-brand a i {
  color: var(--wallet-muted) !important;
}
.wallet-page .top-action-container .fa-battery-empty {
  color: var(--wallet-muted) !important;
}
.wallet-page .top-action-container .fa-battery-empty.wallet-battery-active {
  color: green !important;
}
.wallet-page .top-action-container .fa-filter {
  color: var(--wallet-muted) !important;
}
.wallet-page .top-action-container .fa-filter.wallet-filter-active {
  color: green !important;
}
.wallet-page .btn-brand {
  background: var(--wallet-surface-2);
  border: 1px solid var(--wallet-border);
  border-radius: 9px;
  box-shadow: none;
  color: var(--wallet-muted);
}
.wallet-page .btn-brand:hover { background: var(--wallet-surface-3); border-color: #ed1c24; color: #fff; }

.wallet-page .wallet-container {
  background: var(--wallet-grid-bg);
  border: 1px solid var(--wallet-border);
  border-radius: 16px;
  color: var(--wallet-text);
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-bottom: 28px;
  min-width: 0;
  overflow: visible;
  padding: 14px;
}

.wallet-page .head-title {
  align-items: center;
  background: var(--wallet-surface-2);
  border-bottom: 1px solid var(--wallet-border) !important;
  border-radius: 16px 16px 0 0;
  color: var(--wallet-faint);
  font-size: 11px;
  letter-spacing: .05em;
  min-height: 48px;
  text-transform: uppercase;
}

.wallet-page .wallet-container > .head-title {
  display: none;
}

.wallet-page .wallet-core-action-anchor,
.wallet-page #detailsArea,
.wallet-page .wallet-core-action-panel,
.wallet-page .wallet-afit-action-panel {
  grid-column: 1 / -1;
  min-width: 0;
  width: 100%;
}

.wallet-page .wallet-core-action-panel,
.wallet-page .wallet-afit-action-panel {
  position: relative;
}

.wallet-page .wallet-core-action-anchor {
  height: 0;
}

.wallet-page .wallet-asset-group-heading {
  border-bottom: 1px solid var(--wallet-border-soft);
  color: var(--wallet-text);
  font-size: 14px;
  font-weight: 700;
  grid-column: 1 / -1;
  letter-spacing: .03em;
  margin: 6px 2px 0;
  padding: 0 2px 9px;
  text-align: left;
}

.wallet-page .wallet-sort-bar {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 0;
  color: var(--wallet-muted);
  display: flex;
  gap: 10px;
  margin: 0 0 0 8px;
  padding: 0;
  text-align: left;
}

.wallet-page .wallet-sort-bar label {
  font-size: 13px;
  font-weight: 700;
  margin: 0;
}

.wallet-page .wallet-sort-bar select,
.wallet-page .wallet-sort-direction {
  background: var(--wallet-surface-2);
  border: 1px solid var(--wallet-border);
  border-radius: 8px;
  color: var(--wallet-text);
  min-height: 38px;
}

.wallet-page .wallet-sort-bar select {
  min-width: 150px;
  padding: 6px 32px 6px 10px;
}

.wallet-page .wallet-sort-direction {
  align-items: center;
  cursor: pointer;
  display: inline-flex;
  justify-content: center;
  width: 40px;
}

.wallet-page .wallet-sort-direction:hover {
  border-color: #ed1c24;
}

.wallet-page .token-entry {
  align-items: center;
  border-bottom: 1px solid var(--wallet-border-soft);
  min-height: 62px;
  padding: 8px 4px;
}

.wallet-page .wallet-container .token-entry.row.main-token:not(.wallet-token-detail-panel) {
  align-content: start;
  background: var(--wallet-surface);
  border: 1px solid var(--wallet-border);
  border-radius: 16px;
  display: grid;
  gap: 14px 12px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
  min-height: 210px;
  padding: 20px;
  transition: border-color .15s, transform .15s, box-shadow .15s;
}

.wallet-page .wallet-container .token-entry.row.main-token:not(.wallet-token-detail-panel):hover {
  background: var(--wallet-surface);
  border-color: rgba(237, 28, 36, .55);
  box-shadow: 0 12px 30px -22px rgba(100, 0, 0, .55);
  transform: translateY(-2px);
}

.wallet-page .wallet-container .token-entry.row.main-token:not(.wallet-token-detail-panel) > div {
  flex: none;
  font-family: inherit;
  max-width: none;
  padding: 0;
  text-align: left !important;
  width: auto;
}

.wallet-page .wallet-container .wallet-token-name {
  align-items: center;
  display: flex;
  font-size: 16px;
  font-weight: 700;
  grid-column: span 3;
}

.wallet-page .wallet-container .token-entry.row.main-token:not(.wallet-token-detail-panel) > .wallet-token-location {
  align-self: center;
  background: var(--wallet-surface-2);
  border: 1px solid var(--wallet-border);
  border-radius: 999px;
  color: var(--wallet-muted);
  font-size: 10px;
  font-weight: 700;
  justify-self: end;
  padding: 5px 10px;
  text-transform: uppercase;
}

.wallet-page .wallet-container .wallet-token-balance::before,
.wallet-page .wallet-container .wallet-token-staked::before,
.wallet-page .wallet-container .wallet-token-savings::before,
.wallet-page .wallet-container .wallet-token-usd::before {
  content: attr(data-label);
  color: var(--wallet-faint);
  display: block;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .06em;
  margin-bottom: 5px;
  text-transform: uppercase;
}

.wallet-page .wallet-container .wallet-token-balance,
.wallet-page .wallet-container .wallet-token-staked,
.wallet-page .wallet-container .wallet-token-savings,
.wallet-page .wallet-container .wallet-token-usd {
  align-self: start;
  color: var(--wallet-text);
  font-family: "Courier New", monospace;
  font-size: 13px;
  min-width: 0;
}

.wallet-page .wallet-container .wallet-token-balance {
  font-weight: 700;
}

.wallet-page .wallet-container .wallet-power-breakdown {
  align-items: center;
  background: var(--wallet-surface-2);
  border: 1px solid var(--wallet-border-soft);
  border-radius: 10px;
  display: grid;
  gap: 8px 14px;
  grid-column: 1 / -1;
  grid-template-columns: auto repeat(4, minmax(0, 1fr));
  padding: 12px !important;
  width: 100% !important;
}

.wallet-page .wallet-container .wallet-power-breakdown strong {
  color: var(--wallet-muted);
  font-size: 11px;
  text-transform: uppercase;
}

.wallet-page .wallet-container .wallet-power-breakdown span {
  color: var(--wallet-text);
  font-family: "Courier New", monospace;
  font-size: 13px;
  white-space: nowrap;
}

.wallet-page .wallet-container .wallet-power-breakdown small {
  color: var(--wallet-muted);
  display: block;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 10px;
  margin-top: 2px;
  white-space: normal;
}

.wallet-page .wallet-container .wallet-token-actions {
  border-top: 1px solid var(--wallet-border-soft);
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  grid-column: 1 / -1;
  padding-top: 12px;
}

.wallet-page .wallet-container .wallet-token-detail-panel {
  grid-column: 1 / -1;
  margin: 0;
  width: 100%;
}

.wallet-page .engine-token-section {
  display: contents;
}

.wallet-page .engine-token-section > .action-box,
.wallet-page .engine-token-section > #checking_funds,
.wallet-page .engine-token-section > .row:not(.main-token),
.wallet-page .wallet-empty-engine {
  grid-column: 1 / -1;
}

.wallet-page .token-entry:last-child { border-bottom: 0; }
.wallet-page .main-token { background: transparent; }
.wallet-page .main-token:hover { background: var(--wallet-surface-2); }
.wallet-page .wallet-container .token-entry.row > div { box-shadow: none; }
.wallet-page .mini-token-logo { border-radius: 8px; height: 30px; object-fit: contain; width: 30px; }
.wallet-page .token_actions .btn { margin: 2px; }
.wallet-page .token_actions .btn,
.wallet-page .token_actions .btn a,
.wallet-page .token_actions .btn i,
.wallet-page .token_actions a .btn,
.wallet-page .token_actions a .btn i {
  color: var(--wallet-muted) !important;
}
.wallet-page .token_actions .btn:hover,
.wallet-page .token_actions .btn:hover a,
.wallet-page .token_actions .btn:hover i,
.wallet-page .token_actions a:hover .btn,
.wallet-page .token_actions a:hover .btn i {
  color: #ed1c24 !important;
}
.wallet-page .break-val,
.wallet-page .token-entry .text-right { font-family: "Courier New", monospace; }

.wallet-empty-engine {
  align-items: center;
  color: var(--wallet-faint);
  display: flex;
  font-size: 12px;
  gap: 8px;
  justify-content: center;
  min-height: 38px;
}

.wallet-page .grid,
.wallet-page .text-center.grid.p-2,
.wallet-page .calc-data,
.wallet-page .action-box {
  background: var(--wallet-surface) !important;
  border: 1px solid var(--wallet-border);
  border-radius: 16px;
  box-shadow: none;
  color: var(--wallet-text);
}

.wallet-page .action-box > .grid {
  background: transparent !important;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}

.wallet-page #detailsArea + .text-center > .grid,
.wallet-page #detailsArea + .text-center > .action-box,
.wallet-page #detailsArea + .text-center > .row-sep-in,
.wallet-page .engine-token-section > .action-box {
  margin: 18px auto 0;
  max-width: 880px;
  overflow: hidden;
  padding: 24px;
  text-align: left !important;
  width: 100%;
}

.wallet-page .action-box .pro-name,
.wallet-page #detailsArea + .text-center .pro-name {
  align-items: center;
  background: transparent;
  border-bottom: 0;
  color: var(--wallet-text);
  display: flex;
  font-size: 19px;
  font-weight: 700;
  justify-content: center;
  margin: 12px 0;
  padding: 0;
  text-align: center;
}

.wallet-page .wallet-action-title {
  align-items: center;
  display: flex;
  gap: 12px;
}

.wallet-page .wallet-action-title .pro-name { flex: 1; }

.wallet-page .wallet-action-dismiss {
  position: absolute;
  right: 24px;
  top: 28px;
  z-index: 1;
}

.wallet-page .wallet-action-close {
  background: var(--wallet-surface-2);
  border: 1px solid var(--wallet-border);
  border-radius: 8px;
  color: var(--wallet-muted);
  cursor: pointer;
  font-size: 13px;
  padding: 7px 12px;
}

.wallet-page .wallet-action-close:hover {
  border-color: #ed1c24;
  color: var(--wallet-text);
}

.wallet-page .wallet-action-proceed {
  border: 1px solid var(--wallet-border) !important;
  min-width: 140px;
  padding: 10px 24px;
}

.wallet-page .action-box .pro-name .token-logo,
.wallet-page #detailsArea + .text-center .pro-name .token-logo {
  height: 34px;
  object-fit: contain;
  width: 34px;
}

.wallet-page #detailsArea + .text-center .grid > .row,
.wallet-page .engine-token-section > .action-box .row {
  align-items: center;
  margin: 0 auto 14px;
  max-width: 760px;
  text-align: left;
}

.wallet-page #detailsArea + .text-center .grid > .row > label,
.wallet-page .engine-token-section > .action-box .row > label {
  color: var(--wallet-muted);
  font-size: 13px;
  font-weight: 700;
  margin: 0;
}

.wallet-page #detailsArea + .text-center .grid > .row > input,
.wallet-page #detailsArea + .text-center .grid > .row > select,
.wallet-page .engine-token-section > .action-box .row > input,
.wallet-page .engine-token-section > .action-box .row > select {
  min-height: 46px;
}

.wallet-page #detailsArea + .text-center .grid > .row > .btn,
.wallet-page .engine-token-section > .action-box .row > .btn,
.wallet-page .wallet-rewards-box .btn {
  min-height: 44px;
}

.wallet-page .action-box h5:not(.pro-name),
.wallet-page #detailsArea + .text-center .grid h5:not(.pro-name) {
  color: var(--wallet-muted);
  font-size: 14px;
  margin: 22px 0 12px;
}

.wallet-page .action-box .table-responsive,
.wallet-page .action-box table,
.wallet-page #detailsArea + .text-center table {
  border: 1px solid var(--wallet-border-soft);
  border-radius: 10px;
  margin-bottom: 0;
}

.wallet-page .action-box table,
.wallet-page #detailsArea + .text-center table {
  width: 100%;
}

.wallet-page .action-box table th,
.wallet-page .action-box table td,
.wallet-page #detailsArea + .text-center table th,
.wallet-page #detailsArea + .text-center table td {
  border-color: var(--wallet-border-soft);
  padding: 11px 12px;
  vertical-align: middle;
}

.wallet-page .wallet-rewards-box {
  text-align: center !important;
}

.wallet-page .wallet-rewards-box > .font-weight-bold {
  background: var(--wallet-surface-2);
  border: 1px solid var(--wallet-border-soft);
  border-radius: 12px;
  margin: 0 !important;
  padding: 18px;
}

.wallet-page .wallet-rewards-box > .font-weight-bold > span {
  color: var(--wallet-text);
  display: block;
  font-family: "Courier New", monospace;
  font-size: 16px;
  margin-bottom: 12px;
}

.wallet-page input,
.wallet-page select,
.wallet-page textarea,
.wallet-page .form-control {
  background: var(--wallet-surface-2);
  border-color: var(--wallet-border);
  color: var(--wallet-text);
}

.dark-mode .wallet-page input.wallet-delegate-recipient {
  background: #fff !important;
  color: #1b1b1b !important;
  -webkit-text-fill-color: #1b1b1b;
}

.dark-mode .wallet-page .wallet-savings-form input,
.dark-mode .wallet-page .wallet-savings-form select {
  background: var(--wallet-surface-2) !important;
  color: var(--wallet-text) !important;
  -webkit-text-fill-color: var(--wallet-text);
}

.dark-mode .wallet-page .wallet-savings-form select option {
  background: var(--wallet-surface-2);
  color: var(--wallet-text);
}

.dark-mode .wallet-page .action-box input,
.dark-mode .wallet-page .action-box select,
.dark-mode .wallet-page .action-box textarea,
.dark-mode .wallet-page .grid input,
.dark-mode .wallet-page .grid select,
.dark-mode .wallet-page .grid textarea {
  background: #fff !important;
  color: #1b1b1b !important;
  -webkit-text-fill-color: #1b1b1b;
}

.dark-mode .wallet-page .action-box select option,
.dark-mode .wallet-page .grid select option {
  background: #fff;
  color: #1b1b1b;
}

.dark-mode .wallet-page input:not([type="radio"]):not([type="checkbox"]),
.dark-mode .wallet-page select,
.dark-mode .wallet-page textarea,
.dark-mode .wallet-page .form-control {
  background-color: #fff !important;
  color: #1b1b1b !important;
  -webkit-text-fill-color: #1b1b1b;
}

.dark-mode .wallet-page input:not([type="radio"]):not([type="checkbox"])::placeholder,
.dark-mode .wallet-page textarea::placeholder {
  color: #6c757d !important;
  -webkit-text-fill-color: #6c757d;
}

.dark-mode .wallet-page select option {
  background: #fff;
  color: #1b1b1b;
}

.dark-mode .wallet-page input:-webkit-autofill,
.dark-mode .wallet-page input:-webkit-autofill:hover,
.dark-mode .wallet-page input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #fff inset !important;
  -webkit-text-fill-color: #1b1b1b !important;
}

.wallet-page .acti-shadow.card {
  background: var(--wallet-surface);
  border: 1px solid var(--wallet-border);
  border-radius: 14px;
  box-shadow: none;
  color: var(--wallet-text);
  text-align: left;
}
.wallet-page .acti-shadow.card:hover { border-color: rgba(237, 28, 36, .6); }
.wallet-page .text-muted { color: var(--wallet-muted) !important; }

.wallet-page .history {
  max-width: none;
  width: 100%;
}

.wallet-history-header {
  align-items: center;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  margin-top: 3rem;
}

.wallet-history-header h3 {
  grid-column: 2;
  text-align: center;
}

.wallet-history-header .wallet-history-sort {
  grid-column: 3;
  justify-self: end;
}

.wallet-history-column h4 {
  margin: 0;
}

.wallet-history-sort,
.wallet-show-more {
  padding: 8px 14px;
}

.wallet-history-columns {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 16px;
}

.wallet-history-column {
  min-width: 0;
}

.wallet-history-column > h4 {
  color: var(--wallet-muted);
  font-size: 1.1rem;
  margin-bottom: 12px;
  text-align: center;
}

.wallet-transaction-list {
  display: grid;
  gap: 12px;
  grid-template-columns: 1fr;
}

.wallet-page .wallet-transaction-list .acti-shadow.card {
  background-color: #fae6e9 !important;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  margin: 0 !important;
  min-height: 130px;
  padding: 16px !important;
}

.wallet-page .wallet-show-more {
  margin-top: 12px;
}

.wallet-history-status {
  padding: 30px 0;
}

.dark-mode .wallet-page .wallet-transaction-list .acti-shadow.card {
  background-color: var(--wallet-surface) !important;
}

.wallet-page .wallet-transaction-list .positive { color: #159a68; }
.wallet-page .wallet-transaction-list .negative { color: #ed1c24; }
.dark-mode .wallet-page .wallet-transaction-list .positive { color: var(--wallet-green); }

@media (max-width: 991px) {
  .wallet-hero { grid-template-columns: 1fr; }
  .wallet-hero-side { display: grid; gap: 14px; grid-template-columns: 1fr 1fr; }
  .wallet-page .wallet-container { grid-template-columns: 1fr; }
}

@media (max-width: 600px) {
  .wallet-page.wallet-shell { padding-left: 14px; padding-right: 14px; }
  .wallet-hero-main { padding: 22px 20px; }
  .wallet-hero-side { grid-template-columns: 1fr; }
  .wallet-stat-card { border-radius: 14px; }
  .wallet-page .top-action-container > div { flex: 0 0 100%; max-width: 100%; text-align: left !important; }
  .wallet-page .top-action-container > div + div { margin-top: 7px; }
  .wallet-page .wallet-sort-bar { margin-left: 0; }
  .wallet-page .wallet-container .token-entry.row.main-token:not(.wallet-token-detail-panel) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .wallet-page .wallet-container .wallet-token-name { grid-column: span 1; }
  .wallet-page .wallet-container .wallet-token-location { grid-column: span 1; }
  .wallet-page .wallet-container .wallet-power-breakdown { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .wallet-page .wallet-container .wallet-power-breakdown strong { grid-column: 1 / -1; }
  .wallet-page #detailsArea + .text-center > .grid,
  .wallet-page #detailsArea + .text-center > .action-box,
  .wallet-page #detailsArea + .text-center > .row-sep-in,
  .wallet-page .engine-token-section > .action-box { overflow-x: auto; padding: 18px 14px; }
  .wallet-page #detailsArea + .text-center .grid > .row,
  .wallet-page .engine-token-section > .action-box .row { margin-left: 0; margin-right: 0; }
  .wallet-page #detailsArea + .text-center .grid > .row > label,
  .wallet-page #detailsArea + .text-center .grid > .row > input,
  .wallet-page #detailsArea + .text-center .grid > .row > select,
  .wallet-page .engine-token-section > .action-box .row > label,
  .wallet-page .engine-token-section > .action-box .row > input,
  .wallet-page .engine-token-section > .action-box .row > select {
    flex: 0 0 100%;
    max-width: 100%;
    width: 100% !important;
  }
  .wallet-page #detailsArea + .text-center .grid > .row > label,
  .wallet-page .engine-token-section > .action-box .row > label { padding: 0 0 6px !important; }
  .wallet-history-columns { grid-template-columns: 1fr; }
}

@media (max-width: 430px) {
  .wallet-history-header { grid-template-columns: 1fr; gap: 10px; }
  .wallet-history-header h3,
  .wallet-history-header .wallet-history-sort { grid-column: 1; justify-self: center; }
}
</style>
