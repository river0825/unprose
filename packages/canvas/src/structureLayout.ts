// Where the cards of a structure diagram go (docs/diagrams.md "structure"). Cards sit in rows and columns; which cell each
// takes is searched for: a cheap estimate (length, cards in the way, crossings, groups kept whole, work handed down) is
// brought down from several starting points, and the best few are really routed (structureRoute.ts) and compared. If the
// lines still do not all fit, the rows and columns move apart until they do. Same file, same drawing: the "random" steps
// come from a fixed seed.
import type { StructureModel } from './diagrams/structure.js'
import { GROUP_PAD, GROUP_TOP, groupTitleBox } from './structureCard.js'
import { labelText, routeStructure, type RouteBox, type RouteInput, type RouteResult } from './structureRoute.js'

export interface StructurePlace {
  nodes: Map<string, RouteBox>
  groups: Map<string, RouteBox & { depth: number; members: string[] }>
  /** everything drawn, lines and labels too */
  box: RouteBox
  trouble: string[]
}

const COL_GAP = 128
const ROW_GAP = 96
const MOST_IN_ROW = 5
const up16 = (v: number) => Math.ceil(v / 16) * 16
type Cells = Int16Array // node → row * 8 + column

function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function layoutStructure(model: StructureModel, size: Map<string, { w: number; h: number }>): StructurePlace {
  const ids = model.nodes.map((n) => n.id)
  const at = new Map(ids.map((id, i) => [id, i]))
  const N = ids.length
  // one entry per line drawn side by side
  const links = model.links.filter((l) => l.pair !== 'back').map((l) => ({ a: at.get(l.from)!, b: at.get(l.to)!, kind: l.kind, both: !!l.pair }))
  // control decides who is above: the links that would close a circle do not count, the first in the file wins
  const below: number[][] = ids.map(() => [])
  const reaches = (from: number, to: number): boolean => from === to || below[from].some((n) => reaches(n, to))
  const down: Array<[number, number]> = []
  for (const l of model.links) {
    if (l.kind !== 'control') continue
    const [a, b] = [at.get(l.from)!, at.get(l.to)!]
    if (a === b || reaches(b, a)) continue
    below[a].push(b)
    down.push([a, b])
  }
  const depth = new Int16Array(N)
  for (let k = 0; k < N; k++) for (const [a, b] of down) depth[b] = Math.max(depth[b], depth[a] + 1)
  const alone = ids.map((_, i) => !links.some((l) => l.a === i || l.b === i))

  // groups, each with every card in it however deep
  const groups = model.groups.map((g) => {
    const members = (id: string): string[] => [...model.groups.find((o) => o.id === id)!.nodes, ...model.groups.filter((o) => o.parent === id).flatMap((o) => members(o.id))]
    let deep = 0
    for (let p = g.parent; p; p = model.groups.find((o) => o.id === p)?.parent) deep++
    const m = members(g.id)
    return { id: g.id, name: g.name, depth: deep, parent: g.parent, ids: m, set: new Set(m.map((id) => at.get(id)!)) }
  }).filter((g) => g.ids.length)
  /** levels of outline inside a group, itself included */
  const levels = (g: (typeof groups)[number]): number => 1 + Math.max(0, ...groups.filter((o) => o.parent === g.id).map(levels))

  const cardW = Math.max(1, ...[...size.values()].map((s) => s.w))
  const meanH = [...size.values()].reduce((s, v) => s + v.h, 0) / Math.max(1, N)
  const colU = (cardW + COL_GAP) / 16
  const rowU = (meanH + ROW_GAP + 24) / 16
  /** Px. The frame adds its edges, its header and the legend. */
  const shapeCost = (w: number, h: number) => {
    const r = (w + 64) / (h + 150)
    return N < 4 ? 0 : 200 * (r < 1.2 ? Math.log(1.2 / r) : r > 1.8 ? Math.log(r / 1.8) : 0)
  }

  /** The rules a routed drawing cannot show: who is above whom, groups whole, rows by file order. Lower is better. */
  function rules(c: Cells, rows: number): number {
    let cost = 0
    for (const [a, b] of down) if (c[b] >> 3 <= c[a] >> 3) cost += 300 + 20 * ((c[a] >> 3) - (c[b] >> 3))
    for (const g of groups) {
      let [r0, r1, c0, c1] = [99, -1, 99, -1]
      for (const i of g.set) ((r0 = Math.min(r0, c[i] >> 3)), (r1 = Math.max(r1, c[i] >> 3)), (c0 = Math.min(c0, c[i] & 7)), (c1 = Math.max(c1, c[i] & 7)))
      cost += 5 * ((r1 - r0 + 1) * (c1 - c0 + 1) - g.set.size)
      for (let i = 0; i < N; i++) if (!g.set.has(i) && c[i] >> 3 >= r0 && c[i] >> 3 <= r1 && (c[i] & 7) >= c0 && (c[i] & 7) <= c1) cost += 400
      for (const o of groups) {
        if (o === g || o.depth > g.depth || (o.depth === g.depth && o.id > g.id) || [...g.set].some((i) => o.set.has(i))) continue
        let [p0, p1, q0, q1] = [99, -1, 99, -1]
        for (const i of o.set) ((p0 = Math.min(p0, c[i] >> 3)), (p1 = Math.max(p1, c[i] >> 3)), (q0 = Math.min(q0, c[i] & 7)), (q1 = Math.max(q1, c[i] & 7)))
        if (p0 <= r1 && p1 >= r0 && q0 <= c1 && q1 >= c0) cost += 400
      }
    }
    for (let i = 0; i < N; i++) {
      if (alone[i]) cost += 60 * (rows - 1 - (c[i] >> 3))
      for (let j = i + 1; j < N; j++) if (c[i] >> 3 === c[j] >> 3 && (c[i] & 7) > (c[j] & 7)) cost += 0.4
    }
    return cost
  }

  const grid = new Int16Array(64 * 8)
  function estimate(c: Cells): number {
    let [rows, cols, c0] = [0, 0, 7]
    grid.fill(-1)
    for (let i = 0; i < N; i++) {
      grid[c[i]] = i
      rows = Math.max(rows, (c[i] >> 3) + 1)
      cols = Math.max(cols, (c[i] & 7) + 1)
      c0 = Math.min(c0, c[i] & 7)
    }
    let cost = rules(c, rows) + shapeCost(((cols - c0) * colU) * 16 - COL_GAP, rows * rowU * 17) + 0.5 * ((cols - c0) * colU + rows * rowU)
    const inRow = (r: number, a: number, b: number) => {
      let k = 0
      for (let x = Math.min(a, b) + 1; x < Math.max(a, b); x++) if (grid[r * 8 + x] >= 0) k++
      return k
    }
    const inCol = (x: number, a: number, b: number) => {
      let k = 0
      for (let r = Math.min(a, b) + 1; r < Math.max(a, b); r++) if (grid[r * 8 + x] >= 0) k++
      return k
    }
    for (let i = 0; i < links.length; i++) {
      const l = links[i]
      const [ra, ca, rb, cb] = [c[l.a] >> 3, c[l.a] & 7, c[l.b] >> 3, c[l.b] & 7]
      let one = Math.abs(ra - rb) * rowU + Math.abs(ca - cb) * colU
      if (ra === rb) one += 14 * inRow(ra, ca, cb)
      else if (ca === cb) one += 14 * inCol(ca, ra, rb)
      else {
        // one turn at either corner, else through the lanes between the cards
        const over = (grid[ra * 8 + cb] >= 0 ? 1 : 0) + inRow(ra, ca, cb) + inCol(cb, ra, rb)
        const under = (grid[rb * 8 + ca] >= 0 ? 1 : 0) + inCol(ca, ra, rb) + inRow(rb, ca, cb)
        one += 5 + Math.min(8, 5 * Math.min(over, under))
      }
      cost += l.both ? one * 1.5 : one
      for (let j = 0; j < i; j++) {
        const m = links[j]
        if (l.a === m.a || l.a === m.b || l.b === m.a || l.b === m.b) continue
        const [rc, cc, rd, cd] = [c[m.a] >> 3, c[m.a] & 7, c[m.b] >> 3, c[m.b] & 7]
        const s1 = Math.sign((cb - ca) * (rc - ra) - (rb - ra) * (cc - ca))
        const s2 = Math.sign((cb - ca) * (rd - ra) - (rb - ra) * (cd - ca))
        const s3 = Math.sign((cd - cc) * (ra - rc) - (rd - rc) * (ca - cc))
        const s4 = Math.sign((cd - cc) * (rb - rc) - (rd - rc) * (cb - cc))
        if (s1 * s2 < 0 && s3 * s4 < 0) cost += 9
      }
    }
    return cost
  }

  /** Real boxes for cells: rows and columns nothing is in close up, gaps widened for labels, group outlines and `spare`. */
  function boxes(c: Cells, spare: number): RouteInput {
    const rows = [...new Set([...c].map((v) => v >> 3))].sort((a, b) => a - b)
    const cols = [...new Set([...c].map((v) => v & 7))].sort((a, b) => a - b)
    const row = (i: number) => rows.indexOf(c[i] >> 3)
    const col = (i: number) => cols.indexOf(c[i] & 7)
    const all = ids.map((_, i) => i)
    const tall = rows.map((_, r) => Math.max(...all.filter((i) => row(i) === r).map((i) => size.get(ids[i])!.h)))
    const rowGap = rows.map((_, r) => {
      // outlines that start under this gap and end above it
      const starts = Math.max(0, ...groups.filter((g) => Math.min(...[...g.set].map(row)) === r + 1).map(levels))
      const ends = Math.max(0, ...groups.filter((g) => Math.max(...[...g.set].map(row)) === r).map(levels))
      return up16(ROW_GAP + spare + starts * GROUP_TOP + ends * GROUP_PAD)
    })
    const colGap = cols.map((_, k) => {
      const edges = (f: (s: number[]) => boolean) => Math.max(0, ...groups.filter((g) => f([...g.set].map(col))).map(levels))
      let gap = COL_GAP + spare
      for (const l of model.links) {
        const [a, b] = [at.get(l.from)!, at.get(l.to)!]
        if (l.label && row(a) === row(b) && Math.min(col(a), col(b)) === k && Math.abs(col(a) - col(b)) === 1) gap = Math.max(gap, labelText(l.label).w + 40)
      }
      return up16(gap + GROUP_PAD * Math.max(0, edges((s) => Math.min(...s) === k + 1) + edges((s) => Math.max(...s) === k) - 1))
    })
    const y = rows.map(() => 0)
    for (let r = 1; r < rows.length; r++) y[r] = up16(y[r - 1] + tall[r - 1] + rowGap[r - 1])
    const x = cols.map(() => 0)
    for (let k = 1; k < cols.length; k++) x[k] = up16(x[k - 1] + cardW + colGap[k - 1])
    const nodes = ids.map((id, i) => ({ id, x: x[col(i)], y: y[row(i)], ...size.get(id)! }))
    const made = groups.map((g) => {
      const kids = [...g.set].map((i) => nodes[i])
      // room for the outlines inside: each card's own depth below this group
      const inside = (i: number) => groups.filter((o) => o !== g && o.set.has(i) && o.depth > g.depth).length
      const list = [...g.set]
      const x0 = Math.min(...list.map((i, k) => kids[k].x - GROUP_PAD * (1 + inside(i))))
      const y0 = Math.min(...list.map((i, k) => kids[k].y - GROUP_TOP * (1 + inside(i))))
      const x1 = Math.max(...list.map((i, k) => kids[k].x + kids[k].w + GROUP_PAD * (1 + inside(i))))
      const y1 = Math.max(...list.map((i, k) => kids[k].y + kids[k].h + GROUP_PAD * (1 + inside(i))))
      return { id: g.id, x: x0, y: y0, w: x1 - x0, h: y1 - y0, title: groupTitleBox({ x: x0, y: y0, text: g.name }), members: g.ids }
    })
    return { nodes, groups: made, links: model.links }
  }

  const extent = (input: RouteInput, res: RouteResult): RouteBox => {
    const b: RouteBox[] = [...input.nodes, ...input.groups]
    for (const r of res.links.values()) {
      for (const p of r.points) b.push({ x: p.x - 4, y: p.y - 4, w: 8, h: 8 })
      if (r.label) b.push({ x: r.label.x - r.label.w / 2, y: r.label.y - r.label.h / 2, w: r.label.w, h: r.label.h })
    }
    const [x, y] = [Math.min(...b.map((o) => o.x)), Math.min(...b.map((o) => o.y))]
    return { x, y, w: Math.max(...b.map((o) => o.x + o.w)) - x, h: Math.max(...b.map((o) => o.y + o.h)) - y }
  }

  type Tried = { cells: Cells; input: RouteInput; res: RouteResult; box: RouteBox; cost: number }
  const tried = new Map<string, Tried>()
  function really(cells: Cells, spare = 0): Tried {
    const key = `${spare}:${cells.join()}`
    const was = tried.get(key)
    if (was) return was
    const input = boxes(cells, spare)
    const res = routeStructure(input)
    const box = extent(input, res)
    const rows = Math.max(...cells) >> 3
    const t = { cells, input, res, box, cost: res.cost + rules(cells, rows + 1) + shapeCost(box.w, box.h) + (0.5 * (box.w + box.h)) / 16 }
    tried.set(key, t)
    return t
  }

  // ---- the search
  const chain = Math.max(0, ...depth) + 1
  const found = new Map<string, { cells: Cells; cost: number }>()
  const widths = [...new Set([2, 3, 4, 5].map((w) => Math.min(w, MOST_IN_ROW, N)))]
  for (const C of widths) {
    const R = Math.min(60, Math.max(chain, Math.ceil(N / C)) + 1)
    for (let start = 0; start < 3; start++) {
      const random = seeded(C * 101 + start * 7 + N)
      const taken = new Int16Array(64 * 8).fill(-1)
      const c: Cells = new Int16Array(N)
      // first: by layer, in file order
      for (const i of ids.map((_, k) => k).sort((a, b) => depth[a] - depth[b] || a - b)) {
        let r = Math.min(depth[i], R - 1)
        const free = () => [...Array(C).keys()].find((k) => taken[r * 8 + k] < 0)
        while (free() === undefined) r = (r + 1) % R
        c[i] = r * 8 + free()!
        taken[c[i]] = i
      }
      let cost = estimate(c)
      let best = c.slice()
      let least = cost
      const steps = 2500 + 220 * N
      for (let s = 0; s < steps; s++) {
        const heat = 28 * (1 - s / steps) ** 2 + 0.15
        const i = Math.floor(random() * N)
        const to = Math.floor(random() * R) * 8 + Math.floor(random() * C)
        const was = c[i]
        if (to === was) continue
        const j = taken[to]
        const move = () => {
          c[i] = to
          taken[to] = i
          taken[was] = j
          if (j >= 0) c[j] = was
        }
        move()
        const next = estimate(c)
        if (next <= cost || random() < Math.exp((cost - next) / heat)) {
          cost = next
          if (cost < least - 1e-9) ((least = cost), (best = c.slice()))
        } else {
          c[i] = was
          taken[was] = i
          taken[to] = j
          if (j >= 0) c[j] = to
        }
      }
      const tight = squeeze(best)
      found.set(tight.join(), { cells: tight, cost: estimate(tight) })
    }
  }
  const ranked = [...found.values()].sort((a, b) => a.cost - b.cost || (a.cells.join() < b.cells.join() ? -1 : 1))
  let best = ranked.slice(0, N > 24 ? 3 : 7).map((f) => really(f.cells)).reduce((a, b) => (b.cost < a.cost ? b : a))
  // small changes to the best one, judged on the real lines
  let budget = Math.round(700 / Math.max(6, N))
  for (let better = true; better && budget > 0; ) {
    better = false
    const rows = (Math.max(...best.cells) >> 3) + 1
    const next: Array<{ cells: Cells; cost: number }> = []
    for (let i = 0; i < N; i++)
      for (let to = 0; to < rows * 8; to++) {
        if ((to & 7) >= MOST_IN_ROW || to === best.cells[i]) continue
        const j = best.cells.indexOf(to)
        if (j >= 0 && j < i) continue
        const c = best.cells.slice()
        if (j >= 0) c[j] = c[i]
        c[i] = to
        const t = squeeze(c)
        next.push({ cells: t, cost: estimate(t) })
      }
    next.sort((a, b) => a.cost - b.cost)
    for (const n of next.slice(0, 24)) {
      if (budget-- <= 0) break
      const t = really(n.cells)
      if (t.cost < best.cost - 0.01) {
        best = t
        better = true
        break
      }
    }
  }
  // not all clear: move everything apart
  for (let spare = 32; best.res.trouble.length && spare <= 256; spare += 32) {
    const t = really(best.cells, spare)
    if (t.res.trouble.length < best.res.trouble.length || t.cost < best.cost) best = t
  }
  return {
    nodes: new Map(best.input.nodes.map(({ id, x, y, w, h }) => [id, { x, y, w, h }])),
    groups: new Map(best.input.groups.map(({ id, x, y, w, h }) => [id, { x, y, w, h, depth: groups.find((g) => g.id === id)!.depth, members: groups.find((g) => g.id === id)!.ids }])),
    box: best.box,
    trouble: best.res.trouble,
  }

  /** The same cells with empty rows and columns closed up. */
  function squeeze(c: Cells): Cells {
    const rows = [...new Set([...c].map((v) => v >> 3))].sort((a, b) => a - b)
    const cols = [...new Set([...c].map((v) => v & 7))].sort((a, b) => a - b)
    return c.map((v) => rows.indexOf(v >> 3) * 8 + cols.indexOf(v & 7))
  }
}
