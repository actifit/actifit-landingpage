<template>
  <div class="py-5 px-2">
    <!-- header -->
    <div class="pb-md-4 text-center">
      <img src="/img/icon.png" alt="Actifit" />
      <h1 class="mt-3 text-brand title h3">Actifit</h1>
      <h5 class="font-italic text-brand slogan">It Pays to be Fit</h5>
    </div>

    <h5 class="pt-4 text-center">You will be redirected in a moment...</h5>

    <!-- show spinner until we get redirected -->
    <div class="text-center mt-4">
      <i class="fas fa-spinner fa-spin fa-2x"></i>
    </div>
  </div>
</template>

<script>
  export default {
    head () {
      return {
        title: 'Auth - Actifit.io',
        meta: [
          { name: 'robots', content: 'noindex, nofollow' }
        ]
      }
    },
    // Nothing signs in through this address any more. Old links go to the login page; replace, so that
    // Back does not return here.
    mounted () {
      this.$router.replace('/login')
    }
  }
</script>
