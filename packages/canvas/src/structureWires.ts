// The lines of the structure diagrams on a board (docs/diagrams.md "structure"), routed for where their cards are now
// (structureRoute.ts). planWires asks here, so the page, the snapshot and the layout check draw the same lines. Pure.
import { isLabelObstacle, type PlacedLabel, type Pt } from './edgeLabel.js'
import type { Board, Item } from './model.js'
import { shownText } from './boardLink.js'
import { groupTitleBox, trimmed, type StructureData } from './structureCard.js'
import { routeStructure, structurePath, type RouteInput, type RouteResult } from './structureRoute.js'

export function structureOf(it: Pick<Item, 'data'> | undefined): StructureData | undefined {
  const s = it?.data?.structure as StructureData | undefined
  return s && typeof s === 'object' && typeof s.part === 'string' ? s : undefined
}
/** A line of a structure diagram, between two cards of it. */
export function isStructureLink(b: Pick<Board, 'items'>, it: Item): boolean {
  return it.type === 'arrow' && structureOf(it)?.part === 'link' && structureOf(b.items[it.from ?? ''])?.part === 'node' && structureOf(b.items[it.to ?? ''])?.part === 'node'
}

/** What the router is given for one structure diagram (the first on the board when no key is said). `folded`: lines the person folded, as drawn. */
export function structureInput(b: Pick<Board, 'items'>, key?: string, folded: Map<string, Pt[]> = new Map()): RouteInput | undefined {
  const all = Object.values(b.items).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
  const of = key ?? all.map(structureOf).find((s) => s?.part === 'node')?.of
  if (!of) return undefined
  const mine = all.filter((it) => structureOf(it)?.of === of)
  const box = (it: Item) => ({ id: it.id, x: it.x, y: it.y, w: it.w, h: it.h })
  const nodes = mine.filter((it) => structureOf(it)?.part === 'node').map(box)
  const groups = mine.flatMap((it) => {
    const s = structureOf(it)
    return s?.part === 'group' ? [{ ...box(it), ...(it.text ? { title: groupTitleBox(it) } : {}), members: s.members }] : []
  })
  const links = mine
    .filter((it) => isStructureLink(b, it) && !folded.has(it.id))
    .map((it) => {
      const s = structureOf(it) as Extract<StructureData, { part: 'link' }>
      return { id: it.id, from: it.from!, to: it.to!, kind: s.kind, label: shownText(it.label ?? it.text ?? '').trim(), ...(s.pair ? { pair: s.pair } : {}), ...(s.other ? { other: s.other } : {}) }
    })
    // a both-way link whose other half was folded or deleted is a line like any other
    .map((l, _i, list) => (l.other && !list.some((o) => o.id === l.other) ? { ...l, pair: undefined, other: undefined } : l))
  const near = [...nodes, ...groups]
  const [x0, y0] = [Math.min(...near.map((n) => n.x)) - 240, Math.min(...near.map((n) => n.y)) - 240]
  const [x1, y1] = [Math.max(...near.map((n) => n.x + n.w)) + 240, Math.max(...near.map((n) => n.y + n.h)) + 240]
  const blocks = all.filter((it) => !(structureOf(it)?.of === of && structureOf(it)?.part !== 'legend') && isLabelObstacle(it) && it.x < x1 && it.x + it.w > x0 && it.y < y1 && it.y + it.h > y0).map(({ x, y, w, h }) => ({ x, y, w, h }))
  const fixed = [...folded].filter(([id]) => structureOf(b.items[id])?.of === of).map(([, pts]) => pts)
  return { nodes, groups, links, ...(fixed.length ? { fixed } : {}), ...(blocks.length ? { blocks } : {}) }
}

// the last few diagrams routed: a board is planned again on every change, most of which move nothing here
const memo = new Map<string, RouteResult>()
export function routed(input: RouteInput): RouteResult {
  const key = JSON.stringify(input)
  const was = memo.get(key)
  const now = was ?? routeStructure(input)
  memo.delete(key)
  memo.set(key, now)
  if (memo.size > 12) memo.delete(memo.keys().next().value!)
  return now
}

export interface StructureWire { d: string; points: Pt[]; label?: PlacedLabel }
/** Every structure line on the board but the folded ones, by arrow id. */
export function structureWires(b: Pick<Board, 'items'>, folded: Map<string, Pt[]>): Map<string, StructureWire> {
  const out = new Map<string, StructureWire>()
  const keys = new Set(Object.values(b.items).filter((it) => isStructureLink(b, it)).map((it) => structureOf(it)!.of))
  for (const key of keys) {
    const input = structureInput(b, key, folded)!
    const res = routed(input)
    for (const l of input.links) {
      const r = res.links.get(l.id)
      if (!r) continue
      out.set(l.id, {
        d: structurePath(trimmed(r.points, l.kind), r.gaps),
        points: r.points,
        ...(r.label ? { label: { mode: 'full', x: r.label.x, y: r.label.y, w: r.label.w, h: r.label.h, lines: r.label.lines, text: l.label, font: 12 } } : {}),
      })
    }
  }
  return out
}
