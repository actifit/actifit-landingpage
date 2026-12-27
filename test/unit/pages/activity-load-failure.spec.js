import ActivityPage from '~/pages/activity/index.vue'

// When the reports cannot be loaded (chain or API down), the page must stop its
// spinners instead of spinning forever or throwing out of mounted().
function makeCtx (fetchReports) {
  return {
    loading: true,
    loadingMore: false,
    user: null,
    fetchUserData: jest.fn(),
    loadReports: ActivityPage.methods.loadReports,
    $store: {
      commit: jest.fn(),
      dispatch: jest.fn(action => (action === 'fetchReports' ? fetchReports() : Promise.resolve()))
    }
  }
}

describe('pages/activity when reports fail to load', () => {
  let errorSpy
  beforeEach(() => { errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => errorSpy.mockRestore())

  it('mounted() clears the loading indicator and does not throw', async () => {
    const ctx = makeCtx(() => Promise.reject(new Error('RPC unavailable')))
    await expect(ActivityPage.mounted.call(ctx)).resolves.toBeUndefined()
    expect(ctx.loading).toBe(false)
    expect(errorSpy).toHaveBeenCalled()
  })

  it('loadMore() clears its spinner and does not throw', async () => {
    const ctx = makeCtx(() => Promise.reject(new Error('RPC unavailable')))
    await expect(ActivityPage.methods.loadMore.call(ctx)).resolves.toBeUndefined()
    expect(ctx.loadingMore).toBe(false)
  })

  it('mounted() waits for the reports before clearing the loading indicator', async () => {
    let finish
    const ctx = makeCtx(() => new Promise(resolve => { finish = resolve }))
    const done = ActivityPage.mounted.call(ctx)
    await Promise.resolve()
    expect(ctx.loading).toBe(true)
    finish()
    await done
    expect(ctx.loading).toBe(false)
  })
})

describe('pages/activity template', () => {
  const { shallowMount, createLocalVue } = require('@vue/test-utils')
  const Vuex = require('vuex')
  const localVue = createLocalVue()
  localVue.use(Vuex)

  function mountWith ({ reports = [], fetchReports = () => Promise.resolve() } = {}) {
    const fetchReportsAction = jest.fn(() => fetchReports())
    const store = new Vuex.Store({
      getters: { reports: () => reports, moreReportsAvailable: () => false, activeReport: () => null },
      mutations: { setReports () {}, setMoreReportsAvailable () {}, setBchain () {} },
      actions: { fetchReports: fetchReportsAction },
      modules: { steemconnect: { namespaced: true, getters: { user: () => null }, actions: { login () {} } } }
    })
    const wrapper = shallowMount(ActivityPage, { localVue, store, mocks: { $t: k => k }, stubs: { 'client-only': true } })
    return { wrapper, fetchReportsAction }
  }
  const flush = () => new Promise(resolve => setTimeout(resolve, 0))

  let errorSpy
  beforeEach(() => { errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => errorSpy.mockRestore())

  it('shows the spinner while the first load runs, not the failure message', () => {
    const { wrapper } = mountWith({ fetchReports: () => new Promise(() => {}) })
    expect(wrapper.find('.fa-spinner.fa-3x').exists()).toBe(true)
    expect(wrapper.find('.activity-load-failed').exists()).toBe(false)
  })

  it('when nothing loaded, shows the message and a retry instead of spinning forever', async () => {
    const { wrapper, fetchReportsAction } = mountWith({ fetchReports: () => Promise.reject(new Error('RPC unavailable')) })
    await flush()
    expect(wrapper.find('.fa-spinner.fa-3x').exists()).toBe(false)
    const failed = wrapper.find('.activity-load-failed')
    expect(failed.exists()).toBe(true)
    expect(failed.text()).toContain('Activity_Load_Failed')

    expect(fetchReportsAction).toHaveBeenCalledTimes(1)
    await failed.find('button').trigger('click')
    expect(fetchReportsAction).toHaveBeenCalledTimes(2)
  })

  it('shows neither the spinner nor the message once reports are there', async () => {
    const { wrapper } = mountWith({ reports: [{ author: 'alice', permlink: 'p1' }] })
    await flush()
    expect(wrapper.find('.fa-spinner.fa-3x').exists()).toBe(false)
    expect(wrapper.find('.activity-load-failed').exists()).toBe(false)
  })
})
