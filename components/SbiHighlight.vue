<template>
  <p v-if="compact" class="sbi-line">
    <i class="fas fa-hands-helping" aria-hidden="true"></i>
    {{ $t('Sbi_Wallet_Line') }}
    <a :href="SBI_URL" target="_blank" rel="noopener noreferrer">{{ $t('Sbi_Learn') }}</a> ·
    <a :href="POOLS_URL" target="_blank" rel="noopener noreferrer">{{ $t('Sbi_Pool_Link') }}</a>
  </p>
  <section v-else class="sbi-card" aria-labelledby="sbi-card-title">
    <div class="sbi-card__part">
      <h3 id="sbi-card-title" class="sbi-card__h"><i class="fas fa-hands-helping" aria-hidden="true"></i> {{ $t('Sbi_Title') }}</h3>
      <p class="sbi-card__p">{{ $t('Sbi_Body') }}</p>
      <a :href="SBI_URL" target="_blank" rel="noopener noreferrer" class="sbi-card__link">{{ $t('Sbi_Learn') }} <i class="fas fa-external-link-alt" aria-hidden="true"></i></a>
    </div>
    <div class="sbi-card__part">
      <h3 class="sbi-card__h"><i class="fas fa-water" aria-hidden="true"></i> {{ $t('Sbi_Pool_Title') }}</h3>
      <p class="sbi-card__p">{{ $t('Sbi_Pool_Body') }}</p>
      <a :href="POOLS_URL" target="_blank" rel="noopener noreferrer" class="sbi-card__link">{{ $t('Sbi_Pool_Link') }} <i class="fas fa-external-link-alt" aria-hidden="true"></i></a>
    </div>
  </section>
</template>

<script>
  // Trello #212: Actifit reports earn SBI votes for SBI members, and HSBIDAO:AFITX has
  // a Hive-Engine pool (#354). A card on the yield farming page, one line in the wallet.
  export const SBI_URL = 'https://www.hivesbi.com/'
  export const POOLS_URL = 'https://tribaldex.com/dieselpools/'

  export default {
    name: 'SbiHighlight',
    props: {
      compact: { type: Boolean, default: false }
    },
    data () {
      return { SBI_URL, POOLS_URL }
    }
  }
</script>

<style scoped>
  .sbi-card { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; background: #fff; border: 1px solid #f0e6e9; border-radius: 14px; padding: 20px; margin: 24px 0; text-align: left; }
  .sbi-card__h { font-size: 1.1rem; font-weight: 800; color: #1f2430; margin: 0 0 8px; }
  .sbi-card__h i { color: #e31337; margin-right: 6px; }
  .sbi-card__p { font-size: 0.95rem; color: #4b5563; line-height: 1.55; margin: 0 0 10px; }
  .sbi-card__link { font-weight: 700; color: #e31337; }
  .sbi-card__link i { font-size: 0.75em; margin-left: 3px; }
  .sbi-line { font-size: 0.85rem; color: #4b5563; background: #faf7f8; border-radius: 8px; padding: 8px 12px; margin: 0 0 10px; }
  .sbi-line i { color: #e31337; margin-right: 4px; }
  .sbi-line a { font-weight: 700; color: #e31337; }
  @media (max-width: 767px) { .sbi-card { grid-template-columns: 1fr; } }
</style>
