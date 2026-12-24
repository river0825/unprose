// Text typed but not sent yet (docs/canvas.md → "Text not sent yet"). Each draft belongs to what it is about — an
// element's comment, the chat about a selection, a reply in one chat — and not to the field on screen: the panel shows
// one field for whatever is selected, and unmounts it on another tab. Kept for this browser tab (sessionStorage), so a
// phone that drops the page in the background does not lose it; without storage it lives as long as the page.
import { useCallback, useSyncExternalStore } from 'react'

export type DraftKind = 'comment' | 'chat' | 'reply' | 'note' | 'edit'

/** What a draft is about. Several elements are the same subject in any order; none = the whole board. */
export const draftKey = (boardId: string, kind: DraftKind, about: string | readonly string[]): string =>
  `unprose.draft.${JSON.stringify([boardId, kind, ...(typeof about === 'string' ? [about] : [...about].sort())])}`

export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export class Drafts {
  private readonly texts = new Map<string, string>()
  private readonly listeners = new Set<() => void>()
  constructor(private readonly storage: () => DraftStorage | undefined) {}

  get(key: string): string {
    const known = this.texts.get(key)
    if (known !== undefined) return known
    let text = ''
    try {
      text = this.storage()?.getItem(key) ?? ''
    } catch {
      /* storage is blocked: only this page's own drafts */
    }
    this.texts.set(key, text)
    return text
  }

  /** An empty text is no draft. */
  set(key: string, text: string): void {
    this.texts.set(key, text)
    try {
      if (text) this.storage()?.setItem(key, text)
      else this.storage()?.removeItem(key)
    } catch {
      /* full or blocked: kept in memory */
    }
    for (const changed of this.listeners) changed()
  }

  subscribe = (changed: () => void): (() => void) => {
    this.listeners.add(changed)
    return () => void this.listeners.delete(changed)
  }
}

const drafts = new Drafts(() => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage))

/** The text as it is now, for a handler that must not act on the text of the last render. */
export const draftNow = (boardId: string, kind: DraftKind, about: string | readonly string[]): string => drafts.get(draftKey(boardId, kind, about))

/** Put a text back as the draft, e.g. when a discard is undone. */
export const setDraftText = (boardId: string, kind: DraftKind, about: string | readonly string[], text: string): void => drafts.set(draftKey(boardId, kind, about), text)

/** `sent` went out some other way than from its field: forget it, unless more was typed meanwhile. */
export const dropDraft = (boardId: string, kind: DraftKind, about: string | readonly string[], sent: string): void => {
  const key = draftKey(boardId, kind, about)
  if (drafts.get(key).trim() === sent.trim()) drafts.set(key, '')
}

/** Sends the draft as it is now and empties the field; text that did not go through is put back, unless more was typed. */
export const sendDraft = (boardId: string, kind: DraftKind, about: string | readonly string[], send: (text: string) => Promise<boolean> | void): void => {
  const key = draftKey(boardId, kind, about)
  const text = drafts.get(key).trim()
  if (!text) return
  drafts.set(key, '')
  void Promise.resolve(send(text)).then((sent) => {
    if (sent === false && !drafts.get(key)) drafts.set(key, text)
  })
}

/** useState('') for a field whose text belongs to `about`: another subject shows its own text, and '' forgets it. */
export function useDraft(boardId: string, kind: DraftKind, about: string | readonly string[]): [string, (text: string) => void] {
  const key = draftKey(boardId, kind, about)
  const text = useSyncExternalStore(drafts.subscribe, () => drafts.get(key))
  const setText = useCallback((next: string) => drafts.set(key, next), [key])
  return [text, setText]
}

/** Which of these texts are typed and not sent, as one string: it changes when one is typed, sent or emptied. */
export function useDrafted(boardId: string, kind: DraftKind, abouts: readonly string[]): string {
  return useSyncExternalStore(drafts.subscribe, () => JSON.stringify(abouts.filter((a) => drafts.get(draftKey(boardId, kind, a)).trim())))
}

/** Is any of these texts typed and not sent? `differs`: the text each one starts from, which is no draft (an edit). */
export function useAnyDraft(boardId: string, kind: DraftKind, abouts: readonly string[], differs?: (about: string) => string): boolean {
  return useSyncExternalStore(drafts.subscribe, () =>
    abouts.some((a) => {
      const t = drafts.get(draftKey(boardId, kind, a))
      return Boolean(t.trim()) && (!differs || t !== differs(a))
    }),
  )
}
