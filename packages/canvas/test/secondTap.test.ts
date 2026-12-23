// The second tap of a double tap on something that moved the page (web/src/secondTap.ts).
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'

const page = new EventTarget()
;(globalThis as Record<string, unknown>).window = page
const { ignoreSecondTap } = await import('../web/src/secondTap.js')

/** true: it reached the page */
const send = (type: string, clientX = 0, clientY = 0, detail = 1) => {
  const e = Object.assign(new Event(type, { cancelable: true }), { clientX, clientY })
  Object.defineProperty(e, 'detail', { value: detail })
  return page.dispatchEvent(e)
}
const tap = (x: number, y: number) => {
  const down = send('mousedown', x, y)
  return send('click', x, y) && down
}

test('a second tap at the same place does nothing for 0.8 s', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    assert.ok(tap(100, 200))
    ignoreSecondTap()
    assert.equal(tap(104, 212), false)
    assert.equal(send('dblclick', 104, 212, 2), false, 'nor the double click it makes')
    mock.timers.tick(790)
    assert.equal(tap(100, 200), false, 'also a third')
    mock.timers.tick(20)
    assert.ok(tap(100, 200), 'then it works again')
  } finally {
    mock.timers.reset()
  }
})

test('a tap elsewhere works at once, and so does the first place after it', () => {
  tap(100, 200)
  ignoreSecondTap()
  assert.ok(tap(100, 244), 'the next option')
  assert.ok(tap(100, 200))
})

test('the keyboard is not held up', () => {
  tap(0, 0)
  ignoreSecondTap()
  assert.ok(send('click', 0, 0, 0), 'the click a key makes')
  send('mousedown', 90, 90)
  send('keydown')
  ignoreSecondTap()
  assert.ok(tap(90, 90), 'chosen with a key: nothing was tapped')
})
