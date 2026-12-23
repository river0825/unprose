// The view history behind ⌥← / ⌥→ (web/src/flow/viewHistory.ts): a jump remembers where the view was, back
// returns there and keeps the place it left for forward, a new jump forgets the forward places, and the stack
// stays bounded.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyHistory, goBack, goForward, overLink, pushView, sameView, VIEW_HISTORY_MAX } from '../web/src/flow/viewHistory.js'

const v = (x: number, zoom = 1) => ({ x, y: 0, zoom })

test('a jump remembers where the view was; back returns there; forward returns to where back left', () => {
  let h = pushView(emptyHistory(), v(0))
  const b = goBack(h, v(500))
  assert.ok(b)
  assert.deepEqual(b.to, v(0))
  h = b.next
  assert.equal(goBack(h, v(0)), null)
  const f = goForward(h, v(0))
  assert.ok(f)
  assert.deepEqual(f.to, v(500))
  assert.equal(goForward(f.next, v(500)), null)
})

test('a new jump after going back forgets the forward places', () => {
  let h = pushView(emptyHistory(), v(0))
  h = goBack(h, v(500))!.next
  assert.equal(h.forward.length, 1)
  h = pushView(h, v(0))
  assert.equal(h.forward.length, 0)
  assert.deepEqual(h.back, [v(0)])
})

test('a jump from where the last mark was does not push a duplicate', () => {
  const h = pushView(pushView(emptyHistory(), v(0)), v(0.4))
  assert.equal(h.back.length, 1)
  assert.ok(sameView(v(0), v(0.4)))
  assert.ok(!sameView(v(0), v(0, 1.1)))
})

test('the stack keeps the newest places only', () => {
  let h = emptyHistory()
  for (let i = 0; i < VIEW_HISTORY_MAX + 5; i++) h = pushView(h, v(i * 100))
  assert.equal(h.back.length, VIEW_HISTORY_MAX)
  assert.deepEqual(h.back[0], v(500))
})

test('the browser taking a link’s step back takes the jumps made after it too, and forward again', () => {
  // a panel link at 0, a link in a text at 100, then ⌘K at 200; the view is at 300
  let h = pushView(pushView(pushView(emptyHistory(), v(0)), { ...v(100), link: true }), v(200))
  h = overLink(h, v(300), 'back')
  assert.deepEqual(h.back, [v(0)])
  assert.deepEqual(h.forward.map((p) => [p.x, !!p.link]), [[200, true], [300, false]])
  h = overLink(h, v(100), 'forward')
  assert.deepEqual(h.back.map((p) => [p.x, !!p.link]), [[0, false], [100, true]])
  // nothing left to undo: as it was
  const none = pushView(emptyHistory(), v(0))
  assert.equal(overLink(none, v(5), 'back'), none)
})

test('a link’s step is its own even from the same view; the move that follows adds no second one', () => {
  const h = pushView(pushView(pushView(emptyHistory(), v(0)), { ...v(0), link: true }), v(0))
  assert.deepEqual(h.back.map((p) => !!p.link), [false, true])
})
