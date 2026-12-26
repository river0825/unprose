// How the page runs a plain wire — not folded by hand, not a domain-story line: which sides it leaves and enters by,
// where along those sides (ports) and the runs between. One place for the page (web/src/flow/boardToFlow.ts and
// ItemEdge.tsx) and the layout check, so a wire the check calls clear is clear on the page. Pure geometry.
import { isStructureLink } from './structureWires.js'
import { catchAllWires } from './catchAllWires.js'
import { isLabelObstacle } from './edgeLabel.js'
import type { Board, Item } from './model.js'
import { anchor, autoSides, bend, bestLoop, bestTurn, bestTurnY, isHorizontal, planSides, type Box, type Point, type Side } from './route.js'
import { foldsOf } from './wireGeometry.js'

/** A wire's place on the sides it shares: offsets along the side (s, t), its rank there and how many share it. */
export type Port = { s?: number; t?: number; si?: number; ti?: number; sn?: number; tn?: number }

/** Spacing between wires that share a side of a box, in px. */
const PORT_GAP = 16

export interface PortWire { id: string; source: string; target: string; fromSide: string; toSide: string }

/**
 * Wires that share a side of a box do not meet in its middle: they are spread along that side, sorted by where their
 * other end is so neighbours do not cross. `boxOf` gives an end's box as shown.
 */
export function portsOf(wires: PortWire[], boxOf: (id: string) => Box): Map<string, Port> {
  const out = new Map<string, Port>()
  const groups = new Map<string, { id: string; side: string; list: Array<{ wire: string; end: 's' | 't'; key: number }> }>()
  for (const w of wires) {
    for (const [end, id, side, other] of [['s', w.source, w.fromSide, boxOf(w.target)], ['t', w.target, w.toSide, boxOf(w.source)]] as const) {
      const k = `${id}|${side}`
      if (!groups.has(k)) groups.set(k, { id, side, list: [] })
      groups.get(k)!.list.push({ wire: w.id, end, key: isHorizontal(side) ? other.y + other.h / 2 : other.x + other.w / 2 })
    }
  }
  for (const { id, side, list } of groups.values()) {
    const b = boxOf(id)
    const len = isHorizontal(side) ? b.h : b.w
    list.sort((a, z) => a.key - z.key || (a.wire < z.wire ? -1 : 1))
    const gap = Math.min(PORT_GAP, (len * 0.8) / Math.max(1, list.length))
    list.forEach((p, i) => {
      if (!out.has(p.wire)) out.set(p.wire, {})
      const port = out.get(p.wire)!
      port[p.end] = (i - (list.length - 1) / 2) * gap
      port[`${p.end}i`] = i
      port[`${p.end}n`] = list.length
    })
  }
  return out
}

export interface PlainRuns {
  points: Point[]
  /** where a three-run wire turns, when it was chosen to keep off the boxes */
  turnAt?: number
  /** a loop, a mirrored or vertical wire or a single bend: drawn as rounded runs, not as React Flow's smooth step */
  rounded: boolean
}

/**
 * The runs of a plain wire from S (on side `from`) to T (on side `to`), both already shifted by `port`. `boxes` are the
 * boxes it keeps off (not its own two); `src` and `tgt` are its own, needed for a loop under or over both.
 */
export function plainRuns(S: Point, from: string, T: Point, to: string, src: Box | undefined, tgt: Box | undefined, port: Port, boxes: Box[]): PlainRuns {
  // A loop under (or over) both boxes (a fix round going back): the one going furthest back runs outermost.
  if (from === to && !isHorizontal(from) && src && tgt) {
    const l = bestLoop(src, tgt, boxes, 22 + 9 * ((port.sn ?? 1) - 1 - (port.si ?? 0)), port.s, port.t)
    return { points: [{ x: l.sx, y: l.sy }, { x: l.sx, y: l.y }, { x: l.tx, y: l.y }, { x: l.tx, y: l.ty }], rounded: true }
  }
  const forward = from === 'right' && to === 'left'
  const backward = from === 'left' && to === 'right'
  if ((forward && T.x - S.x > 24) || (backward && S.x - T.x > 24)) {
    // A long forward wire runs along its source's row and turns just before its target, in the gap in front of it,
    // instead of halfway — where a column of boxes usually stands. Wires into one side turn at staggered distances.
    const late = forward && T.x - S.x > 300
    const prefer = late ? T.x - 22 - 7 * (S.y < T.y ? (port.ti ?? 0) : (port.tn ?? 1) - 1 - (port.ti ?? 0)) : (S.x + T.x) / 2
    const x = bestTurn(S.x, S.y, T.x, T.y, boxes, prefer)
    return { points: [S, { x, y: S.y }, { x, y: T.y }, T], turnAt: x, rounded: backward }
  }
  if ((from === 'bottom' && to === 'top' && T.y - S.y > 24) || (from === 'top' && to === 'bottom' && S.y - T.y > 24)) {
    const y = bestTurnY(S.x, S.y, T.x, T.y, boxes, (S.y + T.y) / 2)
    return { points: [S, { x: S.x, y }, { x: T.x, y }, T], rounded: true }
  }
  if (isHorizontal(from) !== isHorizontal(to)) {
    const corner = bend(S, from as Side, T, to as Side)
    return corner ? { points: corner, rounded: true } : { points: [S, { x: T.x, y: S.y }, T], rounded: false }
  }
  if (isHorizontal(from)) return { points: [S, { x: (S.x + T.x) / 2, y: S.y }, { x: (S.x + T.x) / 2, y: T.y }, T], rounded: false }
  return { points: [S, { x: S.x, y: (S.y + T.y) / 2 }, { x: T.x, y: (S.y + T.y) / 2 }, T], rounded: false }
}

const isUiContainer = (it: Item) => it.type === 'ui' && Boolean((it.data?.ui as { container?: boolean } | undefined)?.container)
const isContainer = (it: Item) => it.type === 'frame' || it.type === 'lane' || (it.type === 'wireframe' && it.role === 'screen') || isUiContainer(it)
const SIDES = new Set(['top', 'right', 'bottom', 'left'])

/**
 * The runs of every plain wire the page draws, by wire id. `b` is the board as shown (shownBoard). Left out: folded,
 * domain-story and structure wires (wireGeometry.ts planWires has those) and catch-all listeners, which the page folds into badges.
 */
export function plainWireRuns(b: Board): Map<string, Point[]> {
  const items = Object.values(b.items)
  const hidden = catchAllWires(b)
  const box = (id: string): Box => b.items[id]
  const inWay = items.filter((it) => it.type !== 'arrow' && it.type !== 'comment' && !isContainer(it))
  const labelled = inWay.filter((it) => isLabelObstacle(it))
  const wires: PortWire[] = []
  for (const it of items) {
    if (it.type !== 'arrow' || !it.from || !it.to || !b.items[it.from] || !b.items[it.to] || it.data?.ds || isStructureLink(b, it) || hidden.has(it.id)) continue
    const { fromSide, toSide } = it.data ?? {}
    const [a, z] = [box(it.from), box(it.to)]
    const auto = typeof fromSide === 'string' && typeof toSide === 'string' ? autoSides(a, z) : planSides(a, z, inWay.filter((o) => o.id !== it.from && o.id !== it.to))
    const pick = (v: unknown, or: string) => (typeof v === 'string' && SIDES.has(v) ? v : or)
    wires.push({ id: it.id, source: it.from, target: it.to, fromSide: pick(fromSide, auto.fromSide), toSide: pick(toSide, auto.toSide) })
  }
  // a folded wire takes a port too, as on the page, though it does not use it
  const ports = portsOf(wires, box)
  const out = new Map<string, Point[]>()
  for (const w of wires) {
    if (foldsOf(b.items[w.id].data).length) continue
    const port = ports.get(w.id) ?? {}
    const [a, z] = [box(w.source), box(w.target)]
    const [S, T] = [anchor(a, w.fromSide as Side, port.s), anchor(z, w.toSide as Side, port.t)]
    out.set(w.id, plainRuns(S, w.fromSide, T, w.toSide, a, z, port, labelled.filter((o) => o.id !== w.source && o.id !== w.target)).points)
  }
  return out
}
