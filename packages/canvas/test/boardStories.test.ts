import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEGEND_REACH, legendAt, storiesOf } from '../web/src/flow/boardStories.js'
import { inView, stepView, type Area } from '../web/src/flow/replayCamera.js'
import type { Board, Item } from '../src/model.js'

const item = (id: string, over: Partial<Item> = {}): Item => ({ id, type: 'frame', x: 0, y: 0, w: 10, h: 10, createdBy: 'agent', updatedBy: 'agent', createdAt: '', updatedAt: '', ...over }) as Item
const story = (key: string, y: number, text: string, data: Record<string, unknown> = {}) => item(`diagram.${key}`, { y, text, data: { diagram: { kind: 'domain-story', key }, ...data } })
const boardOf = (...items: Item[]): Board => ({ id: 'b', title: 'b', items: Object.fromEntries(items.map((i) => [i.id, i])) }) as unknown as Board

test('the stories to play: top to bottom, one title twice told apart, other diagrams left out', () => {
  const b = boardOf(story('late', 500, 'Returns'), story('early', 0, 'Returns'), item('diagram.es', { text: 'Events', data: { diagram: { kind: 'event-storming', key: 'es' } } }), item('f', { text: 'Returns' }))
  assert.deepEqual(storiesOf(b).map((s) => [s.id, s.title]), [['diagram.early', 'Returns'], ['diagram.late', 'Returns (2)']])
})

test('a story says whether it has highlights', () => {
  const legend = item('l', { type: 'text', parent: 'diagram.a', data: { ds: 'legend-highlight', highlights: [{ id: 'h', text: 'By hand', color: 'orange', mark: 'A' }] } })
  assert.deepEqual(storiesOf(boardOf(story('a', 0, 'A'), story('b', 9, 'B'), legend)).map((s) => s.highlights), [true, false])
})

test('a tap on a legend or just beside it means it, the nearest of two; farther off means the paper', () => {
  const a = { id: 'a', rect: { left: 100, top: 100, right: 160, bottom: 110 } }
  const b = { id: 'b', rect: { left: 100, top: 140, right: 160, bottom: 150 } }
  assert.equal(legendAt([a, b], 130, 105), 'a')
  assert.equal(legendAt([a, b], 130, 100 - LEGEND_REACH), 'a')
  assert.equal(legendAt([a, b], 130, 128), 'b')
  assert.equal(legendAt([a, b], 130, 121), 'a')
  assert.equal(legendAt([a, b], 160 + LEGEND_REACH + 1, 105), undefined)
  assert.equal(legendAt([], 130, 105), undefined)
})

test('beside an open panel on an iPhone SE a sentence still fits: little room around it instead of the usual 48', () => {
  const area: Area = { left: 8, top: 123, width: 311, height: 63 }
  const sentence = { x: 0, y: 0, width: 707, height: 100 }
  const to = stepView(sentence, { x: 0, y: 0, zoom: 1 }, area, 1, 8)
  assert.ok(to && to.zoom > 0.4, `${to?.zoom}`)
  assert.equal(inView(sentence, to, area), true)
  assert.ok(stepView(sentence, { x: 0, y: 0, zoom: 1 }, area, 1)!.zoom < to.zoom)
})
