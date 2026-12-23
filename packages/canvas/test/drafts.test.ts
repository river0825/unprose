// Text typed but not sent yet stays with what it is about (web/src/drafts.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Drafts, draftKey, draftNow, dropDraft, sendDraft, type DraftStorage } from '../web/src/drafts.js'

function storage(): DraftStorage & { kept: Map<string, string> } {
  const kept = new Map<string, string>()
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }
}

test('each element has its own draft, and sending one leaves the other', () => {
  const d = new Drafts(() => undefined)
  const [a, b] = [draftKey('board', 'comment', 'a'), draftKey('board', 'comment', 'b')]
  d.set(a, 'for a')
  assert.equal(d.get(b), '')
  d.set(b, 'for b')
  d.set(a, '')
  assert.equal(d.get(a), '')
  assert.equal(d.get(b), 'for b')
})

test('sending empties the field at once; what did not go through is put back', async () => {
  const mem = storage()
  Object.assign(globalThis, { sessionStorage: mem })
  try {
    const sent: string[] = []
    const send = (c: string, result: Promise<boolean> | void) => sendDraft('send', 'reply', c, (text) => (sent.push(text), result))
    for (const c of ['ok', 'lost', 'plain']) mem.kept.set(draftKey('send', 'reply', c), ` ${c} `)
    send('ok', Promise.resolve(true))
    send('ok', Promise.resolve(true)) // the second press of a double click
    send('lost', Promise.resolve(false))
    send('plain', undefined)
    assert.deepEqual(sent, ['ok', 'lost', 'plain'])
    assert.equal(draftNow('send', 'reply', 'lost'), '')
    await new Promise((r) => setTimeout(r))
    assert.deepEqual(['ok', 'lost', 'plain'].map((c) => draftNow('send', 'reply', c)), ['', 'lost', ''])
  } finally {
    delete (globalThis as Record<string, unknown>).sessionStorage
  }
})

test('a key tells board, kind and subject apart; several elements are the same in any order', () => {
  const keys = [
    draftKey('b1', 'chat', []),
    draftKey('b1', 'chat', ['a']),
    draftKey('b1', 'chat', ['a', 'b']),
    draftKey('b1', 'chat', ['a,b']),
    draftKey('b1', 'comment', 'a'),
    draftKey('b1', 'reply', 'a'),
    draftKey('b2', 'chat', ['a']),
  ]
  assert.equal(new Set(keys).size, keys.length)
  const picked = ['b', 'a']
  assert.equal(draftKey('b1', 'chat', picked), draftKey('b1', 'chat', ['a', 'b']))
  assert.deepEqual(picked, ['b', 'a'], 'the selection itself is not reordered')
})

test('a draft survives a reload; a sent one leaves nothing behind', () => {
  const s = storage()
  const key = draftKey('board', 'comment', 'a')
  new Drafts(() => s).set(key, 'half a sen')
  const after = new Drafts(() => s)
  assert.equal(after.get(key), 'half a sen')
  after.set(key, '')
  assert.equal(s.kept.size, 0)
  assert.equal(new Drafts(() => s).get(key), '')
})

test('blocked or full storage keeps the draft for the page', () => {
  const no = () => {
    throw new Error('denied')
  }
  for (const s of [no, () => ({ getItem: no, setItem: no, removeItem: no })] as Array<() => DraftStorage>) {
    const d = new Drafts(s)
    d.set('k', 'text')
    assert.equal(d.get('k'), 'text')
    d.set('k', '')
    assert.equal(d.get('k'), '')
  }
})

test('the field showing a draft hears about changes until it is gone', () => {
  const d = new Drafts(() => undefined)
  let heard = 0
  const stop = d.subscribe(() => heard++)
  d.set('k', 'a')
  stop()
  d.set('k', 'b')
  assert.equal(heard, 1)
})

test('a reply that went with Resolve is forgotten, unless more was typed meanwhile', () => {
  const mem = new Map<string, string>()
  ;(globalThis as Record<string, unknown>).sessionStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) }
  try {
    mem.set(draftKey('b', 'reply', 'c1'), 'ok, once ')
    mem.set(draftKey('b', 'reply', 'c2'), 'ok, once more')
    dropDraft('b', 'reply', 'c1', 'ok, once')
    dropDraft('b', 'reply', 'c2', 'ok, once')
    assert.equal(draftNow('b', 'reply', 'c1'), '')
    assert.equal(draftNow('b', 'reply', 'c2'), 'ok, once more')
    assert.deepEqual([...mem.keys()], [draftKey('b', 'reply', 'c2')])
  } finally {
    delete (globalThis as Record<string, unknown>).sessionStorage
  }
})
