// Ticking rows of checkboxes with a finger (web/src/rowTouch.ts): the touched row changes, whatever row Safari sends the
// click to. The order of events is the one recorded on an iPhone SE: a touchend that cannot be cancelled, then the click,
// for the second of two quick taps on the first row; and one click for two taps when there is almost no time between them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RowTouches } from '../web/src/rowTouch.js'

class Box {
  checked = false
  disabled = false
  label = { closest: () => ({ querySelector: () => this }) } as unknown as EventTarget
  closest() {
    return { querySelector: () => this }
  }
  click() {
    if (!this.disabled) this.checked = !this.checked
  }
}

function list() {
  const boxes = [new Box(), new Box(), new Box()]
  const outside = { closest: () => null } as unknown as EventTarget
  const t = new RowTouches((run) => run())
  const target = (row: number) => boxes[row]?.label ?? outside
  const touch = (row: number, id = 0) => [{ identifier: id, clientX: 50, clientY: row * 44, target: target(row) }]
  const down = (row: number, at: number, id = 0) => t.start({ changedTouches: touch(row, id), timeStamp: at })
  const up = (row: number, at: number, id = 0) => t.end({ changedTouches: touch(row, id), timeStamp: at })
  /** A click of the browser's on a row's words, and what the browser does with it. */
  const click = (row: number, at: number) => {
    const goes = sent(target(row), at)
    if (goes && boxes[row] && !boxes[row].disabled && sent(boxes[row] as unknown as EventTarget, at)) boxes[row].click()
    return goes
  }
  /** ... on the checkbox itself */
  const clickBox = (row: number, at: number) => void (sent(boxes[row] as unknown as EventTarget, at) && boxes[row].click())
  const sent = (to: EventTarget, at: number) => {
    let goes = true
    t.click({ target: to, timeStamp: at, isTrusted: true, preventDefault: () => (goes = false), stopPropagation: () => {} })
    return goes
  }
  const tap = (row: number, at: number, clicks = row) => (down(row, at), up(row, at + 70), click(clicks, at + 120))
  return { t, boxes, down, up, click, clickBox, tap, ticked: () => boxes.map((b) => +b.checked).join('') }
}

test('two rows ticked quickly, the second click sent to the first row: both, and unticked the same way', () => {
  const l = list()
  l.tap(0, 1000)
  l.tap(1, 1285, 0)
  assert.equal(l.ticked(), '110')
  l.tap(0, 3000)
  l.tap(1, 3400, 0)
  assert.equal(l.ticked(), '000')
})

test('three rows ticked quickly', () => {
  const l = list()
  l.tap(0, 1000)
  l.tap(1, 1285, 0)
  l.tap(2, 1570)
  assert.equal(l.ticked(), '111')
})

test('one click for two taps with no time between them: both rows', () => {
  const l = list()
  l.down(0, 1000)
  l.up(0, 1084)
  l.down(1, 1084)
  l.up(1, 1167)
  l.click(0, 1192)
  assert.equal(l.ticked(), '110')
  l.click(0, 1230) // and should a second one come after all
  assert.equal(l.ticked(), '110')
})

test('the click of the first tap comes late, after the second tap: each row once', () => {
  const l = list()
  l.down(0, 1000)
  l.up(0, 1070)
  l.down(1, 1285)
  l.up(1, 1355)
  l.click(0, 1360)
  l.click(0, 1400)
  assert.equal(l.ticked(), '110')
})

test('the click comes before the finger is up', () => {
  const l = list()
  l.down(0, 1000)
  l.click(0, 1116)
  l.up(0, 1287)
  l.tap(1, 1287, 0)
  assert.equal(l.ticked(), '110')
})

test('two thumbs', () => {
  const l = list()
  l.down(0, 0, 1)
  l.down(1, 50, 2)
  l.up(0, 80, 1)
  l.up(1, 130, 2)
  l.click(0, 150)
  assert.equal(l.ticked(), '110')
})

test('the same row twice: ticked and unticked', () => {
  const l = list()
  l.tap(0, 1000)
  l.tap(0, 1285)
  assert.equal(l.ticked(), '000')
})

test('a touch without a click (a drag, a long press, one that stops a scroll) ticks nothing, then or later', () => {
  const l = list()
  l.down(0, 1000)
  l.up(0, 1500)
  l.tap(1, 1800)
  assert.equal(l.ticked(), '010')
  l.down(0, 3000)
  l.t.cancel({ changedTouches: [{ identifier: 0, clientX: 0, clientY: 0, target: l.boxes[0].label }], timeStamp: 3050 })
  l.tap(2, 3100)
  assert.equal(l.ticked(), '011')
})

test('mouse, keyboard and VoiceOver: the click is left alone, on the words and on the checkbox', () => {
  const l = list()
  l.click(0, 1000)
  l.clickBox(1, 1100)
  assert.equal(l.ticked(), '110')
  l.tap(2, 5000)
  l.clickBox(2, 5300) // Space on the row just touched
  assert.equal(l.ticked(), '110')
  l.down(0, 7000)
  l.up(0, 7070)
  l.click(1, 9000) // long after a touch that got no click
  assert.equal(l.ticked(), '100')
})

test('a disabled row does not hold up the next click', () => {
  const l = list()
  l.boxes[0].disabled = true
  l.tap(0, 1000)
  l.tap(1, 1285, 0)
  assert.equal(l.ticked(), '010')
})

test('a finger beside the rows: Safari may give the click to the nearest row, but not to the row ticked just before', () => {
  const l = list()
  l.tap(-1, 1000, 1)
  assert.equal(l.ticked(), '010')
  l.tap(0, 3000)
  l.tap(-1, 3285, 0)
  assert.equal(l.ticked(), '110')
})

// Recorded too: while words of the page are selected (a long press), Safari sends a touch's end only with the next touch.
test('a tap that only takes away a selection has no click, and its end comes with the next touch: the next row, then the button', () => {
  const l = list()
  l.down(0, 19588)
  l.up(0, 26748)
  l.down(1, 26748)
  l.click(1, 26855)
  assert.equal(l.ticked(), '010')
  l.up(1, 33977)
  l.down(-1, 33977)
  assert.equal(l.click(-1, 34050), true) // Make token: not held back
  assert.equal(l.ticked(), '010')
})

test('the same with little time between the taps, and with the end of the second touch in time', () => {
  const l = list()
  l.down(0, 1000)
  l.up(0, 1450)
  l.down(1, 1450)
  l.click(1, 1560)
  assert.equal(l.ticked(), '010')
  const m = list()
  m.down(0, 1000)
  m.up(0, 2500)
  m.down(1, 2500)
  m.up(1, 2570)
  m.click(1, 2610)
  assert.equal(m.ticked(), '010')
})

test('a long press that does get a click: its own row, once', () => {
  const l = list()
  l.down(0, 1000)
  l.up(0, 2200)
  l.click(0, 2240)
  assert.equal(l.ticked(), '100')
})
