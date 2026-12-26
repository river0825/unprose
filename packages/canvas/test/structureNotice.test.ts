// What a phone says over the board about the structure on the screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draw, emptyBoard } from './structureBoard.js'
import { bakery, library } from './fixtures-structure.js'
import { noticeOf, structureOnScreen } from '../web/src/diagrams/structureNotice.js'

const b = draw(draw(emptyBoard(), library(), 'library-structure'), bakery(), 'bakery-structure')
const cards = Object.values(b.items).filter((i) => i.type === 'card')
const screen = { width: 390, height: 700 }
const at = (id: string, left: number, top = 0) => ({ id, left, top, width: 100, height: 60 })
const of = (c: (typeof cards)[number]) => (c.data!.structure as { of: string }).of
const [book, bread] = [cards.filter((c) => of(c) === 'library-structure'), cards.filter((c) => of(c) === 'bakery-structure')]

test('the structure that takes most of the screen, not one at its edge', () => {
  const found = structureOnScreen(b.items, [at(book[0].id, 100), at(bread[0].id, 380)], screen)
  assert.ok(found)
  assert.equal(found, structureOnScreen(b.items, [at(book[1].id, 0)], screen))
  assert.notEqual(found, structureOnScreen(b.items, [at(bread[0].id, 0)], screen))
})

test('nothing while no card of a structure is on the screen', () => {
  assert.equal(structureOnScreen(b.items, [at(book[0].id, -200), at(book[1].id, 10, 900)], screen), '')
  assert.equal(structureOnScreen(b.items, [at('no-such-item', 0)], screen), '')
})

test('problems, a file that was never checked, or nothing to say', () => {
  assert.equal(noticeOf(8, false), '8 problems in this diagram')
  assert.equal(noticeOf(1, false), '1 problem in this diagram')
  assert.equal(noticeOf(0, true), 'Not checked: no file')
  assert.equal(noticeOf(0, false), undefined)
})
