// An independent look at routed lines, on the coordinates alone (nothing shared with the router): what a person would
// see as wrong. Distances are docs/diagrams.md "structure"'s: 16 px off cards, 12 px between parallel lines, 3 px label
// to card, 2 px label to line.
import type { RouteInput, RoutedLink } from '../src/structureRoute.js'

type Pt = { x: number; y: number }
type Box = { x: number; y: number; w: number; h: number }
const segs = (pts: Pt[]) => pts.slice(1).map((q, i) => ({ x0: Math.min(pts[i].x, q.x), x1: Math.max(pts[i].x, q.x), y0: Math.min(pts[i].y, q.y), y1: Math.max(pts[i].y, q.y), first: i === 0, last: i === pts.length - 2 }))
type Seg = ReturnType<typeof segs>[number]
const horizontal = (s: Seg) => s.y0 === s.y1
const hits = (s: Seg, b: Box, pad: number) => s.x0 < b.x + b.w + pad - 0.01 && s.x1 > b.x - pad + 0.01 && s.y0 < b.y + b.h + pad - 0.01 && s.y1 > b.y - pad + 0.01
const over = (a: Box, b: Box, pad: number) => a.x < b.x + b.w + pad - 0.01 && b.x < a.x + a.w + pad - 0.01 && a.y < b.y + b.h + pad - 0.01 && b.y < a.y + a.h + pad - 0.01

export function routeProblems(input: RouteInput, routed: Map<string, RoutedLink>): string[] {
  const out: string[] = []
  const all = input.links.map((l) => ({ l, r: routed.get(l.id)! }))
  const labelBox = (r: RoutedLink): Box | undefined => r.label && { x: r.label.x - r.label.w / 2, y: r.label.y - r.label.h / 2, w: r.label.w, h: r.label.h }
  for (const { l, r } of all) {
    if (!r) {
      out.push(`${l.id}: not drawn`)
      continue
    }
    const mine = segs(r.points)
    for (const s of mine) if (s.x0 !== s.x1 && s.y0 !== s.y1) out.push(`${l.id}: a slanted run`)
    const on = (p: Pt, b: Box) => (Math.abs(p.x - b.x) < 0.01 || Math.abs(p.x - b.x - b.w) < 0.01 ? p.y >= b.y + 19.9 && p.y <= b.y + b.h - 19.9 : (Math.abs(p.y - b.y) < 0.01 || Math.abs(p.y - b.y - b.h) < 0.01) && p.x >= b.x + 19.9 && p.x <= b.x + b.w - 19.9)
    const [a, z] = [l.from, l.to].map((id) => input.nodes.find((n) => n.id === id)!)
    if (!on(r.points[0], a) || !on(r.points[r.points.length - 1], z)) out.push(`${l.id}: an end is off its card's side, or too near a corner`)
    for (const n of input.nodes)
      for (const s of mine) {
        if ((s.first && n.id === l.from) || (s.last && n.id === l.to)) {
          // it only touches the side it leaves by
          if (hits(s, n, -0.5)) out.push(`${l.id}: runs through its own card ${n.id}`)
        } else if (hits(s, n, 16)) out.push(`${l.id}: ${hits(s, n, 0) ? 'runs through' : 'within 16 px of'} ${n.id}`)
      }
    for (const g of input.groups) {
      for (const s of mine) {
        if (g.title && hits(s, g.title, 0)) out.push(`${l.id}: over the title of ${g.id}`)
        const along = horizontal(s) ? [g.y, g.y + g.h].some((y) => Math.abs(y - s.y0) < 16) && s.x0 < g.x + g.w && s.x1 > g.x : [g.x, g.x + g.w].some((x) => Math.abs(x - s.x0) < 16) && s.y0 < g.y + g.h && s.y1 > g.y
        if (along) out.push(`${l.id}: along the outline of ${g.id}`)
      }
    }
    if (l.label) {
      const b = labelBox(r)
      if (!b) out.push(`${l.id}: no label`)
      else {
        for (const n of input.nodes) if (over(b, n, 3)) out.push(`${l.id}: label on ${n.id}`)
        for (const g of input.groups) if (g.title && over(b, g.title, 0)) out.push(`${l.id}: label on the title of ${g.id}`)
        // its own line runs under a one-way label once; another run of it may not
        const under = mine.filter((s) => hits(s, b, 0)).length
        if (under > (l.pair ? 0 : 1)) out.push(`${l.id}: label over ${under} runs of its own line`)
      }
    }
    for (const line of input.fixed ?? []) for (const s of mine) for (const t of segs(line)) if (horizontal(s) === horizontal(t) && hits(s, { x: t.x0, y: t.y0, w: t.x1 - t.x0, h: t.y1 - t.y0 }, 12)) out.push(`${l.id}: on a folded line`)
  }
  for (let i = 0; i < all.length; i++)
    for (let j = 0; j < all.length; j++) {
      const [a, b] = [all[i], all[j]]
      if (i === j || !a.r || !b.r) continue
      const la = labelBox(a.r)
      const lb = labelBox(b.r)
      if (la) for (const s of segs(b.r.points)) if (hits(s, la, 2)) out.push(`${a.l.id}: label on the line ${b.l.id}`)
      if (i > j) continue
      if (la && lb && over(la, lb, 0)) out.push(`${a.l.id}: label on the label of ${b.l.id}`)
      for (const s of segs(a.r.points))
        for (const t of segs(b.r.points)) {
          if (horizontal(s) === horizontal(t)) {
            if (hits(s, { x: t.x0, y: t.y0, w: t.x1 - t.x0, h: t.y1 - t.y0 }, 12)) out.push(`${a.l.id}: ${hits(s, { x: t.x0 - 0.1, y: t.y0 - 0.1, w: t.x1 - t.x0 + 0.2, h: t.y1 - t.y0 + 0.2 }, 0) ? 'overlaps' : 'too near'} ${b.l.id}`)
            continue
          }
          // a proper crossing: well inside both runs
          const [h, v] = horizontal(s) ? [s, t] : [t, s]
          if (v.x0 < h.x0 || v.x0 > h.x1 || h.y0 < v.y0 || h.y0 > v.y1) continue
          if (Math.min(v.x0 - h.x0, h.x1 - v.x0, h.y0 - v.y0, v.y1 - h.y0) < 10) out.push(`${a.l.id}: touches ${b.l.id} at a corner or an end`)
        }
    }
  return [...new Set(out)]
}
