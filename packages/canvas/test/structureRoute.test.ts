// The structure router (src/structureRoute.ts): right-angled lines that keep off cards, off each other and off the
// labels, for wherever the cards are now — as laid out, or dragged by a person.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { routeStructure, type RouteInput, type RoutedLink } from '../src/structureRoute.js'
import { routeProblems } from './structureProblems.js'

const card = (id: string, x: number, y: number, w = 240, h = 96) => ({ id, x, y, w, h })
const link = (from: string, to: string, extra: Record<string, unknown> = {}) => ({ id: `${from}>${to}`, from, to, kind: 'data' as const, label: 'a label', ...extra })
const go = (input: Partial<RouteInput> & Pick<RouteInput, 'nodes' | 'links'>) => {
  const full = { groups: [], ...input }
  const out = routeStructure(full)
  return { out, problems: routeProblems(full, out.links) }
}
const turns = (r: RoutedLink) => r.points.length - 2

test('two cards in a column: one straight line, the label on it', () => {
  const { out, problems } = go({ nodes: [card('a', 0, 0), card('b', 0, 240)], links: [link('a', 'b')] })
  const r = out.links.get('a>b')!
  assert.deepEqual(problems, [])
  assert.equal(turns(r), 0)
  assert.equal(r.points[0].y, 96)
  assert.equal(r.points[1].y, 240)
  assert.ok(Math.abs(r.label!.x - r.points[0].x) < 1)
})

test('a card in the way: the line goes round it', () => {
  const { problems, out } = go({ nodes: [card('a', 0, 0), card('mid', 0, 200), card('b', 0, 400)], links: [link('a', 'b')] })
  assert.deepEqual(problems, [])
  assert.ok(turns(out.links.get('a>b')!) >= 2)
})

test('many lines between and past the same cards never share a run', () => {
  const nodes = [card('a', 0, 0), card('b', 400, 0), card('c', 800, 0), card('d', 0, 320), card('e', 400, 320), card('f', 800, 320)]
  const ends = [['a', 'f'], ['c', 'd'], ['a', 'c'], ['d', 'f'], ['b', 'd'], ['b', 'f'], ['e', 'a'], ['e', 'c'], ['b', 'e']]
  const { problems } = go({ nodes, links: ends.map(([f, t], i) => link(f, t, { kind: (['control', 'data', 'event'] as const)[i % 3], label: `label number ${i}` })) })
  assert.deepEqual(problems, [])
})

test('both ways: two lines side by side, each on the right of the way it goes, each label outside its own line', () => {
  const pair = [link('a', 'b', { id: 'out', kind: 'control', pair: 'out', other: 'back', label: 'asks' }), link('b', 'a', { id: 'back', pair: 'back', other: 'out', label: 'the answer' })]
  const down = go({ nodes: [card('a', 0, 0), card('b', 0, 240)], links: pair })
  assert.deepEqual(down.problems, [])
  const [o, k] = [down.out.links.get('out')!, down.out.links.get('back')!]
  assert.equal(k.points[0].x - o.points[0].x, 16, 'down is left of up')
  assert.ok(o.points[0].y < o.points[1].y && k.points[0].y > k.points[1].y)
  assert.ok(o.label!.x + o.label!.w / 2 <= o.points[0].x - 5)
  assert.ok(k.label!.x - k.label!.w / 2 >= k.points[0].x + 5)
  const across = go({ nodes: [card('a', 0, 0), card('b', 440, 0)], links: pair })
  assert.deepEqual(across.problems, [])
  const [r, l] = [across.out.links.get('out')!, across.out.links.get('back')!]
  assert.equal(r.points[0].y - l.points[0].y, 16, 'right is below left')
  assert.ok(r.label!.y > r.points[0].y && l.label!.y < l.points[0].y)
})

test('a both-way line that has to turn stays two lines side by side', () => {
  const pair = [link('a', 'b', { id: 'out', pair: 'out', other: 'back' }), link('b', 'a', { id: 'back', pair: 'back', other: 'out' })]
  const { problems, out } = go({ nodes: [card('a', 0, 0), card('m', 0, 240), card('b', 500, 520)], links: pair })
  assert.deepEqual(problems, [])
  assert.equal(out.trouble.length, 0)
})

test('groups: lines cross the outline at right angles, never run along it or over its title', () => {
  const group = { id: 'g', x: -32, y: 192, w: 304, h: 176, title: { x: -20, y: 200, w: 90, h: 20 } }
  const { problems } = go({ nodes: [card('a', 0, 0), card('in', 0, 240), card('b', 480, 240)], groups: [group], links: [link('a', 'in'), link('b', 'in'), link('a', 'b')] })
  assert.deepEqual(problems, [])
})

test('where two lines cross, the weaker one breaks: control over data over event, else the vertical one', () => {
  // the four ends force one crossing
  const nodes = [card('n', 400, 0), card('s', 400, 640), card('w', 0, 320), card('e', 800, 320)]
  const at = (a: 'control' | 'data' | 'event', b: 'control' | 'data' | 'event') => {
    const { out, problems } = go({ nodes, links: [link('n', 's', { id: 'v', kind: a }), link('w', 'e', { id: 'h', kind: b })] })
    assert.deepEqual(problems, [])
    return [out.links.get('v')!.gaps.length, out.links.get('h')!.gaps.length]
  }
  assert.deepEqual(at('control', 'data'), [0, 1])
  assert.deepEqual(at('event', 'data'), [1, 0])
  assert.deepEqual(at('data', 'data'), [1, 0])
})

test('dragged off the grid, or the whole drawing moved: still clear, and the same lines for the same picture', () => {
  const nodes = [card('a', 0, 0), card('b', 407, 13), card('c', 211, 333), card('d', 655, 301)]
  const links = [link('a', 'b'), link('a', 'c'), link('b', 'd'), link('c', 'd'), link('d', 'a')]
  const one = go({ nodes, links })
  assert.deepEqual(one.problems, [])
  const moved = go({ nodes: nodes.map((n) => ({ ...n, x: n.x + 1237, y: n.y - 411 })), links })
  for (const l of links) assert.deepEqual(moved.out.links.get(l.id)!.points.map((p) => [p.x - 1237, p.y + 411]), one.out.links.get(l.id)!.points.map((p) => [p.x, p.y]))
})

test('a line the person folded is given room', () => {
  const nodes = [card('a', 0, 0), card('b', 0, 320)]
  const fixed = [[{ x: 120, y: 96 }, { x: 120, y: 320 }]]
  const { out, problems } = go({ nodes, links: [link('a', 'b')], fixed })
  assert.deepEqual(problems, [])
  assert.ok(Math.abs(out.links.get('a>b')!.points[0].x - 120) >= 12)
})

test('a long label wraps to two lines and is never cut; a card with no way out is reported, and its line still drawn', () => {
  const { out, problems } = go({ nodes: [card('a', 0, 0), card('b', 0, 280)], links: [link('a', 'b', { label: 'the programme that still has to be signed' })] })
  assert.deepEqual(problems, [])
  const l = out.links.get('a>b')!.label!
  assert.equal(l.lines.length, 2)
  assert.equal(l.lines.join(' '), 'the programme that still has to be signed')
  const walls = [card('n', 0, -100), card('s', 0, 100), card('w', -244, 0), card('e', 244, 0)]
  const shut = routeStructure({ nodes: [card('a', 0, 0), card('b', 0, 600), ...walls], groups: [], links: [link('a', 'b')] })
  assert.equal(shut.links.get('a>b')!.points.length, 2)
  assert.deepEqual(shut.trouble, ['a>b'])
})
