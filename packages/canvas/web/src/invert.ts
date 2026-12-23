// Undo and the page's own copy of a change, the pure half of store.ts.
import type { Board, Change, Item, Op } from '../../src/model'
import { resolvedMark, resolvedOf, stampResolved } from '../../src/resolved'

/** How many comments a comment hangs from, among `items`: a thread's root is 0. */
function depth(items: Record<string, Item>, it: Item): number {
  let n = 0
  for (let cur = items[it.target ?? '']; it.type === 'comment' && cur?.type === 'comment' && n < 50; cur = items[cur.target ?? '']) n++
  return n
}

/**
 * The inverse of a change, derived from its `before` snapshot. Items the agent
 * has touched since are left alone (returned in `skipped`) so an undo never
 * silently overwrites the other side of the conversation.
 *
 * `data.resolved` is stamped by the canvas, so it is never sent back as it was (src/resolved.ts): resolving or reopening
 * is undone by asking for the other, and any other change to a comment leaves it out — the thread stays as it is now.
 */
export function invert(entry: Pick<Change, 'ops' | 'before' | 'ts'>, board: Pick<Board, 'items'>): { ops: Op[]; skipped: string[] } {
  const ops: Op[] = []
  const back: Item[] = []
  const skipped: string[] = []
  // the threads as they were: a removed reply's root may still be on the board
  const was: Record<string, Item> = { ...board.items }
  for (const [id, it] of Object.entries(entry.before ?? {})) if (it) was[id] = it
  // last op per id decides the kind of the inverse
  const last = new Map<string, Op>()
  for (const op of entry.ops) last.set(op.kind === 'add' ? op.item.id : op.id, op)
  for (const [id, op] of last) {
    const prev = entry.before?.[id]
    const cur = board.items[id]
    if (cur && cur.updatedBy === 'agent' && cur.updatedAt > entry.ts) {
      skipped.push(id)
      continue
    }
    if (op.kind === 'add' || prev === null || prev === undefined) {
      if (cur) ops.push({ kind: 'remove', id })
    } else if (op.kind === 'remove') {
      if (!cur) back.push(prev)
    } else {
      if (!cur) continue
      const { id: _id, ...fields } = prev
      if (prev.type !== 'comment') {
        ops.push({ kind: 'update', id, patch: fields })
        continue
      }
      const { resolved: _mark, ...data } = prev.data ?? {}
      const sent = op.patch.data as Record<string, unknown> | undefined
      // the canvas echoes a comment's whole data, a removed key left out: no mark in it means the change left the thread open
      const now = sent && Boolean(resolvedMark({ type: 'comment', data: sent }))
      const before = Boolean(resolvedMark(prev))
      const resolved = now === undefined || now === before ? {} : { resolved: before ? true : null }
      ops.push({ kind: 'update', id, patch: { ...fields, ...(prev.data || 'resolved' in resolved ? { data: { ...data, ...resolved } } : {}) } })
    }
  }
  // a comment comes back after the one it answers; a reply says the thread was resolved too, or it would reopen it
  for (const it of back.map((it) => ({ it, d: depth(was, it) })).sort((a, b) => a.d - b.d).map(({ it }) => it)) {
    if (!resolvedOf({ items: was }, it)) ops.push({ kind: 'add', item: it })
    else ops.push({ kind: 'add', item: { ...it, data: { ...it.data, ...(resolvedMark(it) ? { resolved: true } : { resolve: true }) } } })
  }
  return { ops, skipped }
}

/**
 * The ops as this page draws them before the canvas answers. Resolving, reopening and a person's reply mean here what they
 * mean there (stampResolved), and a comment's data is merged as the canvas merges it: a key goes only when it is null.
 */
export function drawnOps(board: Pick<Board, 'items'>, ops: Op[], now = new Date().toISOString()): Op[] {
  let stamped: Op[]
  try {
    stamped = stampResolved(board, ops, 'person', 'user', now)
  } catch {
    return ops // the canvas refuses it and says why
  }
  return stamped.map((op) => {
    const cur = op.kind === 'update' ? board.items[op.id] : undefined
    if (op.kind !== 'update' || cur?.type !== 'comment' || !op.patch.data) return op
    const data = Object.fromEntries(Object.entries({ ...cur.data, ...op.patch.data }).filter(([, v]) => v !== null))
    return { ...op, patch: { ...op.patch, data } }
  })
}
