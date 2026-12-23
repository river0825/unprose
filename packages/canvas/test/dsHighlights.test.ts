// A domain story's highlights (docs/diagrams.md §6b "Highlights"): elements marked by category wherever they are in the
// story — a colour and a letter on each, named in the legend, nothing drawn around them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkDomainStory, normalizeDomainStory, type DomainStoryContent } from '../src/diagrams/domainStory.js'
import { domainStoryLayoutFindings } from '../src/diagrams/domainStoryLayout.js'
import { DS_HIGHLIGHT_COLORS, highlightLetter, highlightSeqBox, highlightTabAt, highlightTabs, highlightsOf, sayHighlights, type DsHighlightMark } from '../src/diagrams/dsHighlights.js'
import { designFromObject, lintDesignContent } from '../src/diagrams/designFile.js'
import { renderDomainStory } from '../src/templates/domain-story.js'
import { toEgon } from '../src/diagrams/egon.js'
import { explainRedraw, type BoardItem } from '../src/diagrams/redraw.js'
import { renderSnapshot } from '../src/snapshot.js'
import { checkLayout } from '../src/layoutCheck.js'
import { planWires } from '../src/wireGeometry.js'
import type { Board, Item } from '../src/model.js'

const now = '2026-12-23T00:00:00.000Z'
type Highlight = { id?: string; text: string; color: string; members?: string[] }
/** Three categories whose members interleave along the story. */
const THREE: Highlight[] = [
  { id: 'manual', text: 'Done by hand', color: 'orange', members: ['request', 'approve', 'archive'] },
  { id: 'outside', text: 'Outside our company', color: 'blue', members: ['Customer', 'offer'] },
  { id: 'new', text: 'New this year', color: 'green', members: ['crm', 'invoice'] },
]
const story = (highlights?: Highlight[], extra: Partial<DomainStoryContent> = {}): DomainStoryContent =>
  ({
    scope: { granularity: 'coarse-grained', time: 'to-be', purity: 'digitalized' },
    actors: [{ id: 'customer', text: 'Customer', kind: 'person' }, { id: 'sales', text: 'Sales', kind: 'person' }, { id: 'crm', text: 'CRM', kind: 'system' }],
    workObjects: [{ id: 'invoice', text: 'invoice', kind: 'document' }],
    sentences: [
      { id: 'request', actor: 'customer', verb: 'sends', object: 'request', to: 'sales' },
      { id: 'offer', actor: 'sales', verb: 'records', object: 'offer', to: 'crm' },
      { id: 'approve', actor: 'sales', verb: 'asks', to: 'customer' },
      { id: 'bill', actor: 'crm', verb: 'sends', object: 'invoice', to: 'customer' },
      { id: 'archive', actor: 'sales', verb: 'files', object: 'invoice', to: 'crm' },
    ],
    ...(highlights ? { highlights } : {}),
    ...extra,
  }) as DomainStoryContent
const draw = (highlights?: Highlight[], extra?: Partial<DomainStoryContent>) => renderDomainStory(story(highlights, extra), { scope: 'k', now })
const marksOn = (items: Item[], id: string) => highlightsOf(items.find((i) => i.id === id)?.data).map((h) => `${h.mark}:${h.color}`)
const objectOf = (items: Item[], sentence: string) => items.find((i) => i.data?.ds === 'object' && i.data.element === sentence)!

test('every member carries its category: an actor, a sentence, a declared work object in all its sentences', () => {
  const items = draw(THREE)
  const of = (id: string) => marksOn(items, objectOf(items, id).id)
  assert.deepEqual(marksOn(items, items.find((i) => i.data?.ds === 'actor' && i.data.element === 'customer')!.id), ['B:blue'])
  assert.deepEqual(marksOn(items, items.find((i) => i.data?.ds === 'actor' && i.data.element === 'crm')!.id), ['C:green'])
  assert.deepEqual(marksOn(items, items.find((i) => i.data?.ds === 'actor' && i.data.element === 'sales')!.id), [])
  assert.deepEqual(of('request'), ['A:orange'])
  assert.deepEqual(of('offer'), ['B:blue'])
  assert.deepEqual(of('bill'), ['C:green'], 'the declared work object, in this sentence')
  assert.deepEqual(of('archive'), ['A:orange', 'C:green'], 'and in this one, which is in another category too')
  const arrow = items.find((i) => i.type === 'arrow' && i.data?.element === 'approve')!
  assert.deepEqual(marksOn(items, arrow.id), ['A:orange'], 'a sentence without a work object: its arrow')
})

test('an element in two categories shows both, in the order of the file', () => {
  const items = draw([{ text: 'One', color: 'red', members: ['offer'] }, { text: 'Two', color: 'lilac', members: ['offer', 'offer'] }])
  assert.deepEqual(marksOn(items, objectOf(items, 'offer').id), ['A:red', 'B:lilac'])
})

test('an actor drawn again is marked on every drawing; an undeclared work object in every sentence that names it', () => {
  const items = draw([{ text: 'Sales', color: 'pink', members: ['sales', 'offer sheet'] }], {
    sentences: [
      { id: 's1', actor: 'sales', verb: 'writes', object: 'offer sheet' },
      { id: 's2', actor: 'sales', verb: 'sends', object: 'offer sheet', to: 'customer', drawAgain: 'sales' },
    ] as DomainStoryContent['sentences'],
  })
  const drawings = items.filter((i) => i.data?.ds === 'actor' && i.data.element === 'sales')
  assert.equal(drawings.length, 2)
  for (const d of drawings) assert.deepEqual(marksOn(items, d.id), ['A:pink'])
  for (const s of ['s1', 's2']) assert.deepEqual(marksOn(items, objectOf(items, s).id), ['A:pink'])
})

test('interleaved categories are no groups: no outline, no overlap finding, nothing for the lint to warn about', () => {
  const items = draw(THREE)
  assert.equal(items.some((i) => i.data?.ds === 'group'), false)
  const found = [...checkDomainStory(story(THREE)), ...domainStoryLayoutFindings(story(THREE))]
  assert.deepEqual(found.filter((f) => f.rule === 'groups-overlap' || f.rule === 'group-outlines-overlap'), [])
  assert.deepEqual(domainStoryLayoutFindings(story(THREE)), domainStoryLayoutFindings(story()))
})

test('the same members as groups do overlap: what the highlights are for', () => {
  const groups = THREE.map(({ text, members }) => ({ text, members })) as DomainStoryContent['groups']
  const found = [...checkDomainStory(story(undefined, { groups })), ...domainStoryLayoutFindings(story(undefined, { groups }))]
  assert.ok(found.some((f) => f.rule === 'groups-overlap' || f.rule === 'group-outlines-overlap'))
})

test('the lint says which member matches nothing, and which colours there are', () => {
  const f = checkDomainStory(story([{ text: 'Done by hand', color: 'orange', members: ['request', 'nobody'] }])).find((x) => x.rule === 'unresolved-reference')
  assert.match(f?.message ?? '', /highlight "Done by hand": member "nobody" matches no actor, work object or sentence/)
  assert.equal(f?.severity, 'warning')
  assert.throws(() => normalizeDomainStory(story([{ text: 'x', color: 'teal', members: ['request'] }])), /"teal\\*" is not a highlight colour — use one of orange, blue, yellow, pale-yellow, lilac, green, pink, red, purple/)
  assert.throws(() => normalizeDomainStory(story([{ text: 'x', members: ['request'] } as unknown as Highlight])), /a highlight needs a colour/)
  const design = designFromObject('t.domain-story.yaml', { diagram: 'domain-story', ...story([{ text: 'x', color: 'grey', members: ['request'] }]) } as never)
  assert.match(JSON.stringify(lintDesignContent(design as never)), /highlights\[0\]\.color: .*is not a highlight colour/)
})

test('a category without members, and two of one colour, are said', () => {
  const rules = (h: Highlight[]) => checkDomainStory(story(h)).filter((f) => f.rule.startsWith('highlight-')).map((f) => `${f.severity} ${f.rule} ${f.element}`)
  assert.deepEqual(rules([{ id: 'a', text: 'A', color: 'red' }]), ['warning highlight-empty a'])
  assert.deepEqual(rules([{ id: 'a', text: 'A', color: 'red', members: ['request'] }, { id: 'b', text: 'B', color: 'red', members: ['offer'] }]), ['info highlight-color-shared b'])
  assert.deepEqual(rules(THREE), [])
})

test('highlights change nothing else: the same elements, ids, places and sizes as without them', () => {
  const bare = (items: Item[]) => items.filter((i) => !String(i.data?.ds).startsWith('legend-highlight')).map((i) => ({ ...i, data: { ...i.data, highlights: undefined } }))
  const plain = bare(draw())
  const marked = bare(draw(THREE))
  assert.deepEqual(marked.filter((i) => i.type !== 'frame'), plain.filter((i) => i.type !== 'frame'))
  assert.equal(JSON.stringify(draw()).includes('highlight'), false)
})

test('on a redraw the marks stay with an element the person moved, and go when the file drops them', () => {
  const drawn = (h?: Highlight[]) => draw(h) as unknown as BoardItem[]
  const id = objectOf(draw(THREE), 'request').id
  const board = Object.fromEntries(drawn(THREE).map((i) => [i.id, i.id === id ? { ...i, x: Number(i.x) + 400, y: Number(i.y) + 90 } : i]))
  const apply = (h?: Highlight[]) => {
    const { ops } = explainRedraw(board, drawn(h), { placed: new Set([id]) }, { prefix: 'k.' })
    const next: Record<string, BoardItem> = { ...board }
    for (const op of ops as Array<{ kind: string; id: string; patch?: Partial<BoardItem> }>) {
      if (op.kind === 'update') next[op.id] = { ...next[op.id], ...op.patch } as BoardItem
      if (op.kind === 'delete' || op.kind === 'remove') delete next[op.id]
    }
    return next
  }
  const same = apply(THREE)
  assert.equal(same[id].x, board[id].x, 'where the person put it')
  assert.deepEqual(highlightsOf(same[id].data as never).map((h) => h.mark), ['A'])
  const recoloured = apply([{ ...THREE[0], color: 'purple' }, ...THREE.slice(1)])
  assert.equal(recoloured[id].x, board[id].x)
  assert.deepEqual(highlightsOf(recoloured[id].data as never).map((h) => h.color), ['purple'])
  const dropped = apply()
  assert.equal(dropped[id].x, board[id].x)
  assert.equal(JSON.stringify(dropped).includes('highlight'), false, 'no mark and no legend entry is left')
})

test('Egon.io gets the first category as the colour of the pictogram; nothing marked stays black', () => {
  const objs = (h?: Highlight[]) => (toEgon(story(h)) as { domainStory: { businessObjects: Array<{ name: string; type: string; pickedColor?: string }> } }).domainStory.businessObjects
  const ink = (h: Highlight[] | undefined, name: string) => objs(h).filter((o) => o.name === name).map((o) => o.pickedColor)
  assert.deepEqual(ink(THREE, 'Customer'), ['#4f8fd8'])
  assert.deepEqual(ink(THREE, 'Sales'), ['black'])
  assert.deepEqual(ink(THREE, 'invoice'), ['#66b664', '#d9922e'], 'in two categories: the first of the file')
  assert.ok(objs().every((o) => o.pickedColor === 'black'))
})

test('letters and stored marks', () => {
  assert.deepEqual([0, 25, 26, 27, 52].map(highlightLetter), ['A', 'Z', 'AA', 'AB', 'BA'])
  assert.deepEqual(highlightsOf({ highlights: [null, { text: 'x' }, { text: 'x', mark: 'A', color: 'teal' }, { id: 'a', text: 'x', mark: 'A', color: DS_HIGHLIGHT_COLORS[0] }] }).length, 1)
  assert.deepEqual(highlightsOf({ highlights: 'no' }), [])
})

const toBoard = (items: Item[]): Board => ({ id: 'b', title: 't', kind: 'freeform', seq: 1, createdAt: now, updatedAt: now, items: Object.fromEntries(items.map((i) => [i.id, i])) })

test('the legend names every category that marks something, with its letter and colour, under the rest', () => {
  const legendOf = (h?: Highlight[], extra?: Partial<DomainStoryContent>) => draw(h, extra).filter((i) => i.data?.ds === 'legend-highlight')
  assert.deepEqual(legendOf(THREE).map((i) => [i.id, i.text, ...highlightsOf(i.data).map((h) => `${h.mark}:${h.color}`)]), [
    ['k.legend.highlight-manual', 'Done by hand', 'A:orange'],
    ['k.legend.highlight-outside', 'Outside our company', 'B:blue'],
    ['k.legend.highlight-new', 'New this year', 'C:green'],
  ])
  assert.deepEqual(legendOf(), [])
  // one that marks nothing is left out, and the others keep the letter they have on the elements
  assert.deepEqual(legendOf([{ text: 'Nobody', color: 'red', members: ['nobody'] }, THREE[1]]).flatMap((i) => highlightsOf(i.data).map((h) => h.mark)), ['B'])
  // under the kinds of note, on nothing else
  const items = draw([...THREE, { text: 'Four', color: 'pink', members: ['sales'] }], { annotations: [{ on: 'request', text: 'slow', kind: 'pain' }] as DomainStoryContent['annotations'] })
  const own = items.filter((i) => i.data?.ds === 'legend-highlight')
  assert.ok(own[3].y > own[0].y, 'the fourth on a second row')
  const rest = items.filter((i) => i.type !== 'arrow' && i.type !== 'frame' && !own.includes(i))
  for (const o of own) for (const r of rest) assert.ok(o.y >= r.y + r.h || r.y >= o.y + o.h || o.x >= r.x + r.w || r.x >= o.x + o.w, `${o.id} on ${r.id}`)
})

test('the layout check finds nothing about highlights', () => {
  assert.deepEqual(checkLayout(toBoard(draw(THREE)), { limit: 200 }).findings, checkLayout(toBoard(draw()), { limit: 200 }).findings)
})

test('the snapshot draws plates, letters and the legend, solid in both themes; without letters in a thumbnail', () => {
  const svg = (theme: 'light' | 'dark', h?: Highlight[]) => renderSnapshot(toBoard(draw(h)), { theme }).svg
  for (const c of ['#fdd598', '#b6d9fc', '#c8eec5']) assert.ok(svg('light', THREE).includes(`fill="${c}"`), c)
  for (const c of ['#544229', '#2b415c', '#324d39']) assert.ok(svg('dark', THREE).includes(`fill="${c}"`), c)
  assert.match(svg('light', THREE), /font-weight="600" text-anchor="middle" fill="#17130f">A<\/text>/)
  assert.match(svg('dark', [{ text: 'P', color: 'purple', members: ['sales'] }]), /fill="#ffffff">A<\/text>/)
  assert.ok(!svg('light').includes('#fdd598'))
  // nine categories on one element: no NaN, no more than six tabs
  const many = DS_HIGHLIGHT_COLORS.map((color, i) => ({ text: `c${i}`, color, members: ['sales', 'approve'] }))
  assert.doesNotMatch(svg('light', many), /NaN|undefined/)
  assert.match(svg('light', many), />\+4<\/text>/)
})

test('where the letters go: inside the icon box, none on another, and verbs keep off those at a number', () => {
  const hs = (k: number) => DS_HIGHLIGHT_COLORS.slice(0, k).map((color, i): DsHighlightMark => ({ id: `h${i}`, text: `c${i}`, color, mark: highlightLetter(i) }))
  for (let k = 1; k <= 9; k++) {
    const at = highlightTabs(hs(k)).map((_, i, all) => highlightTabAt(i, all.length))
    for (const [i, a] of at.entries()) {
      assert.ok(a.x + 36 >= 0 && a.y >= 0 && a.y + 16 <= 56)
      for (const b of at.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 16 || Math.abs(a.y - b.y) >= 16, `${k} categories`)
    }
  }
  assert.equal(highlightSeqBox([], false), undefined)
  assert.equal(sayHighlights(hs(2)), 'Highlights: A c0, B c1')
  const items = draw([{ text: 'x', color: 'red', members: ['approve'] }])
  const plan = planWires(toBoard(items)).get(items.find((i) => i.type === 'arrow' && i.data?.element === 'approve')!.id)!
  const box = highlightSeqBox(hs(1), (plan.shape.points[1] ?? plan.shape.p2).x < plan.shape.p1.x)!
  const [x, y] = [plan.seq!.x + box.x, plan.seq!.y + box.y]
  const l = plan.label!
  assert.ok(Math.abs(l.x - (x + box.w / 2)) >= (l.w + box.w) / 2 || Math.abs(l.y - (y + box.h / 2)) >= (l.h + box.h) / 2, 'the verb is off the letter')
})

test('the lint says when a marked sentence is not drawn, and when an element has too many categories', () => {
  const found = (h: Highlight[], extra?: Partial<DomainStoryContent>) => checkDomainStory(story(h, extra)).filter((f) => f.rule.startsWith('highlight-')).map((f) => `${f.severity} ${f.rule} ${f.element}`)
  assert.deepEqual(found([{ text: 'x', color: 'red', members: ['think'] }], { sentences: [{ id: 'think', actor: 'sales', verb: 'thinks', to: 'sales' }] as DomainStoryContent['sentences'] }), ['warning highlight-not-drawn think'])
  const four = ['red', 'blue', 'green', 'pink'].map((color) => ({ text: color, color, members: ['sales'] }))
  assert.deepEqual(found(four), ['info highlight-many sales'])
  assert.deepEqual(found(four.slice(1)), [])
})

test('a category name too long for two legend lines is cut with an ellipsis in the snapshot, a short one is not', () => {
  const svg = (text: string) => renderSnapshot(toBoard(draw([{ text, color: 'green', members: ['sales'] }])), { theme: 'light' }).svg
  assert.match(svg('Kept in the ticket system until the season closes and the archive takes it over from us'), /Kept in the.*<\/tspan><tspan[^>]*>[^<]*…<\/tspan>/)
  assert.match(svg('Kept until the season closes and then it goes'), /Kept until[^…]*it goes<\/tspan>/)
})
