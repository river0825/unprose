// What a key does in the reply box of a card on the board (flow/ReplyBox.tsx; docs/canvas.md "Text not sent yet").
// Nothing but sending sends: every other key, and every other way out of the box, leaves the text where it is.
export interface ReplyKey {
  key: string
  shiftKey?: boolean
  metaKey?: boolean
  ctrlKey?: boolean
  /** the key is held down */
  repeat?: boolean
  isComposing?: boolean
  keyCode?: number
}

/**
 * - `send`: Enter, and ⌘/Ctrl+Enter as in the panel's Chat;
 * - `leave`: Escape;
 * - `nothing`: Enter still held down from the last one;
 * - `type`: the box's own — a new line (Shift+Enter; also Enter on `touch`, where Shift+Enter is hard to press), and
 *   Enter or Escape that belong to an input method choosing a word (Safari: keyCode 229, after `isComposing` is over).
 */
export function replyKey(e: ReplyKey, touch: boolean): 'send' | 'leave' | 'nothing' | 'type' {
  if (e.isComposing || e.keyCode === 229) return 'type'
  if (e.key === 'Escape') return 'leave'
  if (e.key !== 'Enter') return 'type'
  if (!e.metaKey && !e.ctrlKey && (e.shiftKey || touch)) return 'type'
  return e.repeat ? 'nothing' : 'send'
}
