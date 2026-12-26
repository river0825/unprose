// A plain arrow (no folds) is checked on the route the page draws for it: the layout check used to look only at
// domain-story lines and at lines folded by hand, so an arrow running through a card was "nothing to report".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Board, Item } from '../src/model.js'
import { checkLayout } from '../src/layoutCheck.js'

const now = '2026-12-25T00:00:00Z'
const base = { createdBy: 'agent' as const, updatedBy: 'agent' as const, updatedAt: now }
const card = (id: string, x: number, y: number, w = 200, h = 100): Item => ({ ...base, id, type: 'card', x, y, w, h, text: id }) as Item
const wire = (id: string, from: string, to: string, data?: Record<string, unknown>): Item => ({ ...base, id, type: 'arrow', x: 0, y: 0, w: 0, h: 0, from, to, ...(data ? { data } : {}) }) as Item
const boardOf = (items: Item[]): Board => ({ id: 'b', title: 't', kind: 'freeform', seq: 1, createdAt: now, updatedAt: now, items: Object.fromEntries(items.map((i) => [i.id, i])) }) as unknown as Board
const through = (items: Item[]) => checkLayout(boardOf(items)).findings.filter((f) => f.kind === 'wire-through')

test('a plain arrow whose chosen sides take it through a card is reported, with the card', () => {
  const found = through([card('a', 0, 0), card('mid', 400, 0), card('z', 800, 0), wire('w', 'a', 'z', { fromSide: 'right', toSide: 'left' })])
  assert.equal(found.length, 1)
  assert.equal(found[0].id, 'w')
  assert.deepEqual(found[0].others, ['mid'])
  assert.match(found[0].message, /wire card "a" → card "z" runs through card "mid"/)
})

test('a plain arrow the page takes round the card is not reported', () => {
  assert.deepEqual(through([card('a', 0, 0), card('mid', 400, 0), card('z', 800, 0), wire('w', 'a', 'z')]), [])
})

test('an arrow with a clear way is not reported, nor for its own two ends', () => {
  assert.deepEqual(through([card('a', 0, 0), card('z', 400, 300), wire('w', 'a', 'z', { fromSide: 'right', toSide: 'left' })]), [])
})
