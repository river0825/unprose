// What an agent meets of a structure: its notes, the board as text, and the layout check when a person moves things.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { designFromObject, lintDesignContent } from '../src/diagrams/index.js'
import { checkLayout } from '../src/layoutCheck.js'
import type { Item } from '../src/model.js'
import { outline } from '../src/outline.js'
import { render } from '../src/templates/index.js'
import { demoBoards } from '../src/demo.js'
import { library } from './fixtures-structure.js'
import { draw, emptyBoard } from './structureBoard.js'

const NOW = '2026-01-01T00:00:00.000Z'
const lint = (content: Record<string, unknown>) => lintDesignContent(designFromObject('design/library.structure.yaml', { title: 'Town library', ...content }))

test('annotations: drawn on the card they name, and one that names nothing is an error', () => {
  const notes = [{ on: 'register', text: 'Moves to the new system in spring' }]
  const items = render('structure', { ...library(), annotations: notes }, { scope: 'st', now: NOW })
  const card = items.find((i) => i.text === notes[0].text)
  assert.equal(card?.target, 'st.node.register')
  assert.deepEqual(lint({ ...library(), annotations: notes }).filter((f) => f.severity === 'error'), [])
  const wrong = lint({ ...library(), annotations: [{ on: 'nobody', text: 'x' }] }).filter((f) => f.severity === 'error')
  assert.equal(wrong.length, 1)
  assert.match(wrong[0].message, /nobody.*a node by its id/)
})

test('the outline says what each card is and does, and leaves the legend out', () => {
  const t = outline(draw(emptyBoard(), library(), 'library-structure'))
  assert.match(t, /## structure "/)
  assert.match(t, /- node: Loan register \[store, One line per loan: who, what, until when, opens lending-workflow\]/)
  assert.match(t, /limit 12 seats, 3 hours each/)
  assert.match(t, /Librarian → Shelf assistant \(asks for a buying list\)/)
  assert.ok(!t.includes('legend'))
})

test('two lines on each other are reported; a fresh drawing has none', () => {
  const b = draw(emptyBoard(), library(), 'library-structure')
  const over = (x: typeof b) => checkLayout(x).findings.filter((f) => f.kind === 'wire-overlap')
  assert.deepEqual(over(b), [])
  // one line folded onto the run of another
  const [l1, l2] = Object.values(b.items).filter((i) => i.type === 'arrow') as [Item, Item]
  const a = b.items[l1.from!]
  const z = b.items[l1.to!]
  const folds = [{ x: a.x + a.w + 40, y: a.y - 60 }, { x: z.x + z.w + 300, y: a.y - 60 }]
  const folded = { ...b, items: { ...b.items, [l1.id]: { ...l1, data: { ...l1.data, bend: folds } }, [l2.id]: { ...l2, data: { ...l2.data, bend: folds } } } }
  assert.equal(over(folded).length, 1)
  assert.match(over(folded)[0].suggestion, /data\.bend/)
})

test('the demo structure has nothing wrong in its layout', () => {
  const demo = demoBoards.find((d) => d.kind === 'structure')!
  const r = checkLayout(draw(emptyBoard(), demo.content, 'demo'))
  assert.deepEqual(r.findings, [])
})

test('a link in a text can name a card by its id in the file', () => {
  const b = draw(emptyBoard(), library(), 'library-structure')
  const note = (href: string) => ({ ...b, items: { ...b.items, n: { ...Object.values(b.items).find((i) => i.role === 'legend')!, id: 'n', type: 'text', role: 'note', data: {}, x: -900, y: 0, w: 300, h: 60, text: `see [it](#${href})` } as Item } })
  const dead = (href: string) => checkLayout(note(href)).findings.filter((f) => f.kind === 'dead-link').length
  assert.equal(dead('library-structure/register'), 0)
  assert.equal(dead('library-structure/nobody'), 1)
})
