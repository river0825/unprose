// Copying text for the person: the async clipboard where the page may use it (https, localhost), else the old copy
// command — a canvas reached over plain http on the local network has no async clipboard.

/** Write text to the clipboard; falls back to the copy command where the async API is missing or refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  return copyByCommand(text)
}

/**
 * Answers the command's own `copy` event with the text, so nothing on the page is selected or focused. Not a hidden
 * textarea: selecting one while text on the page is selected stops Safari on iPhone from showing the next selection
 * (CopyBlocked's).
 */
function copyByCommand(text: string): boolean {
  let copied = false
  const allow = (e: Event) => e.preventDefault() // Safari runs the command without a selection only if this is prevented
  const put = (e: ClipboardEvent) => {
    if (!e.clipboardData) return
    e.preventDefault()
    e.stopImmediatePropagation()
    e.clipboardData.setData('text/plain', text)
    copied = true
  }
  document.addEventListener('beforecopy', allow, true)
  document.addEventListener('copy', put, true)
  try {
    document.execCommand('copy') // its answer is not used: Safari says false here even when the text was copied
  } catch {
    /* refused */
  } finally {
    document.removeEventListener('beforecopy', allow, true)
    document.removeEventListener('copy', put, true)
  }
  return copied
}
