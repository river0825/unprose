// The structure diagram's file format and lint (docs/diagrams.md "structure"): every rule fires on the file that breaks
// it and stays quiet on the example. Drawing and routing: structureLayout.test.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import YAML from 'yaml'
import { checkStructure, normalizeStructure, structureSchema } from '../src/diagrams/structure.js'
import { designFromObject, lintDesignContent } from '../src/diagrams/designFile.js'
import { bakeryYaml, festivalYaml, library, libraryYaml } from './fixtures-structure.js'

const TODAY = '2026-03-10'
const node = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id, kind: 'person' as const, does: 'works', ...extra })
const link = (from: string, to: string, extra: Record<string, unknown> = {}) => ({ from, to, kind: 'data' as const, label: 'x', ...extra })
const two = { nodes: [node('a'), node('b')], links: [link('a', 'b')] }
const check = (c: unknown, o: Record<string, unknown> = {}) => checkStructure(structureSchema.parse(c), { today: TODAY, title: 'T', ...o })
const find = (c: unknown, rule: string, o: Record<string, unknown> = {}) => check(c, o).filter((f) => f.rule === rule)
const one = (c: unknown, rule: string, severity: string, message: string | RegExp, o: Record<string, unknown> = {}) => {
  const got = find(c, rule, o)
  assert.equal(got.length, 1, `${rule}: ${JSON.stringify(check(c, o))}`)
  assert.equal(got[0].severity, severity)
  if (typeof message === 'string') assert.equal(got[0].message, message)
  else assert.match(got[0].message, message)
}

test('the example file: kind and key from its name, no findings', () => {
  const d = designFromObject('design/town-library.structure.yaml', YAML.parse(libraryYaml))
  assert.equal(d.kind, 'structure')
  assert.equal(d.key, 'town-library-structure')
  assert.deepEqual(checkStructure(structureSchema.parse(d.content), { today: TODAY, title: d.title, key: d.key }), [])
  assert.deepEqual(lintDesignContent(d).filter((f) => f.severity !== 'info'), [])
  for (const [name, text] of [['bakery', bakeryYaml], ['festival', festivalYaml]])
    assert.deepEqual(lintDesignContent(designFromObject(`${name}.structure.yaml`, YAML.parse(text))).filter((f) => f.severity !== 'info'), [], name)
})

test('schema: closed lists, required fields, dates written either way', () => {
  const bad = (c: unknown, at: RegExp) => {
    const r = structureSchema.safeParse(c)
    assert.equal(r.success, false, JSON.stringify(c))
    assert.match(r.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'), at)
  }
  bad({ nodes: [node('a', { kind: 'robot' })] }, /nodes\.0\.kind/)
  bad({ nodes: [node('a', { does: undefined })] }, /nodes\.0\.does/)
  bad({ nodes: [node('A b')] }, /nodes\.0\.id/)
  bad({ nodes: [node('a', { as_of: 'yesterday' })] }, /nodes\.0\.as_of/)
  bad({ nodes: [node('a', { as_of: '2026-02-30' })] }, /nodes\.0\.as_of/)
  bad({ nodes: [node('a', { facts: Array(5).fill({ label: 'n', value: 1 }) })] }, /nodes\.0\.facts/)
  bad({ ...two, links: [link('a', 'b', { kind: undefined })] }, /links\.0\.kind/)
  bad({ ...two, labels: { robot: 'x' } }, /labels/)
  bad({ nodes: Array.from({ length: 41 }, (_, i) => node(`n${i}`)) }, /41 nodes — a structure holds 40 at most\. Split it: one diagram for the whole, one per part, joined with opens/)
  assert.equal(structureSchema.parse({ nodes: [], as_of: new Date('2026-03-02') }).as_of, '2026-03-02')
  assert.equal(structureSchema.parse({ nodes: [], as_of: '2026-03-02' }).as_of, '2026-03-02')
})

test('normalize: a back is its own wire, one pair; the nearest date wins; groups nest once', () => {
  const m = normalizeStructure(library())
  assert.equal(m.links.length, 7)
  const [out, back] = m.links
  assert.deepEqual([out.from, out.to, out.kind, out.pair, back.from, back.to, back.kind, back.pair], ['librarian', 'assistant', 'control', 'out', 'assistant', 'librarian', 'data', 'back'])
  assert.equal(m.nodes.find((n) => n.id === 'register')!.facts[0].as_of, '2026-03-02')
  // back without a kind is the same kind as the link
  assert.equal(normalizeStructure({ nodes: [node('a'), node('b')], links: [link('a', 'b', { kind: 'event', back: { label: 'y' } })] }).links[1].kind, 'event')
  const nearest = normalizeStructure({ as_of: '2026-01-01', nodes: [node('a', { as_of: '2026-01-02', facts: [{ label: 'p', value: 1 }, { label: 'q', value: 2, as_of: '2026-01-03' }] })] })
  assert.deepEqual(nearest.nodes[0].facts.map((f) => f.as_of), ['2026-01-02', '2026-01-03'])
  const g = normalizeStructure({ nodes: [node('a'), node('b')], groups: [{ id: 'out', name: 'Out', members: ['a', 'in'] }, { id: 'in', name: 'In', members: ['b'] }] })
  assert.deepEqual(g.groups.map((x) => [x.id, x.parent, x.nodes]), [['out', undefined, ['a']], ['in', 'out', ['b']]])
})

test('normalize: what cannot be drawn is left out, the rest stays', () => {
  const m = normalizeStructure({
    nodes: [node('a'), node('b')],
    groups: [{ id: 'g', name: 'G', members: ['a', 'ghost', 'h'] }, { id: 'h', name: 'H', members: ['b', 'g'] }],
    links: [link('a', 'b'), link('a', 'ghost'), link('a', 'g'), link('a', 'a')],
  })
  assert.equal(m.links.length, 1)
  assert.deepEqual(m.groups.map((g) => [g.id, g.parent, g.nodes]), [['g', undefined, ['a']], ['h', 'g', ['b']]])
})

test('errors: nodes, ids and links', () => {
  one({ nodes: [] }, 'no-nodes', 'error', 'a structure needs at least one node: who or what is part of this?')
  one({}, 'no-nodes', 'error', /at least one node/)
  one({ nodes: [node('a'), node('a')] }, 'id-taken', 'error', 'the id "a" is used twice — nodes and groups share one set of ids')
  one({ ...two, groups: [{ id: 'a', name: 'G', members: ['b'] }] }, 'id-taken', 'error', /"a" is used twice/)
  one({ ...two, links: [link('a', 'b'), link('a', 'zed')] }, 'unresolved-reference', 'error', 'link 2 (a → zed): "zed" matches no node, so the line is not drawn')
  one({ ...two, groups: [{ id: 'g', name: 'G', members: ['a', 'zed'] }] }, 'unresolved-reference', 'error', 'group "g": member "zed" matches no node or group')
  one({ ...two, groups: [{ id: 'g', name: 'G', members: ['a'] }], links: [link('a', 'b'), link('b', 'g')] }, 'link-to-group', 'error', 'link 2: "g" is a group — link to the node inside it that sends or receives')
  one({ ...two, links: [link('a', 'b'), link('a', 'a')] }, 'link-to-self', 'error', 'link 2: "a" links to itself — say it in the node\'s does instead')
  one({ ...two, links: [link('a', 'b', { label: undefined })] }, 'link-without-label', 'error', 'link 1 (a → b) has no label — say what is sent or asked')
  one({ ...two, links: [link('a', 'b', { label: '  ' })] }, 'link-without-label', 'error', /has no label/)
  one({ ...two, links: [link('a', 'b', { back: { kind: 'data' } })] }, 'back-without-label', 'error', 'link 1 (a → b): back has no label — say what comes back')
  one({ ...two, nodes: [...two.nodes, node('c', { name: 'Cee' })] }, 'node-without-link', 'error', '"Cee" has no links — link it to what it works with, or leave it out')
  // a line that is not drawn links nothing
  one({ nodes: [node('a'), node('b'), node('c')], links: [link('a', 'b'), link('c', 'zed')] }, 'node-without-link', 'error', /"c" has no links/)
  one(two, 'no-title', 'error', /title/, { title: undefined })
})

test('errors: facts, limits, groups and opens', () => {
  const facts = [{ label: 'n', value: 1 }]
  one({ ...two, nodes: [node('a', { facts }), node('b')] }, 'facts-without-date', 'error', '"a" has facts without a date — add as_of to the fact, the node or the file')
  assert.equal(find({ ...two, nodes: [node('a', { facts, as_of: TODAY }), node('b')] }, 'facts-without-date').length, 0)
  assert.equal(find({ ...two, nodes: [node('a', { facts: [{ ...facts[0], as_of: TODAY }] }), node('b')] }, 'facts-without-date').length, 0)
  one({ ...two, nodes: [node('a', { limit: '2 at once' }), node('b')] }, 'limit-on-other-kind', 'error', '"a" has a limit but is a person — a limit belongs to a resource; use facts for a number')
  assert.equal(find({ ...two, nodes: [node('a', { kind: 'resource', limit: '2 at once' }), node('b')] }, 'limit-on-other-kind').length, 0)
  one({ ...two, groups: [{ id: 'g', name: 'G', members: ['a'] }, { id: 'h', name: 'H', members: ['a'] }] }, 'group-in-two', 'error', '"a" is in two groups ("g" and "h") — a node or group belongs to one')
  one({ ...two, groups: [{ id: 'g', name: 'G', members: ['h'] }, { id: 'h', name: 'H', members: ['i'] }, { id: 'i', name: 'I', members: ['a'] }] }, 'groups-too-deep', 'error', 'group "i" is nested two levels deep — one level is the most; open a second diagram with opens')
  one({ ...two, groups: [{ id: 'g', name: 'G', members: ['a', 'h'] }, { id: 'h', name: 'H', members: ['g'] }] }, 'group-cycle', 'error', 'group "g" and group "h" contain each other')
  one({ ...two, nodes: [node('a', { opens: 'me-structure' }), node('b')] }, 'opens-self', 'error', '"a" opens the diagram it is in', { key: 'me-structure' })
})

test('warnings', () => {
  const many = Array.from({ length: 16 }, (_, i) => node(`n${i}`))
  one({ nodes: many, links: many.slice(1).map((n) => link('n0', n.id)) }, 'split-suggested', 'warning', '16 nodes — over 15 is hard to read. Move one group to its own structure and point a node at it with opens')
  one({ ...two, links: [link('a', 'b'), link('a', 'b', { label: 'y' })] }, 'link-repeated', 'warning', 'links 1 and 2 both go a → b as data — join them into one label')
  one({ ...two, links: [link('a', 'b'), link('b', 'a')] }, 'pair-as-two-links', 'warning', 'links 1 and 2 run both ways between "a" and "b" — write one link with back')
  for (const label of ['1. ask', '2) ask', '① ask', 'Step 1 ask', '第 1 步 派工']) one({ ...two, links: [link('a', 'b', { label })] }, 'label-has-step', 'warning', /starts with a step number — a structure has no order\. Use a workflow or an EventStorming process for order, a domain story for one case told step by step$/)
  for (const label of ['08:00 report', '3 copies', '1.5 tonnes']) assert.equal(find({ ...two, links: [link('a', 'b', { label })] }, 'label-has-step').length, 0, label)
  one({ ...two, nodes: [node('a', { does: '字'.repeat(41) }), node('b')] }, 'does-too-long', 'warning', '"a": does is 82 wide, over 80 — keep it to one sentence; put order in a workflow and one case in a domain story')
  one({ ...two, links: [link('a', 'b', { label: 'x'.repeat(41) })] }, 'text-too-long', 'warning', 'links[0].label is 41 wide, over 40')
  one({ ...two, nodes: [node('a', { name: 'x'.repeat(41) }), node('b')] }, 'text-too-long', 'warning', 'nodes[0].name is 41 wide, over 40')
  one({ ...two, nodes: [node('a', { as_of: '2026-03-11', facts: [{ label: 'n', value: 1 }] }), node('b')] }, 'date-in-future', 'warning', '"a": as_of 2026-03-11 is in the future')
  const opens = { ...two, nodes: [node('a', { opens: 'more-workflow' }), node('b')] }
  assert.equal(find(opens, 'opens-missing').length, 0, 'unknown board: said nothing')
  one(opens, 'opens-missing', 'warning', '"a" opens "more-workflow", which is not on this board — draw that diagram too', { boardKeys: ['me'] })
  assert.equal(find(opens, 'opens-missing', { boardKeys: ['more-workflow'] }).length, 0)
  const d = designFromObject('x.structure.yaml', { title: 'T', ...two, nodes: [node('a', { colour: 'red' }), node('b')] })
  assert.match(lintDesignContent(d).map((f) => f.message).join('\n'), /unknown field `colour` at nodes\[0\]/)
})

test('hints: one node, old facts', () => {
  one({ nodes: [node('a')] }, 'single-node', 'info', 'only one node — add who it works with and what they send each other')
  assert.equal(find({ nodes: [node('a')] }, 'node-without-link').length, 0)
  const facts = (as_of: string) => ({ ...two, nodes: [node('a', { as_of, facts: [{ label: 'n', value: 1 }] }), node('b')] })
  one(facts('2026-02-07'), 'facts-old', 'info', '"a": facts are from 2026-02-07, 31 days ago — check they still hold')
  assert.equal(find(facts('2026-02-08'), 'facts-old').length, 0)
})
