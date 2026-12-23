import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wireFocusOf } from '../web/src/flow/wireFocusOf.js'

const wire = { source: 'a', target: 'b' }

test('a wire that touches the selection stands out, the others step back', () => {
  assert.equal(wireFocusOf(wire, ['a'], true), 'on')
  assert.equal(wireFocusOf(wire, ['b'], true), 'on')
  assert.equal(wireFocusOf(wire, ['c'], true), 'off')
  assert.equal(wireFocusOf({ ...wire, selected: true }, ['c'], true), 'on')
})

test('nothing selected, or a selection without wires: every wire as usual', () => {
  assert.equal(wireFocusOf(wire, [], false), undefined)
  assert.equal(wireFocusOf(wire, ['c'], false), undefined)
})

test('while a story is replayed, what was selected before Play neither dims a wire nor lifts it', () => {
  for (const focus of [[], ['a'], ['c']]) assert.equal(wireFocusOf({ ...wire, replaying: true }, focus, focus.length > 0), undefined)
  assert.equal(wireFocusOf({ ...wire, selected: true, replaying: true }, [], true), undefined)
})
