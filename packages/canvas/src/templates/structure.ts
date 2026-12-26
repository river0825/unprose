// Drawing a structure file (docs/diagrams.md "structure"): cards with who does what, groups round them, a line per thing
// handed over, and a legend. Where cards go is structureLayout.ts; how lines run is worked out on the board, for where
// the cards are then (structureWires.ts), so nothing about a line's course is stored.
import type { Item } from '../model.js'
import { normalizeStructure, structureSchema, STRUCTURE_KINDS, STRUCTURE_LINK_KINDS, type StructureContent } from '../diagrams/structure.js'
import { cardWidth, layoutCard, layoutLegend, type StructureData } from '../structureCard.js'
import { layoutStructure } from '../structureLayout.js'
import { arrowId, make, offsetAll, PAD, type RenderOpts } from './util.js'

/** Room between the frame and everything in it. */
const EDGE = 32
const NOTHING_YET = 'Who is part of this, and what is each one responsible for? Ask your agent to write it in'

export function renderStructure(raw: StructureContent, opts: RenderOpts = {}): Item[] {
  const content = structureSchema.parse(raw)
  const now = opts.now ?? new Date().toISOString()
  const scope = opts.scope ?? 'st'
  const m = normalizeStructure(content)
  const mark = (s: StructureData) => ({ structure: s })
  // `element`: how links, traces and annotations name it (`<key>/<id>`)
  if (!m.nodes.length)
    return offsetAll([make({ id: `${scope}.empty`, type: 'text', x: EDGE, y: EDGE, w: 380 - 2 * EDGE, h: 200 - 2 * EDGE, text: `${NOTHING_YET} ${opts.source ?? 'its structure file'}.`, role: 'note' }, now)], opts.at)

  const words = content.labels ?? {}
  const own = Object.keys(words).length ? { words } : {}
  const w = cardWidth(m.nodes, words)
  const place = layoutStructure(m, new Map(m.nodes.map((n) => [n.id, { w, h: layoutCard(n, w, words, n.opens && Object.hasOwn(opts.titles ?? {}, n.opens) ? opts.titles![n.opens] : undefined).h }])))
  // a frame leaves 44 px above its content already
  const [dx, dy] = [EDGE - place.box.x, PAD / 2 - place.box.y]
  const nodeId = (id: string) => `${scope}.node.${id}`
  const groupId = (id: string) => `${scope}.group.${id}`
  const linkId = (l: { from: string; to: string; id: string }) => arrowId(scope, nodeId(l.from), nodeId(l.to), l.id)

  const items: Item[] = []
  // outer groups first: they are drawn under the ones inside them
  for (const g of [...m.groups].sort((a, b) => (place.groups.get(a.id)?.depth ?? 0) - (place.groups.get(b.id)?.depth ?? 0))) {
    const b = place.groups.get(g.id)
    if (b) items.push(make({ id: groupId(g.id), type: 'frame', x: b.x + dx, y: b.y + dy, w: b.w, h: b.h, text: g.name, role: 'structure-group', color: 'white', ...(g.parent ? { parent: groupId(g.parent) } : {}), data: { element: g.id, ...mark({ part: 'group', of: scope, members: b.members.map(nodeId), depth: b.depth }) } }, now))
  }
  for (const n of m.nodes) {
    const b = place.nodes.get(n.id)!
    const g = m.groups.find((o) => o.nodes.includes(n.id))
    items.push(make({ id: nodeId(n.id), type: 'card', x: b.x + dx, y: b.y + dy, w: b.w, h: b.h, text: n.name, role: 'node', ...(g ? { parent: groupId(g.id) } : {}), data: { element: n.id, ...mark({ part: 'node', of: scope, node: n, ...own }) } }, now))
  }
  for (const l of m.links) {
    const other = l.other && m.links.find((o) => o.id === l.other)
    items.push(make({ id: linkId(l), type: 'arrow', x: 0, y: 0, w: 0, h: 0, from: nodeId(l.from), to: nodeId(l.to), label: l.label, role: 'link', data: mark({ part: 'link', of: scope, kind: l.kind, ...(l.pair ? { pair: l.pair } : {}), ...(other ? { other: linkId(other) } : {}) }) }, now))
  }
  // as wide as the drawing, so the frame made round the items holds the lines on the right too
  const legend = layoutLegend(STRUCTURE_KINDS.filter((k) => m.nodes.some((n) => n.kind === k)), STRUCTURE_LINK_KINDS.filter((k) => m.links.some((l) => l.kind === k)), words, Math.max(place.box.w, 320))
  items.push(make({ id: `${scope}.legend`, type: 'text', x: EDGE, y: place.box.y + place.box.h + dy + 36, w: Math.max(legend.w, place.box.w), h: legend.h, role: 'legend', data: { ...mark({ part: 'legend', of: scope, entries: legend.entries }), locked: true } }, now))
  return offsetAll(items, opts.at)
}

export { structureSchema }
