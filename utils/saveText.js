// The browsers inside other apps (Facebook, Instagram, TikTok…) drop file downloads without a word.
const IN_APP_RE = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter for|Line\/|; wv\)/i

export function isInAppBrowser (ua = navigator.userAgent) {
  return IN_APP_RE.test(ua)
}

export function downloadText (text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const CLIPBOARD_TIMEOUT_MS = 2000

/** Resolves true once the text is on the clipboard. */
export async function copyText (text) {
  let timer
  try {
    // some in-app browsers never answer
    await Promise.race([
      navigator.clipboard.writeText(text),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('timeout')), CLIPBOARD_TIMEOUT_MS) })
    ])
    return true
  } catch (e) { /* not allowed here: the older way below */ } finally {
    clearTimeout(timer)
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  try {
    area.select()
    area.setSelectionRange(0, text.length)
    return document.execCommand('copy') === true
  } catch (e) {
    return false
  } finally {
    document.body.removeChild(area)
  }
}

/**
 * Saves text the way this browser can: a file, or the clipboard inside another app.
 * Resolves 'file' (asked for: a browser can still drop it silently), 'copied', or 'manual' when neither works and the page must show the text.
 */
export async function saveText (text, filename) {
  if (!isInAppBrowser()) {
    try {
      downloadText(text, filename)
      return 'file'
    } catch (e) { /* no downloads here: copy instead */ }
  }
  return (await copyText(text)) ? 'copied' : 'manual'
}
