import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Board, Item } from '../src/model.js'
import type { DomainStoryContent } from '../src/diagrams/domainStory.js'
import { renderDomainStory } from '../src/templates/domain-story.js'
import { highlightMembers } from '../web/src/diagrams/highlightMembers.js'

const story: DomainStoryContent = {
  actors: [{ id: 'clerk', text: 'Clerk' }, { id: 'boss', text: 'Boss' }, { id: 'shop', text: 'Shop' }],
  workObjects: [{ id: 'form', text: 'form' }, { id: 'bill', text: 'bill' }],
  sentences: [
    { id: 'fill', actor: 'clerk', verb: 'fills in', object: 'form', to: 'boss' },
    { id: 'call', actor: 'boss', verb: 'calls', to: 'shop' },
    { id: 'pay', actor: 'clerk', verb: 'pays', object: 'bill', to: 'shop' },
  ],
  highlights: [
    { id: 'hand', text: 'By hand', color: 'orange', members: ['clerk', 'call', 'form', 'pay'] },
    { id: 'alone', text: 'Alone', color: 'blue', members: ['boss'] },
  ],
} as DomainStoryContent

const drawn = (scope: string, frame: string) => renderDomainStory(story, { scope, now: '2026-12-23T00:00:00Z' }).map((i) => (i.type === 'arrow' ? i : { ...i, parent: frame }))
const boardOf = (items: Item[]) => ({ items: Object.fromEntries(items.map((i) => [i.id, i])) }) as unknown as Board
const one = boardOf(drawn('ds', 'f1'))
const list = (b: Board, id: string, category: string) => highlightMembers(b, b.items[id], category)
const noNumber = (s: string | undefined) => s?.replace(/^\S+ /, '')

test('from the legend: actors first, then the sentences in order — a work object by its name with its sentence, a sentence without one by its words', () => {
  const [clerk, form, call, bill, ...rest] = list(one, 'ds.legend.highlight-hand', 'hand')
  assert.deepEqual(rest, [])
  assert.deepEqual(clerk, { ids: ['ds.actor.clerk'], name: 'Clerk', sub: 'actor' })
  assert.deepEqual([form.name, noNumber(form.sub)], ['form', 'Clerk fills in form to Boss'])
  assert.deepEqual([noNumber(call.name), call.sub], ['Boss calls to Shop', undefined])
  assert.deepEqual([bill.name, noNumber(bill.sub)], ['bill', 'Clerk pays bill to Shop'])
  assert.deepEqual(list(one, 'ds.legend.highlight-alone', 'alone').map((m) => m.name), ['Boss'])
})

test('from an element: the others, not itself', () => {
  assert.deepEqual(list(one, 'ds.object.pay', 'hand').map((m) => m.name === 'Clerk' || m.name === 'form' || noNumber(m.name)), [true, true, 'Boss calls to Shop'])
  assert.deepEqual(list(one, 'ds.actor.boss', 'alone'), [])
})

test('a second story on the board with the same category keeps its members to itself', () => {
  const two = boardOf([...drawn('ds', 'f1'), ...drawn('dt', 'f2')])
  const call = Object.values(two.items).find((i) => i.type === 'arrow' && i.data?.element === 'call' && i.id.includes('ds'))!
  for (const id of ['ds.actor.clerk', 'ds.legend.highlight-hand', call.id]) for (const m of list(two, id, 'hand')) for (const i of m.ids) assert.match(i, /ds\./)
})

test('an actor drawn twice is one member with both drawings, the first one first; from either, the other is itself', () => {
  const clerk = one.items['ds.actor.clerk']
  const again = { ...clerk, id: 'ds.actor.a-second-clerk', data: { ...clerk.data, occurrence: true } } as Item
  const b = boardOf([again, ...Object.values(one.items)])
  assert.deepEqual(list(b, 'ds.object.pay', 'hand')[0], { ids: ['ds.actor.clerk', 'ds.actor.a-second-clerk'], name: 'Clerk', sub: 'actor · drawn 2 times' })
  assert.ok(!list(b, again.id, 'hand').some((m) => m.name === 'Clerk'))
})

test('a sentence of several arrows is one member, and itself from each of them', () => {
  const arrow = Object.values(one.items).find((i) => i.type === 'arrow' && i.data?.element === 'call')!
  const b = boardOf([...Object.values(one.items), { ...arrow, id: `${arrow.id}.2` }])
  assert.deepEqual(list(b, 'ds.actor.clerk', 'hand').find((m) => m.ids.includes(arrow.id))?.ids, [arrow.id, `${arrow.id}.2`])
  assert.ok(!list(b, `${arrow.id}.2`, 'hand').some((m) => m.ids.includes(arrow.id)))
})
