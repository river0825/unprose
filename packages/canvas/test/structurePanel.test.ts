// What the side panel says about a structure: a card's lines by direction, its groups, who opens a diagram, how old a fact is.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draw, emptyBoard } from './structureBoard.js'
import { cardsOf, daysAgo, groupsOf, linesOf, openedFrom, wordOf } from '../web/src/diagrams/structurePanel.js'
import { checkStructure, structureSchema } from '../src/diagrams/structure.js'
import { bakery, festival, library } from './fixtures-structure.js'

const shop = bakery() as { nodes: Array<{ name: string; opens?: string }> }
shop.nodes[0].opens = 'library-structure'
const b = draw(draw(emptyBoard(), library(), 'library-structure'), shop, 'bakery-structure')
const card = (name: string, on = b) => Object.values(on.items).find((i) => i.type === 'card' && i.text === name)!
const said = (rows: Array<{ other: { text?: string }; label: string; kind: string }>) => rows.map((r) => `${r.other.text}: ${r.label} (${r.kind})`)

test('a card’s lines, by direction: a both-way link is one row in each', () => {
  const { to, from } = linesOf(b, card('Shelf assistant'))
  assert.deepEqual(said(to), ['Librarian: proposed titles (data)', 'Loan register: new loans (data)', 'Reading room: books a seat (control)'])
  assert.deepEqual(said(from), ['Librarian: asks for a buying list (control)'])
})

test('everyone in a diagram, and only them', () => {
  assert.equal(cardsOf(b, 'library-structure').length, 6)
  assert.equal(cardsOf(b, 'bakery-structure').length, 5)
  assert.deepEqual(cardsOf(b, 'nothing'), [])
})

test('the cards that open a diagram', () => {
  assert.deepEqual(openedFrom(b, 'library-structure').map((i) => i.text), [shop.nodes[0].name])
  assert.deepEqual(openedFrom(b, 'bakery-structure'), [])
})

test('a card’s groups, outermost first', () => {
  assert.deepEqual(groupsOf(b, card('Loan register')).map((i) => i.text), ['Back office'])
  assert.deepEqual(groupsOf(b, card('Librarian')), [])
  const f = draw(emptyBoard(), festival(), 'f')
  assert.deepEqual(groupsOf(f, card('Volunteer desk', f)).map((i) => i.text), ['On the ground', 'Helpers'])
})

test('a date in the reader’s own days', () => {
  const now = new Date(2026, 11, 25, 7, 30)
  assert.equal(daysAgo('2026-12-13', now), '12 days ago')
  assert.equal(daysAgo('2026-12-24', now), '1 day ago')
  assert.equal(daysAgo('2026-12-25', now), 'today')
  assert.equal(daysAgo('2026-12-26', now), undefined)
  assert.equal(daysAgo('soon', now), undefined)
})

test('the file’s own words', () => {
  assert.equal(wordOf({ words: { person: 'Someone' } }, 'person'), 'Someone')
  assert.equal(wordOf(undefined, 'data'), 'Hands over')
})

test('today is today where the reader is, not in UTC', () => {
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const c = { nodes: [{ id: 'a', name: 'A', kind: 'store', does: 'keeps', facts: [{ label: 'n', value: 1 }], as_of: today }, { id: 'b', name: 'B', kind: 'person', does: 'reads' }], links: [{ from: 'a', to: 'b', kind: 'data', label: 'rows' }] }
  assert.deepEqual(checkStructure(structureSchema.parse(c)), [])
})
