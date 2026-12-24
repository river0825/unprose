// The domain stories a viewer can play and the highlight legends that can be tapped, on a phone (docs/canvas.md "On a
// phone"). Pure: the board (or rectangles on the screen) in.
import type { Board, Item } from '../../../src/model'
import { isHiddenFrame } from '../../../src/hidden'
import { diagramOf } from '../diagrams/frame'
import { isHighlightLegend } from '../diagrams/highlightMembers'

export interface Story {
  id: string
  title: string
  /** its file gives it highlights, so it has a legend */
  highlights: boolean
}

/** The domain stories that are drawn (not in a hidden frame), top to bottom, two of one title told apart: "Returns (2)". */
export function storiesOf(board: Board): Story[] {
  const items = Object.values(board.items)
  const hidden = (it: Item | undefined): boolean => !!it && (isHiddenFrame(it) || hidden(board.items[it.parent ?? '']))
  const legends = new Set(items.filter(isHighlightLegend).map((it) => it.parent))
  const seen = new Map<string, number>()
  return items
    .filter((it) => {
      const d = diagramOf(board, it)
      return d?.kind === 'domain-story' && d.frame?.id === it.id && !hidden(it)
    })
    .sort((a, b) => a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : 1))
    .map((it) => {
      const name = (it.text ?? '').trim() || 'Domain story'
      const n = (seen.get(name) ?? 0) + 1
      seen.set(name, n)
      return { id: it.id, title: n > 1 ? `${name} (${n})` : name, highlights: legends.has(it.id) }
    })
}

export interface ScreenRect { left: number; top: number; right: number; bottom: number }

/** How far beside a legend (px) a finger still means it: zoomed out it is some 10 px high. */
export const LEGEND_REACH = 22

/** The legend a tap at `x`, `y` means: the nearest one within reach. */
export function legendAt(legends: Array<{ id: string; rect: ScreenRect }>, x: number, y: number): string | undefined {
  let best: { id: string; far: number } | undefined
  for (const { id, rect: r } of legends) {
    const dx = Math.max(r.left - x, 0, x - r.right)
    const dy = Math.max(r.top - y, 0, y - r.bottom)
    if (dx > LEGEND_REACH || dy > LEGEND_REACH) continue
    const far = Math.hypot(dx, dy)
    if (!best || far < best.far) best = { id, far }
  }
  return best?.id
}
