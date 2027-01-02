import { saveText, isInAppBrowser } from '@/utils/saveText'

const CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const FACEBOOK = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]'
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0'

describe('saveText', () => {
  let ua, clicks, saved
  const setClipboard = (writeText) => Object.defineProperty(navigator, 'clipboard', { value: writeText && { writeText }, configurable: true })
  beforeEach(() => {
    ua = jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(CHROME)
    saved = { create: URL.createObjectURL, revoke: URL.revokeObjectURL, exec: document.execCommand }
    URL.createObjectURL = jest.fn(() => 'blob:x')
    URL.revokeObjectURL = jest.fn()
    clicks = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => {
    ua.mockRestore()
    clicks.mockRestore()
    URL.createObjectURL = saved.create
    URL.revokeObjectURL = saved.revoke
    document.execCommand = saved.exec
    delete navigator.clipboard
  })

  test('knows the browsers inside other apps', () => {
    expect([CHROME, SAFARI, FACEBOOK, INSTAGRAM].map(isInAppBrowser)).toEqual([false, false, true, true])
  })

  test('a normal browser downloads a file', async () => {
    await expect(saveText('secret', 'k.txt')).resolves.toBe('file')
    expect(clicks).toHaveBeenCalledTimes(1)
  })

  test('inside an app, where downloads vanish, it copies instead', async () => {
    ua.mockReturnValue(FACEBOOK)
    const write = jest.fn().mockResolvedValue()
    setClipboard(write)
    await expect(saveText('secret', 'k.txt')).resolves.toBe('copied')
    expect(write).toHaveBeenCalledWith('secret')
    expect(clicks).not.toHaveBeenCalled()
  })

  test('without clipboard access it copies the older way, and leaves nothing on the page', async () => {
    ua.mockReturnValue(INSTAGRAM)
    setClipboard(jest.fn().mockRejectedValue(new Error('denied')))
    document.execCommand = jest.fn(() => true)
    await expect(saveText('secret', 'k.txt')).resolves.toBe('copied')
    expect(document.querySelector('textarea')).toBeNull()
  })

  test('a clipboard that never answers does not hold the button up', async () => {
    jest.useFakeTimers()
    try {
      ua.mockReturnValue(INSTAGRAM)
      setClipboard(jest.fn(() => new Promise(() => {})))
      document.execCommand = jest.fn(() => true)
      const done = saveText('secret', 'k.txt')
      jest.advanceTimersByTime(2000)
      await expect(done).resolves.toBe('copied')
    } finally {
      jest.useRealTimers()
    }
  })

  test('when nothing works the page is told to show the text', async () => {
    ua.mockReturnValue(INSTAGRAM)
    setClipboard(undefined)
    document.execCommand = jest.fn(() => false)
    await expect(saveText('secret', 'k.txt')).resolves.toBe('manual')
    ua.mockReturnValue(CHROME)
    URL.createObjectURL = jest.fn(() => { throw new Error('no blobs') })
    await expect(saveText('secret', 'k.txt')).resolves.toBe('manual')
  })
})
