// Jumps by a link in a text, kept in the browser's own history so its Back button returns to the text instead of
// leaving the board. Each jump is one entry; the entry it left holds the view and the selection to come back to.
// This half is pure; useLinkJumps.ts ties it to the page.
import type { Viewport } from '@xyflow/react'

/** Where the person was when they pressed the link. */
export interface JumpFrom {
  board: string
  view: Viewport
  selected: string[]
  /** the item whose text holds the link, and its name then */
  source?: string
  name?: string
  /** the link's address, to give the focus back to it after a jump by keyboard */
  link?: string
}

/** What an entry was opened for: the link followed, how many jumps deep, and what Back returns to. */
export interface JumpTo {
  board: string
  href: string
  depth: number
  back?: string
}

export interface JumpState {
  awdFrom?: JumpFrom
  awdTo?: JumpTo
}

/** The jumps of this board in a history entry; anything else in there is somebody else's. */
export function jumpState(state: unknown, board: string): JumpState {
  const s = (state && typeof state === 'object' ? state : {}) as JumpState
  return {
    ...(s.awdFrom?.board === board ? { awdFrom: s.awdFrom } : {}),
    ...(s.awdTo?.board === board && s.awdTo.depth > 0 ? { awdTo: s.awdTo } : {}),
  }
}

/** The address after a jump: the target instead of the old one, everything else (?run=…) as it was. */
export function jumpUrl(now: string, target: string): string {
  const [url, to] = [new URL(now), new URL(target)]
  for (const k of ['focus', 'frame']) {
    url.searchParams.delete(k)
    const v = to.searchParams.get(k)
    if (v !== null) url.searchParams.set(k, v)
  }
  return url.pathname + url.search + url.hash
}

/** A link in a text that leads nowhere, by the words the person pressed; `missingText` is for an address, which has none. */
export const deadLinkText = (label: string) => `“${label}” points to something that is not on this board. It may have been removed or renamed.`
export const missingText = (ref: string) => `“${ref}” is not on this board. It may have been removed or renamed.`
/** how long the page says so (ms): two sentences to read */
export const MISSING_MS = 7000
