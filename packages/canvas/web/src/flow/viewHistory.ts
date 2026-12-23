// Where the view was before a jump. A link in the panel, "take me there", ⌘K or a deep link moves the viewport
// somewhere else; ⌥← brings it back to where it was, ⌥→ forward again — like a browser. Only jumps are
// recorded (a wheel or a drag is not a place anyone wants to return to), and a jump that lands where the view
// already is does not push a duplicate. This half is pure; useViewHistory.ts ties it to React Flow.
import type { Viewport } from '@xyflow/react'

/** `link`: left (or come back from) by a link in a text — that step is also one in the browser's history (linkJump.ts). */
export type Place = Viewport & { link?: true }

export interface ViewHistory {
  /** the places the view came from, oldest first */
  back: Place[]
  /** the places ⌥← left, nearest first */
  forward: Place[]
}

export const VIEW_HISTORY_MAX = 20

export const emptyHistory = (): ViewHistory => ({ back: [], forward: [] })

export function sameView(a: Viewport, b: Viewport): boolean {
  return Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.zoom - b.zoom) < 0.001
}

const via = (from: Viewport, step: Place): Place => (step.link ? { ...from, link: true } : from)

/** Before a jump: remember where the view is now; a new jump forgets any forward places. */
export function pushView(h: ViewHistory, from: Place): ViewHistory {
  const last = h.back[h.back.length - 1]
  // a link's step is always its own: the browser's history has one entry for each
  if (last && sameView(last, from) && !from.link) return h.forward.length ? { back: h.back, forward: [] } : h
  return { back: [...h.back, from].slice(-VIEW_HISTORY_MAX), forward: [] }
}

/** ⌥←: the place to go back to, and the history after going there (the current view goes forward). */
export function goBack(h: ViewHistory, from: Viewport): { to: Place; next: ViewHistory } | null {
  const to = h.back[h.back.length - 1]
  if (!to) return null
  return { to, next: { back: h.back.slice(0, -1), forward: [via(from, to), ...h.forward].slice(0, VIEW_HISTORY_MAX) } }
}

/** ⌥→: the place ⌥← came from. */
export function goForward(h: ViewHistory, from: Viewport): { to: Place; next: ViewHistory } | null {
  const to = h.forward[0]
  if (!to) return null
  return { to, next: { back: [...h.back, via(from, to)].slice(-VIEW_HISTORY_MAX), forward: h.forward.slice(1) } }
}

/**
 * The browser went back over a link's jump (or forward over it again): the history as if ⌥← (⌥→) had been pressed until
 * that step was taken, jumps made since in other ways included. As it is when that step is no longer remembered.
 */
export function overLink(h: ViewHistory, from: Viewport, dir: 'back' | 'forward'): ViewHistory {
  if (!h[dir].some((p) => p.link)) return h
  const go = dir === 'back' ? goBack : goForward
  for (let [cur, at]: [ViewHistory, Viewport] = [h, from]; ; ) {
    const r = go(cur, at)!
    if (r.to.link) return r.next
    ;[cur, at] = [r.next, r.to]
  }
}
