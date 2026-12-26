// What a phone says over the board about the structure on the screen (components/StructureHint.tsx).
import type { Board, Item } from '../../../src/model'
import { structureOf } from '../../../src/structureWires'
import { diagramOf } from './frame'

export interface Shown {
  id: string
  left: number
  top: number
  width: number
  height: number
}

/** The frame of the structure whose cards take most of the screen (`shown`: boxes in screen px); '' when none is on it. */
export function structureOnScreen(items: Record<string, Item>, shown: Iterable<Shown>, screen: { width: number; height: number }): string {
  const area = new Map<string, number>()
  for (const s of shown) {
    if (structureOf(items[s.id])?.part !== 'node') continue
    const w = Math.min(s.left + s.width, screen.width) - Math.max(s.left, 0)
    const h = Math.min(s.top + s.height, screen.height) - Math.max(s.top, 0)
    if (w <= 0 || h <= 0) continue
    const frame = diagramOf({ kind: 'freeform', items } as Board, items[s.id])?.frame?.id
    if (frame) area.set(frame, (area.get(frame) ?? 0) + w * h)
  }
  return [...area].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

/** Undefined when there is nothing to say. `unread`: the board has no copy of the file, so nothing was checked. */
export function noticeOf(findings: number, unread: boolean): string | undefined {
  if (findings) return `${findings} ${findings === 1 ? 'problem' : 'problems'} in this diagram`
  return unread ? 'Not checked: no file' : undefined
}
