// A structure on a phone: what a link selects, Undo after a reload, and the cards shown above the panel.
import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, type RunningServer } from '../src/server.js'
import { MemoryBoardRepository } from '../src/adapters/boards/index.js'
import { applyOps, type Change } from '../src/model.js'
import { draw, emptyBoard } from './structureBoard.js'
import { bakery } from './fixtures-structure.js'
import { landing, openedOn } from '../web/src/landing.js'
import { invert } from '../web/src/invert.js'
import { deletionOf, entryOf, putBack, readUndo, writeUndo } from '../web/src/undoKept.js'
import { withNeighbours } from '../web/src/diagrams/structurePanel.js'
import { abovePanel, allShown } from '../web/src/flow/fitAround.js'

const b = draw(emptyBoard(), bakery(), 'bakery-structure')
const card = (name: string) => Object.values(b.items).find((i) => i.type === 'card' && i.text === name)!
const tab = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
}
const change = (seq: number): Change => ({ seq, ts: '', author: 'user', ops: [{ kind: 'remove', id: 'x' }], before: {} }) as Change

test('a link to a diagram selects nothing on a phone: the panel is about it, the bin has nothing to delete', () => {
  const frame = 'diagram.bakery-structure'
  assert.deepEqual(landing(b, [frame], true), { select: [], about: frame })
  assert.deepEqual(landing(b, [frame], false), { select: [frame] }, 'a wide screen as before')
  assert.deepEqual(landing(b, [card('Till').id], true), { select: [card('Till').id] }, 'one card is what was asked for')
})

test('a reload keeps what can be undone and redone, without the changes themselves', () => {
  const s = tab()
  writeUndo('b1', { undo: [entryOf(change(4), 'moved'), entryOf(change(7), 'deleted 16 items')], redo: [entryOf(change(6), 'typed')] }, s)
  assert.ok(![...s.m.values()].join().includes('ops'), 'only which change it was')
  assert.deepEqual(readUndo('b1', 7, s), { undo: [{ seq: 4, label: 'moved' }, { seq: 7, label: 'deleted 16 items' }], redo: [{ seq: 6, label: 'typed' }] })
  assert.deepEqual(readUndo('b2', 7, s), { undo: [], redo: [] }, 'another board has its own')
  assert.deepEqual(readUndo('b1', 5, s).undo.map((e) => e.seq), [4], 'a change the board has not had is left out')
  writeUndo('b1', { undo: [], redo: [] }, s)
  assert.equal(s.m.size, 0)
})

test('a broken or blocked store is no stack, not an error', () => {
  const s = tab()
  s.setItem('unprose.undo.b1', '{"undo":[null,{"seq":"2"},{"seq":1}],"redo":5}')
  assert.deepEqual(readUndo('b1', 9, s), { undo: [], redo: [] })
  s.setItem('unprose.undo.b1', 'not json')
  assert.deepEqual(readUndo('b1', 9, s), { undo: [], redo: [] })
  const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('full') }, removeItem: () => undefined }
  assert.deepEqual(readUndo('b1', 9, blocked), { undo: [], redo: [] })
  writeUndo('b1', { undo: [entryOf(change(1), 'x')], redo: [] }, blocked)
})

test('one that could not be undone now goes back to its place', () => {
  assert.deepEqual(putBack([entryOf(change(3), 'a'), entryOf(change(9), 'c')], entryOf(change(5), 'b')).map((e) => e.seq), [3, 5, 9])
})

test('a link to what this tab deleted: the change is found, to offer Undo with the message', async () => {
  const gone = { ...change(8), before: { x: { id: 'x', text: 'Corner bakery' } } } as unknown as Change
  const asked: number[] = []
  const ask = async (seq: number) => (asked.push(seq), seq === 8 ? gone : { ...change(seq), ops: [] })
  const entries = [1, 2, 3, 4, 5, 8, 9].map((seq) => ({ seq, label: '' }))
  assert.deepEqual(await deletionOf(entries, 'x', ask), { seq: 8, name: 'Corner bakery' })
  assert.deepEqual(asked, [9, 8], 'the latest first, and no more than needed')
  asked.length = 0
  assert.equal(await deletionOf(entries, 'other', ask), undefined)
  assert.equal(asked.length, 5, 'not the whole stack')
})

test('the panel closed after a tap on the empty board: still the structure it was opened on', () => {
  assert.equal(openedOn([], undefined, 'f'), 'f')
  assert.equal(openedOn(['card'], 'g', 'f'), 'g')
  assert.equal(openedOn(['sticky'], undefined, 'f'), undefined, 'something else was selected since')
})

const store = new MemoryBoardRepository()
let srv: RunningServer
before(async () => void (srv = await startServer({ port: 0, host: '127.0.0.1', store, webDist: '/nonexistent' })))
after(() => srv.close())

test('a whole diagram deleted, then the page reloaded: the canvas gives the change back and it is undone in full', async () => {
  const id = store.create({ title: 'phone', kind: 'freeform' }).id
  store.apply(id, Object.values(b.items).map((item) => ({ kind: 'add' as const, item })), 'agent')
  const was = structuredClone(store.get(id)!.items)
  const gone = store.apply(id, Object.keys(was).map((i) => ({ kind: 'remove' as const, id: i })), 'user')
  store.apply(id, [{ kind: 'add', item: { id: 'later', type: 'sticky', x: 0, y: 0, w: 10, h: 10 } as never }], 'agent')
  const r = (await (await fetch(`${srv.url}/api/boards/${id}/changes?seq=${gone.seq}`)).json()) as { changes: Change[] }
  assert.deepEqual(r.changes.map((c) => c.seq), [gone.seq], 'that change only, not what came after')
  const now = store.get(id)!
  const { ops, skipped } = invert(r.changes[0], now)
  assert.equal(skipped.length, 0)
  const back = applyOps(now, ops, 'user').board.items
  assert.deepEqual(Object.keys(back).sort(), [...Object.keys(was), 'later'].sort())
  const none = (await (await fetch(`${srv.url}/api/boards/${id}/changes?seq=999`)).json()) as { changes: Change[] }
  assert.deepEqual(none.changes, [])
  assert.equal((await fetch(`${srv.url}/api/boards/${id}/changes?seq=x`)).status, 400)
})

test('a card with the cards it is directly connected to, each once', () => {
  const names = (n: string) => withNeighbours(b, card(n).id).map((i) => b.items[i].text)
  assert.deepEqual(names('Till'), ['Till', 'Dough planner'])
  assert.deepEqual(names('Dough planner').sort(), ['Baker', 'Dough planner', 'Flour mill', 'Till'], 'the baker, on two lines, once')
  assert.deepEqual(withNeighbours(b, 'gone'), [])
})

test('shown above a phone’s panel: all of them, whole', () => {
  const pane = { w: 345, h: 789 }
  const room = abovePanel(464)
  const at = { x: 0, y: 0, zoom: 1 }
  assert.ok(allShown([{ x: 20, y: 20, w: 100, h: 60 }, { x: 200, y: 200, w: 100, h: 60 }], at, pane, room))
  assert.ok(!allShown([{ x: 20, y: 20, w: 100, h: 60 }, { x: 200, y: 300, w: 100, h: 60 }], at, pane, room), 'one is under the panel')
  assert.ok(!allShown([{ x: -20, y: 20, w: 100, h: 60 }], at, pane, room), 'one is cut off at the side')
  assert.ok(!allShown([], at, pane, room), 'nothing to show is not shown')
})
