// A structure diagram on the page: its lines are the ones planWires routes for the snapshot and the layout check, drawn
// without a course of their own, and a line a person folded is left to their folds.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frameOrigin, placeInFrame, render } from '../src/templates/index.js'
import { applyOps, emptyBoard } from './structureBoard.js'
import { planWires } from '../src/wireGeometry.js'
import { isStructureLink, structureOf } from '../src/structureWires.js'
import { boardToFlow, type StructureWirePlan } from '../web/src/flow/boardToFlow.js'
import { reuse, sameEdge } from '../web/src/flow/reuse.js'
import { holdUnselected } from '../web/src/flow/phoneDrag.js'
import { bakery, festival, library } from './fixtures-structure.js'
import type { Board } from '../src/model.js'

const NOW = '2026-05-01T00:00:00.000Z'
const draw = (board: Board, content: unknown, key: string): Board => {
  const at = frameOrigin(board.items, { kind: 'structure', key })
  return applyOps(board, placeInFrame(board.items, { kind: 'structure', key, title: 'A place' }, render('structure', content, { scope: key, now: NOW, at }), NOW).items)
}
const three = () => draw(draw(draw(emptyBoard(), library(), 'a'), bakery(), 'b'), festival(), 'c')
const flow = (b: Board) => boardToFlow(b, new Set(), new Set())
const lines = (b: Board) => flow(b).edges.filter((e) => isStructureLink(b, b.items[e.id]))
const plan = (e: { data?: unknown }) => (e.data as { structure?: StructureWirePlan }).structure

test('every line of three diagrams is drawn on the course planned for the snapshot, label and all', () => {
  const b = three()
  const planned = planWires(b)
  const es = lines(b)
  assert.equal(es.length, Object.values(b.items).filter((i) => i.type === 'arrow').length)
  for (const e of es) {
    const p = planned.get(e.id)!
    const c = plan(e)!.course!
    assert.deepEqual([c.d, c.points, c.label], [p.shape.d, p.shape.points, p.label], e.id)
    assert.ok(c.label, `${e.id} says what it passes on`)
    assert.equal(plan(e)!.kind, (structureOf(b.items[e.id]) as { kind: string }).kind)
    assert.equal(e.markerEnd, undefined) // ItemEdge draws the head
    assert.equal(e.className, 'st-wire')
  }
})

test('a folded line has no course: it runs through the folds', () => {
  const b = three()
  const id = lines(b)[0].id
  const it = b.items[id]
  const folded = applyOps(b, [{ ...it, data: { ...it.data, bend: [{ x: 5, y: 5 }] } }])
  const e = lines(folded).find((x) => x.id === id)!
  assert.equal(plan(e)!.course, undefined)
  assert.ok(plan(e)!.kind)
})

test('moving a card changes its own diagram’s lines only; an unrelated edit changes none', () => {
  const b = three()
  const before = lines(b)
  const same = reuse(before, lines({ ...b }), sameEdge)
  assert.ok(same.every((e, i) => e === before[i]))
  const card = Object.values(b.items).find((i) => structureOf(i)?.part === 'node' && structureOf(i)?.of === 'a')!
  const moved = applyOps(b, [{ ...card, x: card.x + 24, y: card.y + 16 }])
  const after = reuse(before, lines(moved), sameEdge)
  const changed = after.filter((e) => !before.includes(e)).map((e) => structureOf(moved.items[e.id])!.of)
  assert.ok(changed.length > 0)
  assert.deepEqual([...new Set(changed)], ['a'])
})

test('a line is read out by the names of its ends, its kind and its words, never by ids', () => {
  const b = three()
  for (const e of lines(b)) {
    const it = b.items[e.id]
    const name = (id?: string) => b.items[id!].text!.trim()
    assert.ok(e.ariaLabel?.startsWith(`${name(it.from)} → ${name(it.to)}. `), e.ariaLabel)
    assert.ok(e.ariaLabel!.endsWith(`: ${(it.label ?? '').trim()}`), e.ariaLabel)
  }
  const [first] = lines(b)
  assert.equal(sameEdge(first, { ...first, ariaLabel: 'renamed' }), false)
})

test('on a phone an unselected card of a structure is not dragged; a selected one and other items are', () => {
  const nodes = flow(three()).nodes
  const card = nodes.find((n) => structureOf(n.data.item)?.part === 'node')!
  const other = nodes.find((n) => !structureOf(n.data.item))!
  const cache = new WeakMap()
  assert.equal(holdUnselected(nodes, false, cache), nodes)
  const [held, picked, frame] = holdUnselected([card, { ...card, selected: true }, other], true, cache)
  assert.equal(held.draggable, false)
  assert.equal(picked.draggable, true)
  assert.equal(frame, other)
  assert.equal(holdUnselected([card], true, cache)[0], held)
  // a phone with the panel closed does not show which card is selected
  assert.equal(holdUnselected([{ ...card, selected: true }], true, cache, true)[0].draggable, false)
})
