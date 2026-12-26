<template>
  <!-- single referral item for referrals page -->
  <div class="card p-3 my-2 referral-row">
    <div class="referral-row__in">
      <div class="referral-row__who">
		<p class="lead">{{ $t('Referred_Account') }} <bdi dir="ltr">@{{ referral.account_name }}</bdi></p>
		<p class="lead">{{ date }}</p>
      </div>
	  <div class="referral-row__reward">
		<p class="lead">{{ $t('Referral_Reward') }} <bdi dir="ltr">{{ reward }}</bdi> <small>{{ $t('AFIT_Token') }}</small></p>
      </div>
    </div>
  </div>
</template>

<script>
  import { formatNumber } from '~/utils/numberFormat'

  export default {
    props: ['referral'],
    computed: {
      date () {
        let date = new Date(this.referral.date)
        if (isNaN(date.getTime())) return ''
        let minutes = date.getMinutes()
        return date.getDate() + '/' + (date.getMonth()+1) + '/' + date.getFullYear() + ' - ' + date.getHours() + ':' + (minutes < 10 ? '0' + minutes : minutes)
      },
      // stored sums can carry float noise (33.333400000000005): three decimals, in the page's language
      reward () {
        return formatNumber(this.referral.referrer_afit_reward, (this.$i18n && this.$i18n.locale) || 'en', 3)
      }
    }
  }
</script>

<style scoped>
  /* name and reward side by side; on a phone they wrap instead of running into each other */
  .referral-row__in { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; }
  .referral-row__who, .referral-row__reward { min-width: 0; overflow-wrap: anywhere; }
  .referral-row p { margin-bottom: 4px; }
  @media (max-width: 560px) {
    .referral-row__in { flex-direction: column; }
    .referral-row .lead { font-size: 1rem; }
  }
</style>
