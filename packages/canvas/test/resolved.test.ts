// Resolved comment threads (docs/canvas.md "Resolved threads"): who stamps the mark, what reopens a thread, stale read
// receipts, one call that replies and resolves, what agents read, wait and diff, and that no picture draws them.
import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startServer, type RunningServer } from '../src/server.js'
import { AccessService } from '../src/access.js'
import { MemoryAccessStore } from '../src/adapters/access/index.js'
import { MemoryBoardRepository } from '../src/adapters/boards/index.js'
import type { Board, Item, Op } from '../src/model.js'
import { ResolveError, resolvedMark, resolvedOf, resolvedThreads, stampResolved, withoutResolved } from '../src/resolved.js'
import { readBoard } from '../src/read.js'
import { renderSnapshot } from '../src/snapshot.js'
import { renderThumb } from '../src/thumb.js'
import { checkLayout } from '../src/layoutCheck.js'

const T0 = '2026-12-01T10:00:00.000Z'
const NOW = '2026-12-02T10:00:00.000Z'
const it = (id: string, extra: Partial<Item> = {}): Item => ({ id, type: 'sticky', x: 0, y: 0, w: 160, h: 110, createdBy: 'agent', updatedBy: 'agent', updatedAt: T0, ...extra })
const note = (id: string, target: string, extra: Partial<Item> = {}): Item => it(id, { type: 'comment', target, text: `text of ${id}`, x: 300, w: 200, h: 90, createdBy: 'user', updatedBy: 'user', ...extra })
const MARK = { by: 'person', at: T0 }
const boardOf = (...items: Item[]): Board => ({ id: 'b', title: 'B', kind: 'freeform', seq: 1, createdAt: T0, updatedAt: T0, items: Object.fromEntries(items.map((i) => [i.id, i])) }) as Board
const dataOf = (op: Op) => (op.kind === 'add' ? op.item.data : op.kind === 'update' ? op.patch.data : undefined) as Record<string, unknown> | undefined

let srv: RunningServer
let base = ''
const store = new MemoryBoardRepository()
const access = new AccessService({ store: new MemoryAccessStore() })
let A = ''
let RO = ''
let OTHER = ''
let otherBoard = ''
before(async () => {
  srv = await startServer({ port: 0, host: '127.0.0.1', store, webDist: '/nonexistent', access })
  base = `http://127.0.0.1:${srv.port}`
  otherBoard = fresh().id
  A = access.createToken({ name: 'agent-a' }, 't').token
  RO = access.createToken({ name: 'reader', scope: 'read' }, 't').token
  OTHER = access.createToken({ name: 'agent-o', boards: [otherBoard] } as never, 't').token
})
after(() => srv.close())

const REMOTE = { 'x-forwarded-for': '203.0.113.9', 'cf-connecting-ip': '203.0.113.9' }
const as = (token?: string): Record<string, string> => (token ? { ...REMOTE, authorization: `Bearer ${token}` } : {})
async function ops(id: string, list: unknown[], token?: string) {
  const r = await fetch(`${base}/api/boards/${id}/ops`, { method: 'POST', headers: { 'content-type': 'application/json', ...as(token) }, body: JSON.stringify({ ...(token ? {} : { author: 'user' }), ops: list }) })
  return { status: r.status, body: (await r.json()) as Record<string, any> }
}
const get = async (p: string, token?: string) => (await (await fetch(base + p, { headers: as(token) })).json()) as Record<string, any>
function fresh(...extra: Item[]): Board {
  return store.create({ title: 'resolved', kind: 'freeform', items: [it('paid', { text: 'Order paid' }), note('c1', 'paid'), note('c2', 'paid', { x: 600 }), ...extra] })
}
const root = (id: string, c = 'c1') => store.get(id)!.items[c]
const reply = (id: string, target: string, data?: Record<string, unknown>) => ({ kind: 'add', item: { id, type: 'comment', target, text: `text of ${id}`, x: 0, y: 0, w: 200, h: 90, ...(data ? { data } : {}) } })
const resolve = (id = 'c1', v: unknown = true) => ({ kind: 'update', id, patch: { data: { resolved: v } } })

test('the canvas stamps who and when; resolving again keeps the first mark; null reopens', async () => {
  const b = fresh()
  assert.equal((await ops(b.id, [resolve()])).status, 200)
  const first = resolvedMark(root(b.id))!
  assert.equal(first.by, 'person')
  assert.equal((await ops(b.id, [resolve()], A)).status, 200)
  assert.deepEqual(resolvedMark(root(b.id)), first)
  assert.equal(root(b.id, 'c2').data?.resolved, undefined, 'the other thread is untouched')
  await ops(b.id, [resolve('c1', null)])
  assert.equal('resolved' in (root(b.id).data ?? {}), false)
  await ops(b.id, [resolve()], A)
  assert.equal(resolvedMark(root(b.id))!.by, 'agent-a')
})

test('a mark sent as an object is not believed: no forged name, and an old receipt does not resolve again', async () => {
  const b = fresh()
  await ops(b.id, [resolve('c1', { by: 'someone', at: T0 })], A)
  assert.equal(root(b.id).data?.resolved, undefined)
  await ops(b.id, [resolve()])
  const stale = { ...root(b.id).data }
  await ops(b.id, [resolve('c1', null)])
  await ops(b.id, [{ kind: 'update', id: 'c1', patch: { data: { ...stale, seenBy: ['agent'] } } }], A)
  assert.equal(root(b.id).data?.resolved, undefined, 'still open')
  assert.deepEqual(root(b.id).data?.seenBy, ['agent'])
  // and the other way round: a receipt from before the thread was resolved leaves it resolved
  const open = { ...root(b.id).data }
  await ops(b.id, [resolve()])
  await ops(b.id, [{ kind: 'update', id: 'c1', patch: { data: { ...open, seenBy: ['agent', 'user'] } } }], A)
  assert.ok(resolvedMark(root(b.id)))
})

test('a person\'s reply reopens in the same change and reaches the agent; an agent\'s reply neither reopens nor resolves', async () => {
  const b = fresh()
  await ops(b.id, [reply('r0', 'c1')], A)
  assert.equal(root(b.id).data?.resolved, undefined, 'an answer does not resolve')
  await ops(b.id, [resolve()])
  await ops(b.id, [reply('r1', 'c1')], A)
  assert.ok(resolvedMark(root(b.id)), 'an agent\'s answer does not reopen')
  const since = store.get(b.id)!.seq
  const waiting = get(`/api/boards/${b.id}/wait?since=${since}&timeout=5000&quiet=0&author=user`, A)
  const r = await ops(b.id, [reply('r2', 'c1')])
  assert.equal(r.body.change.ops.length, 2, 'the reply and the reopening are one change')
  assert.equal(root(b.id).data?.resolved, undefined)
  const w = await waiting
  assert.equal(w.timedOut, false)
  assert.match(w.lines.join('\n'), /replied in thread .*text of r2/)
  assert.match(w.lines.join('\n'), /reopened \(it was resolved\)/)
})

test('resolving alone wakes nobody, and the diff says it in words', async () => {
  const b = fresh()
  const since = store.get(b.id)!.seq
  await ops(b.id, [resolve()])
  const w = await get(`/api/boards/${b.id}/wait?since=${since}&timeout=150&quiet=0&author=user`, A)
  assert.equal(w.timedOut, true)
  const d = await get(`/api/boards/${b.id}/diff?since=${since}`, A)
  assert.match(d.lines.join('\n'), /comment "text of c1".*: resolved$/m)
  assert.doesNotMatch(d.lines.join('\n'), /data changed/)
})

test('MCP: one canvas_add_items replies and resolves; reads and context only count; ids still reads the thread', async () => {
  const b = fresh()
  const c = new Client({ name: 't', version: '1' })
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: as(A) } }))
  const call = async (name: string, args: Record<string, unknown>) => (await c.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> }
  const r = await call('canvas_add_items', { id: b.id, kind: 'freeform', content: { items: [{ type: 'comment', target: 'c1', text: 'Done, it is in v2', data: { resolve: true } }] } })
  assert.equal(r.isError, undefined, r.content[0].text)
  assert.match(r.content[0].text, /resolved thread c1/)
  assert.equal(resolvedMark(root(b.id))!.by, 'agent-a')
  const posted = Object.values(store.get(b.id)!.items).find((i) => i.text === 'Done, it is in v2')!
  assert.equal('resolve' in (posted.data ?? {}), false)
  for (const format of ['outline', 'summary', 'json']) {
    const t = (await call('canvas_read_board', { id: b.id, format })).content[0].text
    assert.match(t, /Resolved threads: 1/, format)
    assert.doesNotMatch(t, /text of c1|Done, it is in v2/, format)
    if (format !== 'summary') assert.match(t, /text of c2/, format)
  }
  assert.match((await call('canvas_read_board', { id: b.id, format: 'summary' })).content[0].text, /1 comment thread\(s\), 1 waiting/)
  const one = (await call('canvas_read_board', { id: b.id, ids: ['c1'] })).content[0].text
  assert.match(one, /text of c1/)
  assert.match(one, /resolved by agent-a/)
  assert.match((await call('canvas_context', { id: b.id })).content[0].text, /Resolved threads: 1/)
  await call('canvas_apply', { id: b.id, ops: [resolve('c1', null)] })
  assert.equal(root(b.id).data?.resolved, undefined)
  await c.close()
})

test('a read-only token and a token for another board cannot resolve', async () => {
  const b = fresh()
  for (const t of [RO, OTHER]) {
    const r = await ops(b.id, [resolve()], t)
    assert.ok(r.status === 403 || r.status === 404, String(r.status))
    assert.ok((await ops(b.id, [reply('x', 'c1', { resolve: true })], t)).status >= 400)
  }
  assert.equal(root(b.id).data?.resolved, undefined)
  // a reply on one's own board that names a thread elsewhere touches nothing there
  assert.equal((await ops(otherBoard, [resolve('c2')], OTHER)).status, 200)
  assert.equal(root(b.id, 'c2').data?.resolved, undefined)
})

test('proposals, TODOs, annotations and handovers are refused in words; a reply points at its root', async () => {
  const b = fresh(
    note('p', 'paid', { data: { discuss: { edit: { file: 'a.yaml', diff: '' } } } }),
    note('t', 'paid', { data: { todo: { state: 'open' } } }),
    note('d', 'paid', { data: { annotation: { on: 'paid', draft: true } } }),
    note('h', 'paid', { data: { handover: { id: 'h1' } } }),
    note('r', 'c1'),
  )
  for (const [id, why] of [['p', /proposal/], ['t', /TODO/], ['d', /proposal|annotation/], ['h', /handover/], ['r', /first comment .*c1/]] as const) {
    const r = await ops(b.id, [resolve(id)])
    assert.equal(r.status, 400, id)
    assert.match(JSON.stringify(r.body), why)
    assert.equal(root(b.id, id).data?.resolved, undefined)
  }
  assert.equal((await ops(b.id, [reply('pr', 'p', { resolve: true })], A)).status, 400)
  assert.equal(store.get(b.id)!.items.pr, undefined, 'nothing of a refused change is kept')
  // a mark that got onto one of them anyway hides nothing
  const p = note('p', 'paid', { data: { todo: { state: 'open' }, resolved: MARK } })
  assert.equal(resolvedOf(boardOf(it('paid'), p), p), undefined)
})

test('one change: resolve with a person\'s reply wins over reopening; an edit of the root in the same change is kept', () => {
  const b = boardOf(it('paid'), note('c1', 'paid', { data: { resolved: MARK, seenBy: ['user'] } }))
  const both = stampResolved(b, [reply('r', 'c1', { resolve: true }) as Op], 'person', 'user', NOW)
  assert.equal(both.length, 1)
  assert.equal(dataOf(both[0])?.resolve, undefined)
  const edited = stampResolved(b, [{ kind: 'update', id: 'c1', patch: { text: 'new' } }, reply('r', 'c1') as Op], 'person', 'user', NOW)
  assert.equal(edited.length, 2)
  assert.deepEqual(edited[0], { kind: 'update', id: 'c1', patch: { text: 'new', data: { resolved: null } } })
  const born = stampResolved(boardOf(it('paid')), [reply('n', 'paid') as Op, reply('m', 'n', { resolve: true }) as Op], 'codex', 'agent', NOW)
  assert.deepEqual(dataOf(born[0])?.resolved, { by: 'codex', at: NOW })
  assert.throws(() => stampResolved(b, [resolve('c1') as Op, reply('z', 'c1', { resolved: true }) as Op], 'x', 'agent', NOW), ResolveError)
})

test('no picture draws a resolved thread or its replies; a board without the field is unchanged', () => {
  const open = boardOf(it('paid', { text: 'Order paid' }), note('c1', 'paid', { x: 20, y: 20 }), note('r', 'c1', { x: 900 }), note('c2', 'paid', { x: 600 }))
  const done = { ...open, items: { ...open.items, c1: { ...open.items.c1, data: { resolved: MARK } } } }
  const bare = { ...open, items: { paid: open.items.paid, c2: open.items.c2 } }
  assert.equal(withoutResolved(open), open)
  assert.deepEqual(resolvedThreads(done).map((i) => i.id), ['c1'])
  assert.equal(renderThumb(done), renderThumb(bare))
  assert.equal(renderSnapshot(done).svg, renderSnapshot(bare).svg)
  assert.notEqual(renderSnapshot(open).svg, renderSnapshot(bare).svg)
  assert.deepEqual(checkLayout(done), checkLayout(bare))
  const asked = renderSnapshot(done, { ids: ['r'] })
  assert.match(asked.notes.join('\n'), /resolved thread is not drawn/)
  assert.doesNotMatch(readBoard(open).text, /Resolved threads/)
})

test('a link to a resolved thread is not dead: it is on the board, just not drawn', () => {
  const b = boardOf(it('paid', { text: 'see [the talk](#c1) and [gone](#nope)' }), note('c1', 'paid', { text: '[old](#nowhere)', data: { resolved: MARK } }))
  const dead = checkLayout(b).findings.filter((f) => f.kind === 'dead-link')
  assert.deepEqual(dead.map((f) => f.id), ['paid'])
  assert.match(dead[0].message, /"gone" \(#nope\)/)
  assert.doesNotMatch(dead[0].message, /#c1/)
})
