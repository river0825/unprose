// Deleting a diagram takes all of it: the cards in its groups too, not only what is directly in the frame.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draw, emptyBoard } from './structureBoard.js'
import { bakery, library } from './fixtures-structure.js'
import { diagramOf } from '../src/model.js'
import { deletedWith } from '../web/src/flow/deletedWith.js'

const b = draw(draw(emptyBoard(), library(), 'library-structure'), bakery(), 'bakery-structure')
const inDiagram = (key: string) => Object.values(b.items).filter((i) => diagramOf(b, i)?.key === key).map((i) => i.id).sort()
const frame = Object.values(b.items).find((i) => i.type === 'frame' && i.role === 'diagram' && diagramOf(b, i)?.key === 'library-structure')!

test('a diagram with groups goes whole, and the one beside it stays', () => {
  assert.deepEqual([...deletedWith(b.items, [frame.id])].sort(), inDiagram('library-structure'))
})

test('one card takes its own lines and nothing else', () => {
  const card = Object.values(b.items).find((i) => i.type === 'card' && i.text === 'Librarian')!
  const gone = [...deletedWith(b.items, [card.id])].map((i) => b.items[i])
  assert.deepEqual(gone.filter((i) => i.type !== 'arrow'), [card])
  assert.ok(gone.every((i) => i === card || i.from === card.id || i.to === card.id))
})
