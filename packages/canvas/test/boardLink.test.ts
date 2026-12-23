// Links in an item's text (src/boardLink.ts): what becomes a link, where one to this board leads, and that boxes, the
// layout check and the snapshot count the words the page shows, not the Markdown.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Board, Item } from '../src/model.js'
import { explainRedraw, redrawInputs, type BoardItem, type LoggedChange } from '../src/diagrams/redraw.js'
import { boardRef, boardRefTarget, deadLinks, linkLines, linkParts, shownText } from '../src/boardLink.js'
import { checkLayout, layoutLines } from '../src/layoutCheck.js'
import { fitText, sizeToText } from '../src/textMetrics.js'
import { uiCalloutSize } from '../src/diagrams/uiMock.js'
import { renderSnapshot } from '../src/snapshot.js'
import { renderDomainStory } from '../src/templates/domain-story.js'
import { cardHeight } from '../src/templates/kanban.js'
import { wireText } from '../src/wireGeometry.js'
import { todoSize } from '../web/src/flow/todoView.js'
import { itemLink } from '../web/src/itemLink.js'
import { jumpState, jumpUrl } from '../web/src/flow/linkJump.js'

const item = (id: string, p: Partial<Item> = {}): Item => ({ id, type: 'sticky', x: 0, y: 0, w: 160, h: 110, createdBy: 'user', updatedBy: 'user', updatedAt: '2026-12-23T00:00:00Z', ...p }) as Item
const board = (...items: Item[]): Board => ({ id: 'b 1', title: 't', kind: 'freeform', items: Object.fromEntries(items.map((i) => [i.id, i])), seq: 1 }) as unknown as Board
const HERE = 'https://canvas.example.com'
const LONG = `${HERE}/b/b%201?focus=main.object.${'step-'.repeat(30)}12`
const links = (t: string) => linkParts(t).filter((p) => typeof p !== 'string')

const frame = item('diagram.main', { type: 'frame', text: 'Main', w: 2000, h: 2000, data: { diagram: { kind: 'domain-story', key: 'main' } } })
const step = item('main.object.s12', { parent: 'diagram.main', x: 100, y: 100, text: 'Order', data: { element: 's12' } })
const loose = item('note-1', { x: 3000, text: 'a note' })

test('a short link needs [label](#ref); the web addresses link as before', () => {
  assert.deepEqual(linkParts('see [step 12](#main/s12), then'), ['see ', { label: 'step 12', href: '#main/s12' }, ', then'])
  assert.deepEqual(links('接續[步驟十二](#主流程/步驟)。'), [{ label: '步驟十二', href: '#主流程/步驟' }])
  assert.deepEqual(links('[a](https://x.io/?q=1) https://y.io.'), [{ label: 'a', href: 'https://x.io/?q=1' }, { label: 'https://y.io', href: 'https://y.io' }])
})

test('ordinary text is never read as a short link', () => {
  for (const t of ['issue #14', '#main/s12', '[x] done (#3)', '[ ](#)', '[a](#)', '[a](# b)', '[a] (#b)', 'list[0](#1)', 'f(x)[1](#2)', '[a](b)', '[a](/b/x?focus=1)', '[[wiki]]', '[a](##)'])
    assert.deepEqual(linkParts(t), [t], t)
})

test('javascript:, data: and other schemes never become links', () => {
  for (const t of ['[a](javascript:alert(1))', 'javascript:alert(1)', '[a](data:text/html,x)', 'data:text/html,x', '[a](JAVASCRIPT:alert(1))', '[a](vbscript:x)', '[a](file:///etc/passwd)', '[a]( javascript:x)', '[a](//evil.io)'])
    assert.deepEqual(linkParts(t), [t], t)
  // behind the #, a scheme is only a name no item has
  assert.deepEqual(boardRef('#javascript:alert', { id: 'b' }), { ref: 'javascript:alert' })
})

test('shownText: each link as its label, everything else as it is', () => {
  assert.equal(shownText(`← [back to 12](${LONG}) and [on](#main)\n[x](y)`), '← back to 12 and on\n[x](y)')
})

test('boardRef: a full address of this board on this canvas, under any name of this machine; nothing else', () => {
  const b = { id: 'b 1' }
  assert.deepEqual(boardRef(`${HERE}/b/b%201?focus=x.y`, b, [HERE]), { focus: 'x.y' })
  assert.deepEqual(boardRef(`${HERE}/b/b%201?frame=main`, b, [HERE]), { frame: 'main' })
  assert.deepEqual(boardRef('http://127.0.0.1:4400/b/b%201?focus=x', b, ['http://localhost:4400']), { focus: 'x' })
  for (const [href, why] of [
    [`${HERE}/b/other?focus=x`, 'another board'],
    ['https://elsewhere.example/b/b%201?focus=x', 'another site'],
    ['http://localhost:4500/b/b%201?focus=x', 'another port'],
    [`${HERE}/b/b%201`, 'the board itself'],
    [`${HERE}/agents?focus=x`, 'another page'],
    ['mailto:a@b.c', 'mail'],
  ])
    assert.equal(boardRef(href, b, [HERE, 'http://localhost:4400']), undefined, why)
  // what the page's Copy link gives comes back to the item it was copied from
  for (const it of [frame, step]) {
    const at = boardRef(itemLink(b, it, HERE), b, [HERE])
    assert.equal(at && boardRefTarget(board(frame, step), at)?.id, it.id)
  }
})

test('boardRefTarget: an item id, a diagram key, <key>/<element>; not a property every object has', () => {
  const line = item('main.arrow.s3', { type: 'arrow', from: 'a', to: 'b', data: { element: 's3' } })
  const b = board(frame, step, loose, line)
  const to = (ref: string) => boardRefTarget(b, { ref })?.id
  assert.equal(to('note-1'), 'note-1')
  assert.equal(to('main'), 'diagram.main')
  assert.equal(to('main/s12'), 'main.object.s12')
  assert.equal(to('main/s3'), 'main.arrow.s3') // an activity drawn as a line only
  for (const gone of ['main/s99', 'other', 'other/s12', '/s12', 'main/', 'constructor', '__proto__', 'toString']) assert.equal(to(gone), undefined, gone)
})

test('a link by <key>/<element> still leads there after the story is drawn again', () => {
  const story = (more: boolean) => ({
    actors: [{ id: 'reader', text: 'Reader' }, { id: 'desk', text: 'Desk' }],
    sentences: [...(more ? [{ id: 's0', actor: 'desk', verb: 'opens', object: 'door' }] : []), { id: 's1', actor: 'reader', verb: 'shows', object: 'card', to: 'desk' }],
    annotations: [{ id: 'n1', on: 'reader', text: 'continues at [the card](#ds/s1)' }],
  })
  const ids = [false, true].map((more) => {
    const items = renderDomainStory(story(more) as never, { scope: 'ds' })
    const b = board(...items)
    assert.deepEqual(items.flatMap((i) => deadLinks(b, i.text ?? '')), [])
    return boardRefTarget(b, { ref: 'ds/s1' })?.id
  })
  assert.ok(ids[0])
  assert.equal(ids[0], ids[1])
})

test('boxes are sized by the label: a long address changes nothing', () => {
  const [plain, linked] = ['back to step 12', `back to [step 12](${LONG})`]
  const note = { type: 'text', role: 'annotation' } as const
  assert.deepEqual(sizeToText(note, linked, { minW: 160, maxW: 280 }), sizeToText(note, plain, { minW: 160, maxW: 280 }))
  assert.deepEqual(uiCalloutSize(linked), uiCalloutSize(plain))
  assert.deepEqual(todoSize(linked), todoSize(plain))
  assert.equal(cardHeight({ title: linked }), cardHeight({ title: plain }))
  assert.equal(wireText(item('w', { type: 'arrow', label: linked })), plain)
  assert.deepEqual(fitText(item('s', { text: linked })).lines, fitText(item('s', { text: plain })).lines)
  // a frame's title is drawn as written, so it is measured as written
  assert.equal(fitText(item('f', { type: 'frame', text: linked })).lines[0], linked)
})

test('layout check: a linked text that fits is not cut off; a link to nothing is listed', () => {
  const ok = item('ok', { x: 3000, y: 300, text: `[step 12](${LONG.replace(/focus=.*/, 'focus=main.object.s12')}) [main](#main) [s](#main/s12) [web](https://x.io)` })
  const dead = item('dead', { x: 3000, y: 600, parent: undefined, text: `[gone](#main/s99) and [old](${LONG})` })
  const reply = item('c1', { type: 'comment', x: 400, y: 100, target: step.id, text: 'see [x](#nope)' })
  const wire = item('w1', { type: 'arrow', from: step.id, to: 'note-1', label: '[go](#nope)' })
  const b = board(frame, step, loose, ok, dead, reply, wire)
  const r = checkLayout(b, { origins: [HERE] })
  assert.deepEqual(r.findings.filter((f) => f.kind === 'clipped').map((f) => f.id), [])
  assert.deepEqual(r.findings.filter((f) => f.kind === 'dead-link').map((f) => f.id).sort(), ['c1', 'dead', 'w1'])
  assert.equal(r.counts['dead-link'], 3)
  assert.match(layoutLines(r, b).join('\n'), /\[dead-link\] sticky "gone and old" links to "gone" \(#main\/s99\), "old"/)
  // one diagram: what is in it, about it, or a wire that touches it
  assert.deepEqual(checkLayout(b, { frame: 'main' }).findings.filter((f) => f.kind === 'dead-link').map((f) => f.id).sort(), ['c1', 'w1'])
})

test('snapshot: the label is drawn, not the Markdown', () => {
  const svg = renderSnapshot(board(frame, step, item('s', { x: 3000, y: 300, text: `go to [step twelve](${LONG})` }))).svg
  assert.match(svg, /step twelve/)
  assert.doesNotMatch(svg, /canvas\.example\.com|\]\(/)
})

test('a wire label laid out in lines keeps its link, in pieces when it wraps, and what a cut leaves of it', () => {
  const t = 'go to [step twelve](#main/s12) now'
  const l = (label: string) => ({ label, href: '#main/s12' })
  assert.deepEqual(linkLines(t, ['go to step', 'twelve now']), ['go to ', l('step'), '\n', l('twelve'), ' now'])
  assert.deepEqual(linkLines(t, ['go to step tw…']), ['go to ', l('step tw'), '…'])
  assert.deepEqual(linkLines('no link', ['no', 'link']), ['no\nlink'])
})

test('a jump’s address: the target replaces the old one, the rest stays', () => {
  assert.equal(jumpUrl(`${HERE}/b/b1?run=r1&focus=a&frame=k#h`, `${HERE}/b/b1?frame=main`), '/b/b1?run=r1&frame=main#h')
  assert.equal(jumpUrl(`${HERE}/b/b1`, `${HERE}/b/b1?focus=${encodeURIComponent('é/1')}`), '/b/b1?focus=%C3%A9%2F1')
})

test('a history entry’s jumps count only on their own board; anything else in it is ignored', () => {
  const to = { board: 'b1', href: '#x', depth: 2 }
  assert.deepEqual(jumpState({ awdTo: to, other: 1 }, 'b1'), { awdTo: to })
  assert.deepEqual(jumpState({ awdTo: to }, 'b2'), {})
  for (const s of [null, undefined, 'x', 3]) assert.deepEqual(jumpState(s, 'b1'), {})
})

test('a redraw that measures a linked text by its label leaves where the person put the item, and the size they gave it', () => {
  const text = `Paid, see [the order](${LONG})`
  const box = (id: string, p: Partial<BoardItem>): BoardItem => ({ id, type: 'sticky', x: 20, y: 20, w: 160, h: 400, parent: 'diagram.k', text, createdBy: 'agent', ...p })
  const paper: BoardItem = { id: 'diagram.k', type: 'frame', x: 0, y: 0, w: 900, h: 900, text: 'K', data: { diagram: { kind: 'event-storming', key: 'k', source: 'design/k.es.yaml' } } }
  // drawn by an older version, tall for the address; then the person moved one and resized the other
  const log: LoggedChange[] = [
    { author: 'agent', note: 'design_draw: k.es.yaml', ops: [paper, box('k.event.a', {}), box('k.event.b', { x: 300 }), box('k.event.c', { x: 600 })].map((item) => ({ kind: 'add', item })) },
    { author: 'user', ops: [{ kind: 'update', id: 'k.event.a', patch: { x: 500, y: 600 } }, { kind: 'update', id: 'k.event.b', patch: { w: 240, h: 200 } }] },
  ]
  const now = { 'diagram.k': paper, 'k.event.a': box('k.event.a', { x: 500, y: 600 }), 'k.event.b': box('k.event.b', { x: 300, w: 240, h: 200 }), 'k.event.c': box('k.event.c', { x: 600 }) }
  const drawn = [paper, box('k.event.a', { h: 110 }), box('k.event.b', { x: 300, h: 110 }), box('k.event.c', { x: 600, h: 110 })]
  const { ops } = explainRedraw(now, drawn, redrawInputs(log), { prefix: 'k.', keep: new Set(['diagram.k']), frame: 'diagram.k' })
  const patch = (id: string) => (ops.find((o) => o.id === id)?.patch ?? {}) as Partial<BoardItem>
  for (const id of ['k.event.a', 'k.event.b']) for (const k of ['x', 'y', 'w', 'h'] as const) assert.equal(patch(id)[k], undefined, `${id} keeps its ${k}`)
  assert.equal(patch('k.event.c').h, 110, 'one nobody touched follows the label')
})
