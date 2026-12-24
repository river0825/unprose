// A new comment's card that opens off the screen brings the board along, and only then (web/src/flow/moveIntoView.ts, Q1093).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moveIntoView } from '../web/src/flow/moveIntoView.js'

const area = { left: 50, top: 60, right: 390, bottom: 660 }
const box = (left: number, top: number, w = 150, h = 160) => ({ left, top, right: left + w, bottom: top + h })

test('a card in view leaves the board where it is', () => {
  assert.deepEqual(moveIntoView(box(100, 100), area), [0, 0])
  assert.deepEqual(moveIntoView(box(240, 500), area), [0, 0])
})
test('a card past an edge moves the board just enough', () => {
  assert.deepEqual(moveIntoView(box(332, 100), area), [-104, 0])
  assert.deepEqual(moveIntoView(box(20, 40), area), [42, 32])
  assert.deepEqual(moveIntoView(box(100, 600), area), [0, -112])
})
test('what covers the board is not in view', () => {
  assert.deepEqual(moveIntoView(box(100, 300), area, { head: 0, low: 300 }), [0, -112])
})
test('a card larger than the area shows its start', () => {
  assert.deepEqual(moveIntoView(box(60, 100, 400), area), [2, 0])
})
