// A change the canvas did not take is taken off the page again (web/src/unsaved.ts, Q1113): offline, the page used to
// keep showing what was never saved.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps, type Board, type Item } from '../src/model.js'
import { applyOptimistic, overlay, readOutbox, takeBack, unsavedIds, writeOutbox, type Pending } from '../web/src/unsaved.js'
import { isOffline, notSent, whyNot } from '../web/src/saveError.js'

const item = (id: string, text: string, type: Item['type'] = 'sticky'): Item => ({ id, type, x: 0, y: 0, w: 120, h: 120, text, createdBy: 'user', updatedBy: 'user', updatedAt: '2026-12-24T00:00:00.000Z' })
const board = (...items: Item[]): Board => ({ id: 'b', title: 'T', kind: 'freeform', seq: 4, items: Object.fromEntries(items.map((i) => [i.id, i])), createdAt: 'x', updatedAt: 'x' }) as Board

test('a reply that did not go through leaves the thread as it was', () => {
  const b = board(item('c1', 'Root', 'comment'))
  const { board: shown, applied } = applyOptimistic(b, [{ kind: 'add', item: { ...item('c2', 'not sent', 'comment'), parent: 'c1' } }])
  assert.ok(shown.items.c2)
  const back = takeBack(shown, applied)
  assert.equal(back.items.c2, undefined)
  assert.equal(back.items.c1.text, 'Root')
})

test('an edit that did not go through shows the old text again', () => {
  const b = board(item('s1', 'old'))
  const { board: shown, applied } = applyOptimistic(b, [{ kind: 'update', id: 's1', patch: { text: 'new' } }])
  assert.equal(shown.items.s1.text, 'new')
  assert.equal(takeBack(shown, applied).items.s1.text, 'old')
})

test('a removal that did not go through brings the item back', () => {
  const b = board(item('s1', 'kept'))
  const { board: shown, applied } = applyOptimistic(b, [{ kind: 'remove', id: 's1' }])
  assert.equal(shown.items.s1, undefined)
  assert.equal(takeBack(shown, applied).items.s1.text, 'kept')
})

test('what changed again meanwhile is left alone', () => {
  const b = board(item('s1', 'old'), item('s2', 'two'))
  const { board: shown, applied } = applyOptimistic(b, [
    { kind: 'update', id: 's1', patch: { text: 'mine' } },
    { kind: 'update', id: 's2', patch: { text: 'mine too' } },
  ])
  // the agent's change to s2 arrived before the failure did
  const later = applyOps(shown, [{ kind: 'update', id: 's2', patch: { text: 'agent' } }], 'agent').board
  const back = takeBack(later, applied)
  assert.equal(back.items.s1.text, 'old')
  assert.equal(back.items.s2.text, 'agent')
})

test('nothing applied, nothing to take back', () => {
  const b = board(item('s1', 'x'))
  const { board: shown, applied } = applyOptimistic(b, [])
  assert.equal(takeBack(shown, applied), shown)
})

test('offline edits stay on top of a snapshot from the canvas, and are marked', () => {
  const server = board(item('s1', 'old'), item('s2', 'two'))
  const outbox: Pending[] = [
    { ops: [{ kind: 'update', id: 's1', patch: { text: 'typed offline' } }], note: 'edited', undoable: true },
    { ops: [{ kind: 'add', item: item('s3', 'new offline') }], note: 'added', undoable: true },
  ]
  const shown = overlay(server, outbox)
  assert.equal(shown.items.s1.text, 'typed offline')
  assert.equal(shown.items.s3.text, 'new offline')
  assert.equal(shown.items.s2.text, 'two')
  assert.deepEqual([...unsavedIds(outbox)].sort(), ['s1', 's3'])
  // sent again, the add keeps its id: the canvas writes it over, it does not become two
  const twice = overlay(shown, outbox)
  assert.equal(Object.keys(twice.items).length, 3)
})

test('the outbox outlives a reload of the tab, and an empty one leaves nothing behind', () => {
  const kept = new Map<string, string>()
  const mem = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
  const outbox: Pending[] = [{ ops: [{ kind: 'update', id: 's1', patch: { text: 'x' } }], note: 'edited', undoable: true }]
  writeOutbox('b', outbox, mem)
  assert.deepEqual(readOutbox('b', mem), outbox)
  assert.deepEqual(readOutbox('other', mem), [])
  writeOutbox('b', [], mem)
  assert.equal(kept.size, 0)
  kept.set('unprose.outbox.b', 'not json')
  assert.deepEqual(readOutbox('b', mem), [])
})

test('a fetch that got no answer is "offline", in words a person can act on', () => {
  assert.equal(isOffline(new TypeError('Load failed')), true)
  assert.equal(isOffline(new Error('Failed to fetch')), true)
  assert.equal(whyNot(new TypeError('NetworkError when attempting to fetch resource.')), 'offline')
  assert.equal(whyNot(new Error('403 Forbidden: read-only')), 'readOnly')
  assert.deepEqual(whyNot(new Error('409 Conflict: not the holder')), { message: 'Conflict: not the holder' })
  assert.equal(notSent('offline'), "Not sent — you're offline. Your text is kept here.")
  assert.ok(!notSent('offline').includes('Load failed'))
})
