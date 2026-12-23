// What is typed in a thread's reply box and not sent. The box sends when it loses the focus, and pressing Resolve takes
// the focus from it: the reply would go on its own and reopen the thread. So the press holds it, and Resolve sends both.
interface Box {
  draft: string
  heldUntil: number
}
const boxes = new Map<string, Box>()

/** iPhone Safari takes the focus away only after the finger is up, some 0.4 s after the press. */
const HOLD = 1500

export function noteDraft(rootId: string, draft: string) {
  if (draft) boxes.set(rootId, { heldUntil: 0, ...boxes.get(rootId), draft })
  else boxes.delete(rootId)
}
export const draftOf = (rootId: string): string => boxes.get(rootId)?.draft.trim() ?? ''
export function holdDraft(rootId: string, now = Date.now()) {
  const b = boxes.get(rootId)
  if (b) b.heldUntil = now + HOLD
}
export const isHeld = (rootId: string, now = Date.now()): boolean => (boxes.get(rootId)?.heldUntil ?? 0) > now
