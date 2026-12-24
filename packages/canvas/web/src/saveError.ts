// Why something the person did did not reach the canvas, in words they can act on (Q1113). Pure.

/** `offline`: the request never got an answer; `readOnly`: the canvas refused it for this person; else its message. */
export type Why = 'offline' | 'readOnly' | { message: string }

/** What came of sending something said (a comment, a reply, an edit of one). */
export type Sent = { ok: true } | { ok: false; why: Why }

/** A fetch that never got an answer: the browsers say it each their own way. */
export function isOffline(e: unknown): boolean {
  if (e instanceof TypeError) return true
  const m = e instanceof Error ? e.message : String(e)
  return /load failed|failed to fetch|networkerror|network error|network connection was lost|offline/i.test(m)
}

export function whyNot(e: unknown): Why {
  if (isOffline(e)) return 'offline'
  const m = e instanceof Error ? e.message : String(e)
  if (/^403\b/.test(m)) return 'readOnly'
  return { message: m.replace(/^\d{3}\s*/, '').trim() || m }
}

/** Under the field it was typed in: the text is still there. */
export function notSent(why: Why): string {
  if (why === 'offline') return "Not sent — you're offline. Your text is kept here."
  if (why === 'readOnly') return 'Not sent — you have read-only access to this board.'
  return `Not sent: ${why.message}. Your text is kept here.`
}

/** Under the field once the page is back online: nothing goes by itself, only a press sends. */
export const readyToSend = (button: string): string => `Back online — press ${button} to send.`
export const readyToSave = 'Back online — press Save to save it.'

/** The end of a sentence about something that did not happen (a resolve, a rename). */
export function because(why: Why): string {
  if (why === 'offline') return "You're offline. Check your connection and try again."
  if (why === 'readOnly') return 'You have read-only access to this board.'
  return why.message
}
