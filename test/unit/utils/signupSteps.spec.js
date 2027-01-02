describe('signup steps', () => {
  const realFetch = global.fetch
  let countStep, stopStep
  beforeEach(() => {
    jest.resetModules()
    ;({ countStep, stopStep } = require('@/utils/signupSteps'))
    global.fetch = jest.fn().mockResolvedValue({})
  })
  afterEach(() => { global.fetch = realFetch })

  test('sends only the code and the step, once per page load, without a CORS preflight', () => {
    countStep('hs_ads', 'form')
    countStep('hs_ads', 'form')
    countStep('hs_ads', 'name')
    expect(global.fetch).toHaveBeenCalledTimes(2)
    expect(global.fetch.mock.calls[0]).toEqual([process.env.actiAppUrl + 'app/signupStep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'code=hs_ads&step=form',
      keepalive: true,
      signal: expect.any(AbortSignal)
    }])
  })

  test('sends nothing without a campaign code', () => {
    countStep('', 'form')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('a failed or refused send never surfaces', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'))
    expect(() => countStep('hs_ads', 'form')).not.toThrow()
    global.fetch = jest.fn(() => { throw new Error('blocked') })
    expect(() => countStep('hs_ads', 'name')).not.toThrow()
    await new Promise(resolve => setTimeout(resolve))
  })

  test('a request nobody answers is given up after 3 seconds', () => {
    jest.useFakeTimers()
    try {
      global.fetch = jest.fn(() => new Promise(() => {}))
      countStep('hs_ads', 'form')
      const { signal } = global.fetch.mock.calls[0][1]
      jest.advanceTimersByTime(2999)
      expect(signal.aborted).toBe(false)
      jest.advanceTimersByTime(1)
      expect(signal.aborted).toBe(true)
    } finally {
      jest.useRealTimers()
    }
  })

  test('refusals are grouped by what stopped the visitor', () => {
    expect(['username_taken', 'captcha_failed', 'promo_daily_limit', 'server_error'].map(stopStep))
      .toEqual(['stop_details', 'stop_captcha', 'stop_limit', 'stop_other'])
  })
})
