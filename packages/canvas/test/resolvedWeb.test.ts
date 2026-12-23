// Resolved threads on the page (docs/canvas.md "Resolved threads"): what the board draws, what the panel lists, undo, the
// page's own copy of a change before the canvas answers, the copied picture, and a reply that is typed but not sent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps, type Board, type Item, type Op } from '../src/model.js'
import { resolvedMark, stampResolved } from '../src/resolved.js'
import { drawnOps, invert } from '../web/src/invert.js'
import { hasComments, notesShown, NOTES_MODES } from '../web/src/flow/notesView.js'
import { captureIds } from '../web/src/flow/captureIds.js'
import { draftOf, holdDraft, isHeld, noteDraft } from '../web/src/flow/replyDrafts.js'
import { aboutLine, couldNot, resolverName, threadTitle } from '../web/src/flow/resolvedView.js'
import { allChats, chatsFor, isResolved } from '../web/src/inspector/chat.js'
import { anchoredOn } from '../web/src/inspector/anchor.js'

const T0 = '2026-12-23T01:00:00.000Z'
const T1 = '2026-12-23T02:00:00.000Z'
const MARK = { by: 'person', at: T0 }
const it = (id: string, patch: Partial<Item> = {}): Item => ({ id, type: 'sticky', x: 0, y: 0, w: 160, h: 64, text: id, createdBy: 'user', updatedBy: 'user', updatedAt: T0, ...patch })
const note = (id: string, target: string | undefined, patch: Partial<Item> = {}): Item => it(id, { type: 'comment', ...(target ? { target } : {}), ...patch })
const boardOf = (...items: Item[]): Board => ({ id: 'b', title: 'b', kind: 'freeform', seq: 1, createdAt: T0, updatedAt: T0, items: Object.fromEntries(items.map((i) => [i.id, i])) }) as Board
const none = new Set<string>()

const done = boardOf(it('s1'), note('c1', 's1', { data: { resolved: MARK } }), note('r1', 'c1'), note('c2', 's1'))

/** What the canvas does with ops from this page: stamp, merge a comment's data (null removes a key; routing.ts stampRouting), apply; returns the change as it is echoed. */
function canvas(board: Board, ops: Op[], ts: string) {
  const stamped = stampResolved(board, ops, 'person', 'user', ts).map((op): Op => {
    const cur = op.kind === 'update' ? board.items[op.id] : undefined
    if (op.kind !== 'update' || cur?.type !== 'comment' || !op.patch.data) return op
    return { ...op, patch: { ...op.patch, data: Object.fromEntries(Object.entries({ ...cur.data, ...op.patch.data }).filter(([, v]) => v !== null)) } }
  })
  const r = applyOps(board, stamped, 'user', ts)
  const ids = stamped.map((o) => (o.kind === 'add' ? o.item.id : o.id))
  return { board: r.board, change: { ops: stamped, ts, before: Object.fromEntries(ids.map((i) => [i, board.items[i] ?? null])) } }
}

test('a resolved thread is hidden under every Comments switch, remembered as open or not; opened for now it is drawn', () => {
  for (const mode of NOTES_MODES) {
    const shown = notesShown(done, { mode, open: new Set(['c1']), expanded: none, editing: null })
    assert.equal(shown.get('c1'), 'hidden', mode)
    assert.equal(notesShown(done, { mode, open: none, expanded: new Set(['c1']), editing: null }).get('c1'), 'open', mode)
  }
  assert.equal(notesShown(done, { mode: 'all', open: none, expanded: none, editing: null }).get('c2'), 'badge', 'the other thread is as it was')
})

test('the same board without the field draws the same threads as before', () => {
  const old = boardOf(it('s1'), note('c1', 's1'), note('r1', 'c1'), note('c2', 's1'))
  const shown = notesShown(old, { mode: 'all', open: new Set(['c1']), expanded: none, editing: null })
  assert.deepEqual([...shown], [['c1', 'open'], ['c2', 'badge']])
})

test('a mark on a proposal or a TODO changes nothing in how it is drawn', () => {
  const view = { mode: 'all' as const, open: none, expanded: none, editing: null }
  const edit = { discuss: { edit: { file: 'x.yaml', diff: '@@' } } }
  const applied = note('a1', 'prop_a', { id: 'applied.1', createdBy: 'agent', text: 'Applied to x.yaml' })
  for (const [data, more] of [[edit, []], [edit, [applied]], [{ todo: { state: 'open' } }, []]] as Array<[Item['data'], Item[]]>) {
    const plain = notesShown(boardOf(it('s1'), note('prop_a', 's1', { data }), ...more), view).get('prop_a')
    const marked = notesShown(boardOf(it('s1'), note('prop_a', 's1', { data: { ...data, resolved: MARK } }), ...more), view).get('prop_a')
    assert.ok(plain)
    assert.equal(marked, plain)
  }
})

test('the Comments switch is there for threads that are not resolved', () => {
  assert.ok(hasComments(done))
  assert.ok(!hasComments(boardOf(it('s1'), note('c1', 's1', { data: { resolved: MARK } }), note('r1', 'c1'))))
})

test('the panel: resolved chats are told apart, and chatsFor still finds them', () => {
  assert.deepEqual(allChats(done).filter(isResolved).map((c) => c.root.id), ['c1'])
  assert.deepEqual(allChats(done).filter((c) => !isResolved(c)).map((c) => c.root.id), ['c2'])
  assert.deepEqual(chatsFor(done, ['s1']).map((c) => c.root.id).sort(), ['c1', 'c2'])
})

test('the words of a row: title, who, what it is about', () => {
  assert.equal(threadTitle(note('c', 's1', { text: '\n  Should  this retry?\nmore' })), 'Should this retry?')
  assert.equal(threadTitle(note('c', 's1', { text: '' })), 'Untitled comment')
  assert.equal(resolverName(MARK), 'you')
  const line = (b: Board) => aboutLine(b, allChats(b)[0])
  assert.equal(line(boardOf(it('s1', { text: 'Charge card' }), note('c', 's1'))), 'About Charge card')
  assert.equal(line(boardOf(it('s1', { text: 'Charge card' }), note('c', 's1'), note('r', 'c'))), 'About Charge card, 1 reply')
  assert.equal(line(boardOf(note('c', undefined), note('r', 'c'), note('q', 'c'))), 'About the whole board, 2 replies')
  assert.equal(line(boardOf(note('c', 'gone'))), 'About an item no longer on the board')
  assert.match(couldNot('resolve', true), /read-only/)
  assert.match(couldNot('reopen', false), /reopen the thread\. Check your connection/)
})

test('a file\'s lines leave resolved comments out', () => {
  const anchor = { file: 'a.md', line: 1, quote: 'x' }
  const b = boardOf(it('s1'), note('c1', 's1', { data: { anchor, resolved: MARK } }), note('c2', 's1', { data: { anchor } }))
  assert.deepEqual(anchoredOn(b, { file: 'a.md' }).map((c) => c.item.id), ['c2'])
})

test('a copied picture never has a resolved thread, even one opened and selected', () => {
  const frame = it('f', { type: 'frame', w: 900, h: 900 })
  const b = boardOf(frame, it('s1', { parent: 'f' }), note('c1', 's1', { parent: 'f', data: { resolved: MARK } }), note('c2', 's1', { parent: 'f' }))
  const { nodes } = captureIds(b, ['f', 'c1'])
  assert.ok(nodes.has('s1') && nodes.has('c2'))
  assert.ok(!nodes.has('c1'))
})

test('undo of resolving reopens, undo of that resolves again, and other data on the comment is kept', () => {
  const open = boardOf(it('s1'), note('c1', 's1', { data: { seenBy: ['user'] } }))
  const a = canvas(open, [{ kind: 'update', id: 'c1', patch: { data: { resolved: true } } }], T0)
  assert.ok(resolvedMark(a.board.items.c1))
  const undo = invert(a.change, a.board)
  const b = canvas(a.board, undo.ops, T1)
  assert.equal(resolvedMark(b.board.items.c1), undefined)
  assert.deepEqual(b.board.items.c1.data?.seenBy, ['user'])
  const c = canvas(b.board, invert(b.change, b.board).ops, T1)
  assert.deepEqual(resolvedMark(c.board.items.c1), { by: 'person', at: T1 })
})

test('undo of a reply sent with Resolve takes both back; redo puts both back', () => {
  const open = boardOf(it('s1'), note('c1', 's1'))
  const a = canvas(open, [{ kind: 'add', item: note('r1', 'c1', { data: { resolve: true } }) }], T0)
  assert.ok(resolvedMark(a.board.items.c1) && a.board.items.r1)
  const b = canvas(a.board, invert(a.change, a.board).ops, T1)
  assert.equal(resolvedMark(b.board.items.c1), undefined)
  assert.equal(b.board.items.r1, undefined)
  const c = canvas(b.board, invert(b.change, b.board).ops, T1)
  assert.ok(resolvedMark(c.board.items.c1) && c.board.items.r1)
})

test('undo of deleting a resolved thread, or a reply in one, brings it back resolved', () => {
  for (const ids of [['c1', 'r1'], ['r1', 'c1'], ['r1']]) {
    const a = canvas(done, ids.map((id) => ({ kind: 'remove', id }) as Op), T0)
    const b = canvas(a.board, invert(a.change, a.board).ops, T1)
    assert.ok(b.board.items.r1 && resolvedMark(b.board.items.c1), ids.join())
  }
})

test('undo of another change to a comment leaves it resolved or open as it is now', () => {
  const open = boardOf(it('s1'), note('c1', 's1', { data: { seenBy: ['user'] } }))
  const moved = canvas(open, [{ kind: 'update', id: 'c1', patch: { x: 500 } }], T0)
  const resolved = canvas(moved.board, [{ kind: 'update', id: 'c1', patch: { data: { resolved: true } } }], T1)
  const b = canvas(resolved.board, invert(moved.change, resolved.board).ops, T1)
  assert.equal(b.board.items.c1.x, 0)
  assert.ok(resolvedMark(b.board.items.c1))
})

test('undo leaves a thread the agent changed since', () => {
  const a = canvas(boardOf(it('s1'), note('c1', 's1')), [{ kind: 'update', id: 'c1', patch: { data: { resolved: true } } }], T0)
  a.board.items.c1 = { ...a.board.items.c1, updatedBy: 'agent', updatedAt: T1 }
  assert.deepEqual(invert(a.change, a.board), { ops: [], skipped: ['c1'] })
})

test('before the canvas answers the page draws what it will say: a reply reopens, data is merged, a refusal is left to the canvas', () => {
  const draw = (b: Board, ops: Op[]) => applyOps(b, drawnOps(b, ops, T1), 'user', T1).board
  assert.equal(resolvedMark(draw(done, [{ kind: 'add', item: note('r2', 'c1') }]).items.c1), undefined)
  const read = draw(boardOf(it('s1'), note('c1', 's1', { data: { discuss: { model: 'x' } } })), [{ kind: 'update', id: 'c1', patch: { data: { seenBy: ['user'] } } }])
  assert.deepEqual(read.items.c1.data, { discuss: { model: 'x' }, seenBy: ['user'] })
  const proposal = boardOf(it('s1'), note('prop_a', 's1', { data: { discuss: { edit: { file: 'x.yaml', diff: '@@' } } } }))
  const ops: Op[] = [{ kind: 'update', id: 'prop_a', patch: { data: { resolved: true } } }]
  assert.equal(drawnOps(proposal, ops), ops)
})

test('a reply being typed is kept per thread, and a press on Resolve holds it for a moment', () => {
  assert.equal(draftOf('t'), '')
  holdDraft('t', 1000)
  assert.ok(!isHeld('t', 1001), 'nothing typed: nothing to hold')
  noteDraft('t', ' ok, once ')
  assert.equal(draftOf('t'), 'ok, once')
  assert.ok(!isHeld('t', 1001))
  holdDraft('t', 1000)
  assert.ok(isHeld('t', 1500))
  noteDraft('t', 'ok, once more')
  assert.ok(isHeld('t', 1500), 'typing on does not let it go')
  assert.ok(!isHeld('t', 9000))
  noteDraft('t', '')
  assert.ok(!isHeld('t', 1500))
  assert.equal(draftOf('t'), '')
})
