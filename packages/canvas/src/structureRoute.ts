// How the lines of a structure diagram run (docs/diagrams.md "structure"): right angles only, off every card, never on
// another line, each label on (or beside) its own line with nothing under it. One router for the page, the snapshot and
// the layout check, run on where the cards are now, so a card a person dragged gets new lines too. Pure geometry.
//
// Every line runs on a 16 px grid, which is the distance lines keep from each other and from cards. A line takes a
// *slot* — a grid point and a direction, across or down — at every point it passes, both directions where it turns or
// ends. Two lines may share a point only across each other: that is a crossing; anything else would be an overlap or a
// touch. A label takes both slots of the points under it. Lines are routed one by one by cheapest path, first allowed to
// take slots that are taken at a price; then those in conflict are routed again while the price rises, until none is
// left (negotiated congestion, as circuit boards are routed). Last, each line is tried again on its own with every
// taken slot closed, and keeps the better path. Deterministic: the same input gives the same lines.
import { measure, wrapCjk as wrap } from './textMetrics.js'

type Pt = { x: number; y: number }
export type RouteBox = { x: number; y: number; w: number; h: number }
export interface RouteNode extends RouteBox { id: string }
export interface RouteGroup extends RouteBox {
  id: string
  /** where its title is written */
  title?: RouteBox
  /** the cards in it (also those of a group inside it): their lines may run inside freely */
  members?: string[]
}
export interface RouteLink {
  id: string
  from: string
  to: string
  kind: 'control' | 'data' | 'event'
  label: string
  /** half of a both-way link, and the other half's id */
  pair?: 'out' | 'back'
  other?: string
}
export interface RouteInput {
  nodes: RouteNode[]
  groups: RouteGroup[]
  links: RouteLink[]
  /** lines that are where they are (the person folded them): the others keep off */
  fixed?: Pt[][]
  /** other things lines and labels keep off (a note a person put in the drawing) */
  blocks?: RouteBox[]
}
export interface RoutedLabel {
  /** its centre */
  x: number
  y: number
  w: number
  h: number
  lines: string[]
}
export interface RoutedLink {
  points: Pt[]
  label?: RoutedLabel
  /** where this line breaks to let a stronger one cross it (6 px each way) */
  gaps: Pt[]
}
export interface RouteResult {
  links: Map<string, RoutedLink>
  /** links that could not be kept clear (cards on top of each other, no room): drawn anyway */
  trouble: string[]
  /** what the drawing costs — length, turns, crossings — to compare layouts */
  cost: number
  crossings: number
}

export const ROUTE_GRID = 16
export const STRUCTURE_LABEL = { font: 12, weight: 500, lineHeight: 15, padX: 4, padY: 1, maxW: 168 } as const
export const STRUCTURE_GAP = 6
const G = ROUTE_GRID
/** The nearest a line starts to a card's corner. */
const CORNER = 20
/** Room round the drawing for lines that go round the outside, with their labels. */
const MARGIN = 14
const TURN = 5
const CROSS = 7
/** A label beside a both-way line starts this far from it. */
const BESIDE = 6
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const // right, down, left, up
const STRENGTH = { control: 3, data: 2, event: 1 } as const

/** A label's text in lines: one, or two when it is wider than the most a label may be. Never cut. */
export function labelText(text: string, maxW: number = STRUCTURE_LABEL.maxW): { lines: string[]; w: number; h: number } {
  const L = STRUCTURE_LABEL
  const room = maxW - 2 * L.padX
  let lines = [text.replace(/\s+/g, ' ').trim()]
  if (measure(lines[0], L.font, L.weight) > room) lines = wrap(lines[0], room, L.font, L.weight)
  const w = Math.ceil(Math.max(...lines.map((l) => measure(l, L.font, L.weight)))) + 2 * L.padX
  return { lines, w, h: lines.length * L.lineHeight + 2 * L.padY }
}

/** The label broken into two even lines, when that makes it clearly narrower. */
function narrowText(text: string): ReturnType<typeof labelText> | undefined {
  const full = labelText(text)
  if (full.lines.length > 1 || full.w < 80) return undefined
  for (let w = Math.ceil(full.w / 2); w < full.w - 12; w += 8) {
    const t = labelText(text, w + 2 * STRUCTURE_LABEL.padX)
    if (t.lines.length === 2) return t.w < full.w - 16 ? t : undefined
  }
  return undefined
}

/** A min-heap of states by cost. */
class Heap {
  private keys: number[] = []
  private vals: number[] = []
  get size() { return this.vals.length }
  clear() { this.keys.length = this.vals.length = 0 }
  push(k: number, v: number) {
    const { keys, vals } = this
    let i = vals.length
    keys.push(k)
    vals.push(v)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= k) break
      keys[i] = keys[p]
      vals[i] = vals[p]
      i = p
    }
    keys[i] = k
    vals[i] = v
  }
  pop(): number {
    const { keys, vals } = this
    const top = vals[0]
    const k = keys.pop()!
    const v = vals.pop()!
    const n = vals.length
    if (n) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && keys[c + 1] < keys[c]) c++
        if (keys[c] >= k) break
        keys[i] = keys[c]
        vals[i] = vals[c]
        i = c
      }
      keys[i] = k
      vals[i] = v
    }
    return top
  }
}

/** Where a line can leave a card: the grid point just outside, the way out, and the point on the card's side. */
interface Port { at: number; dir: number; end: Pt; off: number }
/** One thing to route: a link, or both halves of a both-way link side by side. */
interface Net { links: RouteLink[]; pair: boolean; from: RouteNode; to: RouteNode }
interface Placed { paths: Pt[][]; labels: Array<RoutedLabel | undefined>; slots: number[]; labelAt: number[]; cost: number; clean: boolean }

const across = (dir: number) => (dir & 1 ? 1 : 0) // slot 0: across, 1: down
/** The most common remainder: the grid the untouched cards sit on, so one dragged card does not shift every line. */
function phase(values: number[]): number {
  const count = new Map<number, number>()
  for (const v of values) {
    const m = ((v % G) + G) % G
    count.set(m, (count.get(m) ?? 0) + 1)
  }
  let best = 0
  let most = 0
  for (const v of values) {
    const m = ((v % G) + G) % G
    if (count.get(m)! > most) ((most = count.get(m)!), (best = m))
  }
  return best
}

class Router {
  readonly W: number
  readonly H: number
  readonly x0: number
  readonly y0: number
  /** cards that keep a point closed: 0 none, else 1 + the card's index, -1 for more than one or something else */
  private closed: Int16Array
  /** steps closed: right from a point, down from a point */
  private noRight: Uint8Array
  private noDown: Uint8Array
  /** price of a point inside a group the line has nothing to do with: a bit per group */
  private inGroup: Int32Array
  private use: [Uint8Array, Uint8Array]
  private labels: Uint8Array
  private past: [Float32Array, Float32Array]
  private dist: Float64Array
  private from: Int32Array
  private seen: Int32Array
  private stamp = 0
  private heap = new Heap()
  private hard: RouteBox[]
  /** what is drawn now, for the checks the grid is too coarse for */
  private drawn = new Set<Placed>()

  constructor(private readonly input: RouteInput) {
    const { nodes, groups } = input
    const all: RouteBox[] = [...nodes, ...groups]
    const px = phase(nodes.map((n) => n.x))
    const py = phase(nodes.map((n) => n.y))
    const down = (v: number, p: number) => Math.floor((v - p) / G) * G + p
    this.x0 = down(Math.min(...all.map((b) => b.x)), px) - MARGIN * G
    this.y0 = down(Math.min(...all.map((b) => b.y)), py) - MARGIN * G
    this.W = Math.ceil((Math.max(...all.map((b) => b.x + b.w)) - this.x0) / G) + MARGIN + 1
    this.H = Math.ceil((Math.max(...all.map((b) => b.y + b.h)) - this.y0) / G) + MARGIN + 1
    const N = this.W * this.H
    this.closed = new Int16Array(N)
    this.noRight = new Uint8Array(N)
    this.noDown = new Uint8Array(N)
    this.inGroup = new Int32Array(N)
    this.use = [new Uint8Array(N), new Uint8Array(N)]
    this.labels = new Uint8Array(N)
    this.past = [new Float32Array(N), new Float32Array(N)]
    this.dist = new Float64Array(N * 4)
    this.from = new Int32Array(N * 4)
    this.seen = new Int32Array(N * 4)
    this.hard = [...nodes, ...(input.blocks ?? [])]
    nodes.forEach((b, i) => this.under(b, G - 0.01, (p) => (this.closed[p] = this.closed[p] ? -1 : i + 1)))
    for (const b of input.blocks ?? []) this.under(b, G - 0.01, (p) => (this.closed[p] = -1))
    groups.forEach((g, i) => {
      this.under(g, 0, (p) => (this.inGroup[p] |= 1 << (i % 31)))
      // no line along an outline: the steps that run with a side, less than a grid step from it
      for (const y of [g.y, g.y + g.h]) this.under({ x: g.x - G + 0.01, y, w: g.w + G - 0.02, h: 0 }, 0, (p) => (this.noRight[p] = 1), G - 0.01)
      for (const x of [g.x, g.x + g.w]) this.under({ x, y: g.y - G + 0.01, w: 0, h: g.h + G - 0.02 }, 0, (p) => (this.noDown[p] = 1), 0, G - 0.01)
      if (g.title) this.steps(g.title, 3, (p, d) => (d ? (this.noDown[p] = 1) : (this.noRight[p] = 1)))
    })
    for (const line of input.fixed ?? [])
      for (let i = 1; i < line.length; i++) {
        const [p, q] = [line[i - 1], line[i]]
        const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 6))
        const flat = Math.abs(q.y - p.y) < 0.5 ? [0] : Math.abs(q.x - p.x) < 0.5 ? [1] : [0, 1]
        const taken = new Set<number>()
        for (let k = 0; k <= n; k++) this.under({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n, w: 0, h: 0 }, 12, (pt) => taken.add(pt))
        // it may be crossed, not run along
        for (const pt of taken) for (const s of flat) this.use[s][pt] = 9
      }
  }

  private px(p: number): Pt {
    return { x: this.x0 + (p % this.W) * G, y: this.y0 + Math.floor(p / this.W) * G }
  }

  /** Every grid point in the box grown by `pad` (more up and down, or sideways, when asked). */
  private under(b: RouteBox, pad: number, f: (p: number) => void, padY = pad, padX = pad): void {
    const cx0 = Math.max(0, Math.ceil((b.x - padX - this.x0) / G))
    const cx1 = Math.min(this.W - 1, Math.floor((b.x + b.w + padX - this.x0) / G))
    const cy0 = Math.max(0, Math.ceil((b.y - padY - this.y0) / G))
    const cy1 = Math.min(this.H - 1, Math.floor((b.y + b.h + padY - this.y0) / G))
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) f(y * this.W + x)
  }

  /** Every step that touches the box grown by `pad`: from point p to the right (0) or down (1). */
  private steps(b: RouteBox, pad: number, f: (p: number, d: 0 | 1) => void): void {
    this.under(b, pad, (p) => f(p, 0), pad, pad + G)
    this.under(b, pad, (p) => f(p, 1), pad + G, pad)
  }

  /** The ports of a card, by side. A both-way link needs two next to each other: the second one step to the left. */
  private ports(c: RouteNode, index: number, pair: boolean, leaving: boolean): Port[] {
    const out: Port[] = []
    const side = (dir: number) => {
      const dx = DIRS[dir][0]
      const long = dx ? c.h : c.w
      const start = dx ? c.y - this.y0 : c.x - this.x0
      const first = Math.ceil((start + CORNER) / G)
      const last = Math.floor((start + long - CORNER) / G)
      // the first grid line at least a step outside the side
      const edge = dir === 0 ? c.x + c.w - this.x0 : dir === 1 ? c.y + c.h - this.y0 : dir === 2 ? c.x - this.x0 : c.y - this.y0
      const line = dir < 2 ? Math.ceil((edge + G - 0.01) / G) : Math.floor((edge - G + 0.01) / G)
      if (line < 1 || line >= (dx ? this.W : this.H) - 1) return
      const travel = leaving ? dir : (dir + 2) % 4
      const [lx, ly] = [DIRS[travel][1], -DIRS[travel][0]]
      for (let i = first; i <= last; i++) {
        if (pair && (i + (dx ? ly : lx) < first || i + (dx ? ly : lx) > last)) continue
        const at = dx ? i * this.W + line : line * this.W + i
        if (this.closed[at]) continue
        // something else between the side and the point
        const p = this.px(at)
        const end = dx ? { x: dir === 0 ? c.x + c.w : c.x, y: p.y } : { x: p.x, y: dir === 1 ? c.y + c.h : c.y }
        const mid = pair ? (dx ? ly : lx) / 2 : 0
        out.push({ at, dir, end, off: Math.abs((i + mid) * G - (start + long / 2)) / G })
      }
    }
    for (let d = 0; d < 4; d++) side(d)
    return out
  }

  /** The price of taking the slots at p while running in direction d; `turn` takes both. Infinity: closed. */
  private price(p: number, slot: number, turn: boolean, press: number): number {
    if (this.closed[p]) return Infinity
    let c = this.past[slot][p]
    const same = this.use[slot][p] + this.labels[p]
    if (same) c += press === Infinity ? Infinity : press * same
    const other = 1 - slot
    if (turn) {
      const o = this.use[other][p] + this.labels[p]
      if (o) c += press === Infinity ? Infinity : press * o
      c += this.past[other][p]
    } else if (this.use[other][p]) c += CROSS
    return c
  }

  /** The cheapest path from one card to another; undefined when there is none. `sides` limits the sides it may use. */
  private path(net: Net, press: number, sides?: { from: number; to: number }): { pts: Pt[]; cost: number } | undefined {
    const { nodes } = this.input
    const [ia, ib] = [nodes.indexOf(net.from), nodes.indexOf(net.to)]
    const starts = this.ports(net.from, ia, net.pair, true).filter((p) => !sides || p.dir === sides.from)
    const goals = new Map<number, Port>()
    for (const p of this.ports(net.to, ib, net.pair, false)) if (!sides || p.dir === sides.to) goals.set(p.at * 4 + ((p.dir + 2) % 4), p)
    if (!starts.length || !goals.size) return undefined
    const { W, H, dist, from, seen, heap } = this
    const stamp = ++this.stamp
    heap.clear()
    const mine = this.groupBits(net)
    const t = net.to
    const gx0 = Math.floor((t.x - this.x0) / G) - 1
    const gx1 = Math.ceil((t.x + t.w - this.x0) / G) + 1
    const gy0 = Math.floor((t.y - this.y0) / G) - 1
    const gy1 = Math.ceil((t.y + t.h - this.y0) / G) + 1
    const width = net.pair ? 2 : 1
    const guess = (p: number) => {
      const x = p % W
      const y = (p / W) | 0
      return width * ((x < gx0 ? gx0 - x : x > gx1 ? x - gx1 : 0) + (y < gy0 ? gy0 - y : y > gy1 ? y - gy1 : 0))
    }
    // a both-way link's second line runs one step to the left of the first
    const left = (d: number) => DIRS[d][1] - DIRS[d][0] * W
    const turnPrice = TURN * (net.pair ? 1.6 : 1)
    const relax = (s: number, c: number, by: number) => {
      if (seen[s] === stamp && dist[s] <= c) return
      seen[s] = stamp
      dist[s] = c
      from[s] = by
      heap.push(c + guess(s >> 2), s)
    }
    for (const p of starts) {
      let c = p.off * 0.25 + this.price(p.at, 0, true, press)
      if (net.pair) c += this.price(p.at + left(p.dir), 0, true, press)
      if (c < Infinity) relax(p.at * 4 + p.dir, c, -1)
    }
    let best = Infinity
    let end = -1
    const done = new Set<number>()
    while (heap.size) {
      const s = heap.pop()
      if (done.has(s)) continue
      done.add(s)
      const p = s >> 2
      const d = s & 3
      const c = dist[s]
      if (c + guess(p) >= best) break
      const goal = goals.get(s)
      if (goal) {
        // the arrow's end takes both slots of its last point
        const total = c + goal.off * 0.25 + (this.use[1 - across(d)][p] ? (press === Infinity ? Infinity : press) : 0)
        if (total < best) ((best = total), (end = s))
        continue
      }
      const x = p % W
      const y = (p / W) | 0
      for (let nd = 0; nd < 4; nd++) {
        if (nd === (d + 2) % 4) continue
        const [dx, dy] = DIRS[nd]
        if (x + dx < 1 || x + dx >= W - 1 || y + dy < 1 || y + dy >= H - 1) continue
        const q = p + dx + dy * W
        if (dx ? this.noRight[Math.min(p, q)] : this.noDown[Math.min(p, q)]) continue
        let step = 1
        if (nd !== d) {
          // turning takes this point both ways; a turn right at a card's side leaves no room for the arrow's head
          step += turnPrice + this.price(p, across(nd), true, press) - this.price(p, across(d), false, press)
          if (from[s] === -1) step += 2
        }
        step += this.price(q, across(nd), false, press)
        if (net.pair) {
          const b = left(nd)
          if (dx ? this.noRight[Math.min(p, q) + b] : this.noDown[Math.min(p, q) + b]) continue
          step += 1 + this.price(q + b, across(nd), false, press) + (nd !== d ? this.price(p + b, across(nd), false, press) + this.price(p + left(d) + b, across(nd), true, press) : 0)
        }
        if (this.inGroup[q] & ~mine) step += 0.6
        if (step < Infinity) relax(q * 4 + nd, c + step, s)
      }
    }
    if (end < 0) return undefined
    const states: number[] = []
    for (let s = end; s !== -1; s = from[s]) states.push(s)
    states.reverse()
    const pts: Pt[] = [starts.find((p) => p.at === states[0] >> 2 && p.dir === (states[0] & 3))!.end]
    for (let i = 1; i < states.length; i++) if ((states[i] & 3) !== (states[i - 1] & 3)) pts.push(this.px(states[i - 1] >> 2))
    pts.push(goals.get(end)!.end)
    return { pts, cost: best }
  }

  private groupBits(net: Net): number {
    let bits = 0
    this.input.groups.forEach((g, i) => {
      if (g.members?.includes(net.from.id) || g.members?.includes(net.to.id)) bits |= 1 << (i % 31)
    })
    return bits
  }

  /** The line one step to the left of `pts`, end to end; undefined when a run is too short to have one. */
  private beside(pts: Pt[], net: Net): Pt[] | undefined {
    const dir = (i: number) => {
      const [p, q] = [pts[i], pts[i + 1]]
      return Math.abs(q.x - p.x) > Math.abs(q.y - p.y) ? (q.x > p.x ? 0 : 2) : q.y > p.y ? 1 : 3
    }
    const out: Pt[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = i ? DIRS[dir(i - 1)] : [0, 0]
      const b = i < pts.length - 1 ? DIRS[dir(i)] : [0, 0]
      out.push({ x: pts[i].x + (a[1] + b[1]) * G, y: pts[i].y - (a[0] + b[0]) * G })
      if (i && i < pts.length - 1 && dir(i - 1) === dir(i)) return undefined
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const [dx, dy] = DIRS[dir(i)]
      if ((out[i + 1].x - out[i].x) * dx + (out[i + 1].y - out[i].y) * dy < G - 0.01) return undefined
    }
    const [f, t] = [net.from, net.to]
    const touches = (p: Pt, c: RouteBox) => p.x >= c.x - 0.01 && p.x <= c.x + c.w + 0.01 && p.y >= c.y - 0.01 && p.y <= c.y + c.h + 0.01
    return touches(out[0], f) && touches(out[out.length - 1], t) ? out : undefined
  }

  /** The slots a line takes: along its runs one way, both ways where it turns and at its two ends. */
  private slotsOf(pts: Pt[]): number[] {
    const out: number[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const [p, q] = [pts[i], pts[i + 1]]
      const flat = Math.abs(p.y - q.y) < 0.01
      const [lo, hi] = flat ? [Math.min(p.x, q.x), Math.max(p.x, q.x)] : [Math.min(p.y, q.y), Math.max(p.y, q.y)]
      const o = flat ? this.x0 : this.y0
      const cells: number[] = []
      for (let k = Math.ceil((lo - o - 0.01) / G); k <= Math.floor((hi - o + 0.01) / G); k++) {
        // on a card's side, not outside it: not a point of the line
        const at = flat ? Math.round((p.y - this.y0) / G) * this.W + k : k * this.W + Math.round((p.x - this.x0) / G)
        if ((i === 0 && Math.abs((flat ? p.x : p.y) - (k * G + o)) < G - 0.02) || (i === pts.length - 2 && Math.abs((flat ? q.x : q.y) - (k * G + o)) < G - 0.02)) continue
        cells.push(at)
      }
      if (!flat ? q.y < p.y : q.x < p.x) cells.reverse()
      cells.forEach((c, k) => {
        out.push(c * 2 + (flat ? 0 : 1))
        if ((k === 0 && i === 0) || (k === cells.length - 1 && i === pts.length - 2)) out.push(c * 2 + (flat ? 1 : 0))
      })
    }
    return [...new Set(out)]
  }

  /** The best place for a label on (or, for a both-way link, beside) its line. `bad` counts what it would cover. */
  private label(text: string, pts: Pt[], pair: boolean, own: Pt[][], taken: RoutedLabel[]): { label: RoutedLabel; bad: number; closed: boolean } | undefined {
    if (!text) return undefined
    const sizes = [labelText(text), narrowText(text)].filter((s): s is NonNullable<typeof s> => !!s)
    let best: { label: RoutedLabel; bad: number; closed: boolean; score: number } | undefined
    const boxOf = (l: RoutedLabel, pad: number) => ({ x: l.x - l.w / 2 - pad, y: l.y - l.h / 2 - pad, w: l.w + 2 * pad, h: l.h + 2 * pad })
    const meets = (a: RouteBox, b: RouteBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
    const total = pts.length - 1
    for (let i = 0; i < total; i++) {
      const [p, q] = [pts[i], pts[i + 1]]
      const flat = Math.abs(p.y - q.y) < 0.01
      const long = Math.abs(p.x - q.x) + Math.abs(p.y - q.y)
      const way = Math.sign(flat ? q.x - p.x : q.y - p.y)
      sizes.forEach((size, narrow) => {
        const along = flat ? size.w : size.h
        // air for the line to be seen at either side, more at the arrow's head
        const [a0, a1] = [i === 0 ? 12 : 10, i === total - 1 ? 18 : 10]
        const room = pair ? long - along : long - along - a0 - a1
        const tight = room < 0
        const n = tight ? 0 : Math.floor(room / 2 / 8)
        for (let k = -n; k <= n; k++) {
          const mid = (flat ? (p.x + q.x) / 2 : (p.y + q.y) / 2) + (pair ? 0 : (way * (a0 - a1)) / 2) + k * 8
          const label: RoutedLabel = { x: flat ? mid : p.x, y: flat ? p.y : mid, w: size.w, h: size.h, lines: size.lines }
          // beside: on the right of the way it goes
          if (pair) flat ? (label.y += way * (BESIDE + size.h / 2)) : (label.x -= way * (BESIDE + size.w / 2))
          const b = boxOf(label, 3)
          if (this.hard.some((h) => meets(b, h)) || this.input.groups.some((g) => g.title && meets(b, g.title))) continue
          let bad = 0
          this.under(boxOf(label, 2), 0, (c) => {
            bad += this.use[0][c] + this.use[1][c] + this.labels[c]
          })
          bad += 2 * this.covers(boxOf(label, 2))
          // another run of its own line under it
          const under = own.flatMap((l) => l.slice(1).map((e, j) => ({ x: Math.min(e.x, l[j].x), y: Math.min(e.y, l[j].y), w: Math.abs(e.x - l[j].x), h: Math.abs(e.y - l[j].y) }))).filter((s) => meets(boxOf(label, 1), { x: s.x - 0.01, y: s.y - 0.01, w: s.w + 0.02, h: s.h + 0.02 })).length
          if (under > (pair ? 0 : 1)) continue
          if (taken.some((t) => meets(boxOf(t, 1), b))) continue
          // over a group's outline: readable, but not nice
          const edge = this.input.groups.some((g) => meets(b, g) && !(b.x >= g.x && b.y >= g.y && b.x + b.w <= g.x + g.w && b.y + b.h <= g.y + g.h)) ? 6 : 0
          const score = bad * 40 + (tight ? 25 : 0) + Math.abs(k) * 0.8 + (flat ? 0 : 4) + narrow * 5 + edge - Math.min(long, 400) / 80
          if (!best || score < best.score - 1e-9) best = { label, bad, closed: tight, score }
        }
      })
    }
    return best
  }

  /** How many labels and line ends of the other links a box covers: these can lie between two grid points. */
  private covers(b: RouteBox, but?: Placed): number {
    let n = 0
    const meets = (x: number, y: number, w: number, h: number) => x < b.x + b.w && b.x < x + w && y < b.y + b.h && b.y < y + h
    for (const p of this.drawn) {
      if (p === but) continue
      for (const l of p.labels) if (l && meets(l.x - l.w / 2, l.y - l.h / 2, l.w, l.h)) n++
      for (const path of p.paths)
        for (const [u, v] of [[path[0], path[1]], [path[path.length - 2], path[path.length - 1]]])
          if (meets(Math.min(u.x, v.x) - 0.01, Math.min(u.y, v.y) - 0.01, Math.abs(u.x - v.x) + 0.02, Math.abs(u.y - v.y) + 0.02)) n++
    }
    return n
  }

  private take(p: Placed, by: 1 | -1): void {
    if (by > 0) this.drawn.add(p)
    else this.drawn.delete(p)
    for (const s of p.slots) this.use[s & 1][s >> 1] += by
    for (const c of p.labelAt) this.labels[c] += by
  }

  /** A net's path and labels for one try, not taken yet. */
  private finish(net: Net, found: { pts: Pt[]; cost: number }): Placed | undefined {
    let paths = [found.pts]
    if (net.pair) {
      const b = this.beside(found.pts, net)
      if (!b) return undefined
      paths = [found.pts, [...b].reverse()]
    }
    const labels: Array<RoutedLabel | undefined> = []
    let cost = found.cost
    let clean = true
    net.links.forEach((l, i) => {
      if (!l.label) return void labels.push(undefined)
      const at = this.label(l.label, paths[i], net.pair, paths, labels.filter((x): x is RoutedLabel => !!x))
      if (!at) {
        labels.push(undefined)
        cost += 90
        clean = false
      } else {
        labels.push(at.label)
        cost += at.bad * 12 + (at.closed ? 10 : 0)
        if (at.bad) clean = false
      }
    })
    const slots = [...new Set(paths.flatMap((p) => this.slotsOf(p)))]
    const labelAt = new Set<number>()
    for (const l of labels) if (l) this.under({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h }, 2, (c) => labelAt.add(c))
    return { paths, labels, slots, labelAt: [...labelAt], cost, clean }
  }

  /** The best way to place a net now: the cheapest path, or — when its label has no good place there — the best over the sides it could use. */
  private place(net: Net, press: number, thorough = false): Placed | undefined {
    const first = this.path(net, press)
    if (!first) return undefined
    let best = this.finish(net, first)
    if (best && best.cost - first.cost < 8 && !thorough) return best
    for (let f = 0; f < 4; f++)
      for (let t = 0; t < 4; t++) {
        const p = this.path(net, press, { from: f, to: t })
        if (!p || (best && p.cost >= best.cost)) continue
        const done = this.finish(net, p)
        if (done && (!best || done.cost < best.cost - 1e-9)) best = done
      }
    return best
  }

  /** Is this net in the way of another, or another in its way? */
  private conflicts(p: Placed): number[] {
    const out: number[] = []
    const labelAt = new Set(p.labelAt)
    for (const s of p.slots) {
      const c = s >> 1
      if (this.use[s & 1][c] > 1 || this.labels[c] > (labelAt.has(c) ? 1 : 0)) out.push(s)
    }
    const mine = new Map<number, number>()
    for (const s of p.slots) mine.set(s >> 1, (mine.get(s >> 1) ?? 0) + 1)
    if (p.labels.some((l) => l && this.covers({ x: l.x - l.w / 2 - 2, y: l.y - l.h / 2 - 2, w: l.w + 4, h: l.h + 4 }, p))) for (const c of p.labelAt) out.push(c * 2, c * 2 + 1)
    for (const c of p.labelAt) if (this.use[0][c] + this.use[1][c] > (mine.get(c) ?? 0) || this.labels[c] > 1) out.push(c * 2, c * 2 + 1)
    return out
  }

  run(nets: Net[]): Map<Net, Placed | undefined> {
    const placed = new Map<Net, Placed | undefined>()
    const redo = (net: Net, press: number, thorough = false) => {
      const was = placed.get(net)
      if (was) this.take(was, -1)
      const now = this.place(net, press, thorough) ?? was
      placed.set(net, now)
      if (now) this.take(now, 1)
    }
    let press = 6
    for (const n of nets) redo(n, press)
    for (let round = 0; round < 45; round++) {
      const bad = nets.filter((n) => {
        const p = placed.get(n)
        return p && this.conflicts(p).length
      })
      if (!bad.length) break
      for (const n of bad) for (const s of this.conflicts(placed.get(n)!)) this.past[s & 1][s >> 1] += 1.5
      press = Math.min(400, press * 1.35)
      for (const n of bad) if (this.conflicts(placed.get(n)!).length || round % 4 === 3) redo(n, press)
    }
    // each line once more, alone, with everything taken closed: shorter where the bargaining left a detour
    this.past[0].fill(0)
    this.past[1].fill(0)
    for (let round = 0; round < 2; round++)
      for (const n of nets) {
        const was = placed.get(n)
        if (!was || this.conflicts(was).length) continue
        this.take(was, -1)
        const now = this.place(n, Infinity)
        const keep = now && now.clean ? now : was
        placed.set(n, keep)
        this.take(keep, 1)
      }
    return placed
  }

  clear(p: Placed): boolean {
    return p.clean && !this.conflicts(p).length
  }
}

/** Straight out of one card and into the other, when nothing better is possible. */
function lastResort(a: RouteBox, b: RouteBox): Pt[] {
  const [ca, cb] = [{ x: a.x + a.w / 2, y: a.y + a.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h / 2 }]
  const down = cb.y >= ca.y
  const [s, t] = [{ x: ca.x, y: down ? a.y + a.h : a.y }, { x: cb.x, y: down ? b.y : b.y + b.h }]
  return Math.abs(s.x - t.x) < 1 ? [s, { x: s.x, y: t.y }] : [s, { x: s.x, y: (s.y + t.y) / 2 }, { x: t.x, y: (s.y + t.y) / 2 }, t]
}

export function routeStructure(input: RouteInput): RouteResult {
  const links = new Map<string, RoutedLink>()
  const trouble: string[] = []
  const byId = new Map(input.nodes.map((n) => [n.id, n]))
  const known = input.links.filter((l) => l.from !== l.to && byId.has(l.from) && byId.has(l.to))
  if (!known.length) return { links, trouble, cost: 0, crossings: 0 }
  const router = new Router(input)
  const single = (l: RouteLink): Net => ({ links: [l], pair: false, from: byId.get(l.from)!, to: byId.get(l.to)! })
  const nets: Net[] = []
  for (const l of known) {
    const other = l.other ? known.find((o) => o.id === l.other) : undefined
    if (l.pair === 'back' && other?.pair === 'out') continue
    if (l.pair === 'out' && other) nets.push({ ...single(l), links: [l, other], pair: true })
    else nets.push(single(l))
  }
  // the least free first: both ways, then the strong kinds, then the short ones
  const near = (n: Net) => Math.abs(n.from.x + n.from.w / 2 - n.to.x - n.to.w / 2) + Math.abs(n.from.y + n.from.h / 2 - n.to.y - n.to.h / 2)
  const order = nets
    .map((n, i) => ({ n, i, near: near(n) }))
    .sort((a, b) => Number(b.n.pair) - Number(a.n.pair) || a.near - b.near || STRENGTH[b.n.links[0].kind] - STRENGTH[a.n.links[0].kind] || a.i - b.i)
    .map((x) => x.n)
  const placed = router.run(order)
  let cost = 0
  for (const net of nets) {
    const p = placed.get(net)
    if (!p) {
      net.links.forEach((l) => {
        links.set(l.id, { points: lastResort(byId.get(l.from)!, byId.get(l.to)!), gaps: [] })
        trouble.push(l.id)
      })
      cost += 500
      continue
    }
    cost += p.cost
    if (!router.clear(p)) {
      cost += 200
      trouble.push(...net.links.map((l) => l.id))
    }
    net.links.forEach((l, i) => links.set(l.id, { points: p.paths[i], gaps: [], ...(p.labels[i] ? { label: p.labels[i] } : {}) }))
  }
  // where two lines cross, the weaker one breaks; of two alike, the one going down
  let crossings = 0
  const list = known.map((l) => ({ l, r: links.get(l.id)! }))
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      for (let a = 1; a < list[i].r.points.length; a++)
        for (let b = 1; b < list[j].r.points.length; b++) {
          const [p, q, r, s] = [list[i].r.points[a - 1], list[i].r.points[a], list[j].r.points[b - 1], list[j].r.points[b]]
          const flat = p.y === q.y
          if (flat === (r.y === s.y)) continue
          const [h0, h1, v0, v1] = flat ? [p, q, r, s] : [r, s, p, q]
          const at = { x: v0.x, y: h0.y }
          if (at.x <= Math.min(h0.x, h1.x) || at.x >= Math.max(h0.x, h1.x) || at.y <= Math.min(v0.y, v1.y) || at.y >= Math.max(v0.y, v1.y)) continue
          crossings++
          const d = STRENGTH[list[i].l.kind] - STRENGTH[list[j].l.kind]
          const weak = d > 0 ? list[j] : d < 0 ? list[i] : flat ? list[j] : list[i]
          weak.r.gaps.push(at)
        }
  return { links, trouble, cost, crossings }
}

/** SVG path data for a routed line: corners rounded by 8, broken where a stronger line crosses. */
export function structurePath(points: Pt[], gaps: Pt[] = [], radius = 8): string {
  const f = (v: number) => (Number.isInteger(v) ? String(v) : (Math.round(v * 100) / 100).toString())
  let d = `M${f(points[0].x)} ${f(points[0].y)}`
  for (let i = 1; i < points.length; i++) {
    const [p, q, r] = [points[i - 1], points[i], points[i + 1]]
    const long = Math.hypot(q.x - p.x, q.y - p.y) || 1
    const [ux, uy] = [(q.x - p.x) / long, (q.y - p.y) / long]
    const on = gaps
      .map((g) => (g.x - p.x) * ux + (g.y - p.y) * uy)
      .filter((t, k) => t > 0 && t < long && Math.abs((gaps[k].x - p.x) * uy - (gaps[k].y - p.y) * ux) < 0.5)
      .sort((a, b) => a - b)
    for (const t of on) d += `L${f(p.x + ux * (t - STRUCTURE_GAP))} ${f(p.y + uy * (t - STRUCTURE_GAP))}M${f(p.x + ux * (t + STRUCTURE_GAP))} ${f(p.y + uy * (t + STRUCTURE_GAP))}`
    if (!r) {
      d += `L${f(q.x)} ${f(q.y)}`
      break
    }
    const next = Math.hypot(r.x - q.x, r.y - q.y) || 1
    const k = Math.min(radius, long / 2, next / 2)
    d += `L${f(q.x - ux * k)} ${f(q.y - uy * k)}Q${f(q.x)} ${f(q.y)} ${f(q.x + ((r.x - q.x) / next) * k)} ${f(q.y + ((r.y - q.y) / next) * k)}`
  }
  return d
}
