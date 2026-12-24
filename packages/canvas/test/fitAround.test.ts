import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getViewportForBounds } from '@xyflow/react'
import { aboveClear, abovePanel, FIT_PADDING, fitPadding, type Box } from '../web/src/flow/fitAround.js'

const pane = { w: 1232, h: 756 }
const cover = { x: 15, y: 591, w: 200, h: 150 }
const zoom = { min: 0.05, max: 3 }
const covered = (content: Box, items: Box[], padding: ReturnType<typeof fitPadding>) => {
  const v = getViewportForBounds({ x: content.x, y: content.y, width: content.w, height: content.h }, pane.w, pane.h, zoom.min, zoom.max, padding)
  return items.filter((i) => i.x * v.zoom + v.x < cover.x + cover.w && (i.x + i.w) * v.zoom + v.x > cover.x && i.y * v.zoom + v.y < cover.y + cover.h && (i.y + i.h) * v.zoom + v.y > cover.y)
}

test('a board with something in its bottom-left corner is fitted clear of the minimap', () => {
  for (const [w, h] of [[2800, 1200], [1330, 720], [1000, 1000], [600, 1400]]) {
    const content = { x: -40, y: -40, w, h }
    const items = [{ x: -40, y: h - 80, w: 248, h: 34 }, { x: 0, y: 0, w: 100, h: 100 }]
    const p = fitPadding(content, items, pane, cover, zoom)
    assert.deepEqual(covered(content, items, p), [], `${w}×${h}`)
  }
})

test('the usual margin when nothing would be covered: the corner is empty, or there is no minimap', () => {
  const content = { x: 0, y: 0, w: 1330, h: 720 }
  assert.equal(fitPadding(content, [{ x: 1000, y: 0, w: 300, h: 700 }], pane, cover, zoom), FIT_PADDING)
  assert.equal(fitPadding(content, [{ x: 0, y: 680, w: 248, h: 34 }], pane, undefined, zoom), FIT_PADDING)
  assert.equal(fitPadding({ x: 0, y: 0, w: 0, h: 0 }, [], pane, cover, zoom), FIT_PADDING)
})

test('in a window too low to make room, the board keeps its size', () => {
  const low = { w: 700, h: 260 }
  assert.equal(fitPadding({ x: 0, y: 0, w: 2000, h: 700 }, [{ x: 0, y: 660, w: 200, h: 40 }], low, { x: 15, y: 95, w: 200, h: 150 }, zoom), FIT_PADDING)
})

test('room is made on the side that leaves the board larger', () => {
  const corner = (w: number, h: number) => fitPadding({ x: 0, y: 0, w, h }, [{ x: 0, y: h - 40, w: 200, h: 40 }], pane, cover, zoom) as { left: string; bottom: string }
  assert.equal(corner(2000, 1100).left, '80px') // wide: above the minimap
  assert.equal(corner(1400, 1000).left, '227px') // less wide: beside it
})

test('above a phone’s panel: 16 px clear of it, and of what lies over the top', () => {
  assert.deepEqual(abovePanel(300.4), { top: '16px', right: '16px', bottom: '316px', left: '16px' })
  assert.equal(abovePanel(300, 52).top, '68px')
})

test('above a phone’s panel nothing lies under the corner buttons: room beside or above them, whichever is larger', () => {
  const phone = { w: 375, h: 505 }
  const buttons = { x: 250, y: 148, w: 109, h: 44 }
  const under = (content: Box, items: Box[], p: ReturnType<typeof abovePanel>) => {
    const v = getViewportForBounds({ x: content.x, y: content.y, width: content.w, height: content.h }, phone.w, phone.h, 0.05, 1.2, p)
    return items.filter((i) => (i.x + i.w) * v.zoom + v.x > buttons.x && i.x * v.zoom + v.x < buttons.x + buttons.w && (i.y + i.h) * v.zoom + v.y > buttons.y && i.y * v.zoom + v.y < buttons.y + buttons.h)
  }
  const at = (w: number, h: number) => {
    const content = { x: 0, y: 0, w, h }
    const items = [{ x: 0, y: 0, w: 158, h: 120 }, { x: w - 158, y: h - 120, w: 158, h: 120 }]
    const p = aboveClear(content, items, phone, abovePanel(304), buttons, { min: 0.05, max: 1.2 })
    assert.deepEqual(under(content, items, p), [], `${w}×${h}`)
    return p
  }
  assert.equal(at(2200, 700).right, '16px') // wide: above the buttons
  assert.equal(at(500, 900).bottom, '320px') // tall: beside them
  // nothing in that corner: the usual room
  assert.deepEqual(aboveClear({ x: 0, y: 0, w: 2200, h: 700 }, [{ x: 0, y: 0, w: 158, h: 120 }], phone, abovePanel(304), buttons, { min: 0.05, max: 1.2 }), abovePanel(304))
})
