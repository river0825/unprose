// What the panel's Chat is about, with a comment selected (web/src/inspector/chat.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Board, Item } from '../src/model.js'
import { chatSelection, pickedThread } from '../web/src/inspector/chat.js'

const item = (id: string, type: string, more: object = {}) => ({ id, type, x: 0, y: 0, w: 10, h: 10, createdBy: 'user', updatedBy: 'user', updatedAt: '2026-01-01T00:00:00Z', ...more }) as unknown as Item
const board = { items: Object.fromEntries([
  item('s1', 'sticky'), item('s2', 'sticky'),
  item('c1', 'comment', { target: 's1', text: 'why?' }), item('r1', 'comment', { target: 'c1', text: 'because' }),
  item('c2', 'comment', { target: 's1', text: 'both', data: { discuss: { model: 'opus', about: ['s1', 's2'] } } }),
  item('loose', 'comment', { text: 'the board' }),
].map((i) => [i.id, i])) } as unknown as Board
const ids = (selected: string[]) => chatSelection(board, selected).map((i) => i.id)

test('a selected comment, or a reply, stands for what its thread is about', () => {
  assert.deepEqual(ids(['c1']), ['s1'])
  assert.deepEqual(ids(['r1']), ['s1'])
  assert.deepEqual(ids(['c2']), ['s1', 's2'])
  assert.deepEqual(ids(['loose']), [])
  assert.deepEqual(ids(['s1', 'c1']), ['s1'])
})

test('the thread to open: only when one comment alone is selected', () => {
  assert.equal(pickedThread(board, ['r1']), 'c1')
  assert.equal(pickedThread(board, ['loose']), 'loose')
  assert.equal(pickedThread(board, ['s1']), undefined)
  assert.equal(pickedThread(board, ['c1', 's2']), undefined)
})
