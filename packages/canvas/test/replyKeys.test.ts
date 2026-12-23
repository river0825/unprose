// What a key does in a card's reply box (web/src/flow/replyKeys.ts): only the keys that mean "send" send.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replyKey } from '../web/src/flow/replyKeys.js'

test('with a keyboard and mouse Enter sends, Shift+Enter is a new line', () => {
  assert.equal(replyKey({ key: 'Enter' }, false), 'send')
  assert.equal(replyKey({ key: 'Enter', shiftKey: true }, false), 'type')
  assert.equal(replyKey({ key: 'a' }, false), 'type')
})

test('on touch Enter is a new line; ⌘/Ctrl+Enter sends everywhere', () => {
  assert.equal(replyKey({ key: 'Enter' }, true), 'type')
  for (const touch of [true, false]) {
    assert.equal(replyKey({ key: 'Enter', metaKey: true }, touch), 'send')
    assert.equal(replyKey({ key: 'Enter', ctrlKey: true }, touch), 'send')
  }
})

test('Enter and Escape that choose or drop a word of an input method are its own', () => {
  for (const key of ['Enter', 'Escape']) {
    assert.equal(replyKey({ key, isComposing: true }, false), 'type')
    assert.equal(replyKey({ key, keyCode: 229 }, false), 'type', 'Safari: composing is over by then')
  }
  assert.equal(replyKey({ key: 'Enter', metaKey: true, isComposing: true }, false), 'type')
})

test('Enter held down sends once, and Escape only leaves', () => {
  assert.equal(replyKey({ key: 'Enter', repeat: true }, false), 'nothing')
  assert.equal(replyKey({ key: 'Escape' }, false), 'leave')
  assert.equal(replyKey({ key: 'Escape' }, true), 'leave')
})
