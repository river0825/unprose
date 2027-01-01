// What the side panel says about a structure diagram's items (docs/diagrams.md "structure"): who a card sends to and gets
// from, what opens a diagram, how old a fact is.
import type { Board, Item } from '../../../src/model'
import type { StructureLinkKind, StructureLabelKey } from '../../../src/diagrams/structure'
import { STRUCTURE_LABELS } from '../../../src/diagrams/structure'
import type { StructureData } from '../../../src/structureCard'
import { structureOf } from '../../../src/structureWires'

export type StructurePart<K extends StructureData['part']> = Extract<StructureData, { part: K }>

export interface LineRow {
  id: string
  kind: StructureLinkKind
  label: string
  other: Item
}

const labelOf = (it: Item) => (it.label ?? it.text ?? '').trim()

/** The lines of a card, by direction, in the file's order. A both-way link is one row in each. */
export function linesOf(board: Pick<Board, 'items'>, item: Item): { to: LineRow[]; from: LineRow[] } {
  const out = { to: [] as LineRow[], from: [] as LineRow[] }
  for (const line of Object.values(board.items)) {
    const s = line.type === 'arrow' ? structureOf(line) : undefined
    if (s?.part !== 'link') continue
    const way = line.from === item.id ? 'to' : line.to === item.id ? 'from' : undefined
    const other = way && board.items[(way === 'to' ? line.to : line.from) ?? '']
    if (way && other) out[way].push({ id: line.id, kind: s.kind, label: labelOf(line), other })
  }
  return out
}

/** A card and the cards it is directly connected to, each once: what a phone shows above the panel. */
export function withNeighbours(board: Pick<Board, 'items'>, id: string): string[] {
  const it = board.items[id]
  if (!it) return []
  const { to, from } = linesOf(board, it)
  return [...new Set([id, ...[...to, ...from].map((r) => r.other.id)])]
}

/** The cards of a structure diagram, as drawn: top to bottom, left to right. */
export function cardsOf(board: Pick<Board, 'items'>, key: string): Item[] {
  return Object.values(board.items)
    .filter((it) => {
      const s = structureOf(it)
      return s?.part === 'node' && s.of === key
    })
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

/** The cards on this board that open the diagram with this key. */
export function openedFrom(board: Pick<Board, 'items'>, key: string): Item[] {
  return Object.values(board.items).filter((it) => {
    const s = structureOf(it)
    return s?.part === 'node' && s.node.opens === key
  })
}

/** The groups a card sits in, outermost first. */
export function groupsOf(board: Pick<Board, 'items'>, item: Item): Item[] {
  const out: Item[] = []
  for (let p = item.parent ? board.items[item.parent] : undefined; p && structureOf(p)?.part === 'group' && !out.includes(p); p = p.parent ? board.items[p.parent] : undefined) out.unshift(p)
  return out
}

/** The file's own word for a kind, a limit or a date, else the built-in one. */
export const wordOf = (s: { words?: Partial<Record<StructureLabelKey, string>> } | undefined, k: StructureLabelKey): string => s?.words?.[k] ?? STRUCTURE_LABELS[k]

/** "12 days ago" for a date (YYYY-MM-DD), counted in the reader's own days; undefined when it is not a past date. */
export function daysAgo(date: string, now = new Date()): string | undefined {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date)
  if (!m) return undefined
  const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86_400_000)
  return days < 0 ? undefined : days === 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`
}
