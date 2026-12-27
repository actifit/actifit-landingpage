import ActivityPage from '~/pages/activity/index.vue'

// When the reports cannot be loaded (chain or API down), the page must stop its
// spinners instead of spinning forever or throwing out of mounted().
function makeCtx (fetchReports) {
  return {
    loading: true,
    loadingMore: false,
    user: null,
    fetchUserData: jest.fn(),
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
