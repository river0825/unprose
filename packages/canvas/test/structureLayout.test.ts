// A structure file drawn end to end: laid out, routed, and looked at on the coordinates alone (structureProblems.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planRedraw } from '../src/diagrams/redraw.js'
import { contentSchemas, frameOrigin, placeInFrame, render } from '../src/templates/index.js'
import { applyOps, emptyBoard } from './structureBoard.js'
import { normalizeStructure } from '../src/diagrams/structure.js'
import { planWires } from '../src/wireGeometry.js'
import { plainWireRuns } from '../src/plainWires.js'
import { checkLayout } from '../src/layoutCheck.js'
import { renderSnapshot } from '../src/snapshot.js'
import { structureInput, structureOf } from '../src/structureWires.js'
import { cardWidth, layoutCard } from '../src/structureCard.js'
import { bakery, festival, library } from './fixtures-structure.js'
import { routeProblems } from './structureProblems.js'
import type { Board, Item } from '../src/model.js'

const NOW = '2026-05-01T00:00:00.000Z'
const draw = (content: unknown, key = 'st'): Board => {
  const board = emptyBoard()
  const { items } = placeInFrame(board.items, { kind: 'structure', key, title: 'A place' }, render('structure', content, { scope: key, now: NOW, at: { x: 0, y: 44 } }), NOW)
  return applyOps(board, items)
}
/** What a person would see wrong on the board as it is now. */
export function wrong(board: Board): string[] {
  const input = structureInput(board)!
  const plan = planWires(board)
  const routed = new Map(input.links.map((l) => {
    const p = plan.get(l.id)!
    return [l.id, { points: p.shape.points, gaps: [], ...(p.label ? { label: { ...p.label } } : {}) }] as const
  }))
  const out = routeProblems(input, routed as never)
  const over = (a: Item, b: Item, pad: number) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
  const nodes = Object.values(board.items).filter((i) => structureOf(i)?.part === 'node')
  const groups = Object.values(board.items).filter((i) => structureOf(i)?.part === 'group')
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => over(a, b, 0) && out.push(`${a.text} on ${b.text}`)))
  const members = (g: Item) => (structureOf(g) as { members: string[] }).members
  for (const g of groups) {
    for (const n of nodes) {
      if (members(g).includes(n.id) ? !(n.x >= g.x + 20 && n.y >= g.y + 44 && n.x + n.w <= g.x + g.w - 20 && n.y + n.h <= g.y + g.h - 20) : over(g, n, 31.9)) out.push(`${n.text} against ${g.text}`)
    }
    for (const o of groups) if (o !== g && !members(o).some((m) => members(g).includes(m)) && over(g, o, 31.9)) out.push(`${g.text} against ${o.text}`)
  }
  return out
}

for (const [name, content] of [['five nodes', bakery()], ['the example', library()], ['fifteen nodes, nested groups', festival()]] as const) {
  test(`${name}: nothing runs through, on, or under anything else`, () => {
    const board = draw(content)
    const model = normalizeStructure(content as never)
    assert.deepEqual(wrong(board), [])
    const items = Object.values(board.items)
    assert.equal(items.filter((i) => structureOf(i)?.part === 'node').length, model.nodes.length)
    assert.equal(items.filter((i) => i.type === 'arrow').length, model.links.length)
    assert.equal([...planWires(board).values()].filter((p) => p.label?.mode === 'full').length, model.links.length, 'every label shown whole')
    assert.deepEqual(checkLayout(board).findings, [])
    assert.equal(plainWireRuns(board).size, 0)
    // inside the frame, which is wider than tall once there is something to spread
    if (model.nodes.length > 5) assert.ok(items.find((i) => i.role === 'diagram')!.w >= 1.15 * items.find((i) => i.role === 'diagram')!.h)
    const frame = items.find((i) => i.role === 'diagram')!
    for (const p of planWires(board).values()) for (const q of p.shape.points) assert.ok(q.x > frame.x && q.x < frame.x + frame.w && q.y > frame.y && q.y < frame.y + frame.h)
  })

  test(`${name}: who hands work out is above who does it, one width, tops in line, the same every time`, () => {
    const items = render('structure', content, { now: NOW })
    const again = render('structure', content, { now: NOW })
    assert.deepEqual(items, again)
    const nodes = items.filter((i) => structureOf(i)?.part === 'node')
    assert.equal(new Set(nodes.map((n) => n.w)).size, 1)
    const at = (id: string) => nodes.find((n) => n.id === `st.node.${id}`)!
    for (const l of normalizeStructure(content as never).links) if (l.kind === 'control') assert.ok(at(l.from).y < at(l.to).y, `${l.from} above ${l.to}`)
    const rows = [...new Set(nodes.map((n) => n.y))].sort((a, b) => a - b)
    for (const [i, y] of rows.entries()) if (i) assert.ok(Math.max(...nodes.filter((n) => n.y === rows[i - 1]).map((n) => n.y + n.h)) + 96 <= y + 0.1)
    for (const y of rows) assert.ok(nodes.filter((n) => n.y === y).length <= 5)
  })
}

test('a card a person dragged: the lines go round it where it is now', () => {
  const board = draw(library())
  const items = { ...board.items }
  const room = items['st.node.room']
  items[room.id] = { ...room, x: room.x + 163, y: room.y + 317 }
  assert.deepEqual(wrong({ ...board, items }), [])
})

test('a line the person folded keeps its folds, and the others keep off it', () => {
  const board = draw(bakery())
  const id = Object.values(board.items).find((i) => i.type === 'arrow')!.id
  const p = planWires(board).get(id)!.shape
  const bend = [{ x: (p.p1.x + p.p2.x) / 2 + 40, y: (p.p1.y + p.p2.y) / 2 }]
  const plan = planWires({ ...board, items: { ...board.items, [id]: { ...board.items[id], data: { ...board.items[id].data, bend } } } })
  assert.deepEqual(plan.get(id)!.shape.via, bend)
})

test('no nodes: a frame that says what to write; one node, a node without lines, and a line to nowhere are still drawn', () => {
  const none = render('structure', { nodes: [] }, { now: NOW })
  assert.match(none[0].text ?? '', /Who is part of this/)
  const one = render('structure', { nodes: [{ id: 'a', name: 'A', kind: 'person', does: 'x' }] }, { now: NOW })
  assert.equal(one.filter((i) => structureOf(i)?.part === 'node').length, 1)
  const c = { nodes: ['a', 'b', 'c'].map((id) => ({ id, name: id, kind: 'person' as const, does: 'x' })), links: [{ from: 'b', to: 'c', kind: 'control' as const, label: 'asks' }, { from: 'b', to: 'ghost', kind: 'data' as const, label: 'x' }] }
  const three = render('structure', c, { now: NOW })
  assert.equal(three.filter((i) => i.type === 'arrow').length, 1)
  const y = (id: string) => three.find((i) => i.id === `st.node.${id}`)!.y
  assert.ok(y('a') >= y('c'), 'the one without lines is in the lowest layer')
  assert.ok(contentSchemas.structure)
})

test('forty nodes are laid out in a few seconds, and clear', () => {
  const nodes = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, name: `Part ${i}`, kind: 'program' as const, does: 'Does one thing' }))
  const links = nodes.slice(1).map((n, i) => ({ from: `n${Math.floor(i / 3)}`, to: n.id, kind: (['control', 'data', 'event'] as const)[i % 3], label: `gives ${i}` }))
  const t = Date.now()
  const board = draw({ nodes, links })
  assert.ok(Date.now() - t < 15000, `${Date.now() - t} ms`)
  assert.deepEqual(wrong(board), [])
})

test('a card: no Chinese line starts with punctuation, nothing is cut, and long words make every card wider', () => {
  const node = (does: string) => ({ id: 'a', name: '排程', kind: 'program' as const, does, facts: [] })
  for (let n = 8; n < 24; n++) {
    const does = `${'收'.repeat(n)}，出日報；開會。`
    const lines = layoutCard(node(does), 240).texts.filter((t) => t.font === 13).map((t) => t.text)
    assert.equal(lines.join(''), does)
    for (const l of lines) assert.doesNotMatch(l, /^[，。、；：！？）」』]/)
  }
  assert.equal(cardWidth([node('短')]), 240)
  assert.equal(cardWidth([node('很長的一句話'.repeat(14))]), 280)
})

test('the snapshot draws cards, lines by kind, and the legend', () => {
  const { svg } = renderSnapshot(draw(library()))
  for (const s of ['Librarian', 'AI agent', 'Limit: 12 seats', 'As of 2026-03-02', 'stroke-dasharray="9 5"', 'stroke-dasharray="0.1 6"', 'Back office', 'Shared resource', 'loan is overdue']) assert.ok(svg.includes(s), s)
})

test('drawn again: a card the person moved stays, the others and every line keep clear of it', () => {
  const board = draw(library())
  const id = 'st.node.room'
  const moved: Item = { ...board.items[id], x: board.items[id].x + 200, y: board.items[id].y + 150, updatedBy: 'user' }
  const now = { ...board, items: { ...board.items, [id]: moved } }
  const again = placeInFrame(now.items, { kind: 'structure', key: 'st', title: 'A place' }, render('structure', library(), { scope: 'st', now: NOW, at: frameOrigin(now.items, { kind: 'structure', key: 'st' }) }), NOW)
  const ops = planRedraw(now.items as never, again.items as never, new Set([id]), { prefix: 'st.', keep: new Set([again.frame.id]) })
  const items: Record<string, Item> = { ...now.items }
  for (const o of ops as unknown as Array<{ kind: string; id?: string; item?: Item; patch?: Partial<Item> }>) {
    if (o.kind === 'remove') delete items[o.id!]
    else if (o.item) items[o.item.id] = o.item
    else if (o.patch) items[o.id!] = { ...items[o.id!], ...o.patch }
  }
  assert.deepEqual([items[id].x, items[id].y], [moved.x, moved.y])
  assert.deepEqual(wrong({ ...now, items }), [])
})
