// Copying text for the person: the async clipboard where the page may use it (https, localhost), else a hidden
// textarea and the old copy command — a canvas reached over plain http on the local network has no async clipboard.

/** Write text to the clipboard; falls back to a hidden textarea where the async API is missing (plain http). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  const focused = document.activeElement
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    return ok
  } catch {
    return false
  }
}
