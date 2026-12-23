// Resolved comment threads (docs/canvas.md "Resolved threads"): an ordinary thread someone is done with. Its root carries
// `data.resolved = { by, at }`, stamped by the canvas; without it the thread is open. A resolved thread is not drawn on
// the board, a snapshot or a thumbnail, and agents read only how many there are. Proposals, TODOs, annotations and
// handover threads end in their own ways and are never resolved. Pure.
import { annotationOf, isAnnotationCard, todoOf } from './annotations.js'
import type { Author, Board, Item, Op } from './model.js'
import { displayName, handoverThreadOf, isProposal, threadRoot, whenText } from './routing.js'

type Items = Pick<Board, 'items'>
type Data = Record<string, unknown>

export interface Resolved {
  /** who resolved it: an agent's name, or `person` */
  by: string
  at: string
}

/** The mark on this very item (a thread's root), when it has a well-formed one. */
export function resolvedMark(it: Pick<Item, 'type' | 'data'> | null | undefined): Resolved | undefined {
  if (it?.type !== 'comment') return undefined
  const r = it.data?.resolved as { by?: unknown; at?: unknown } | undefined
  return r && typeof r === 'object' && typeof r.by === 'string' && typeof r.at === 'string' ? { by: r.by, at: r.at } : undefined
}

/** Why the thread of this root cannot be resolved, or undefined when it can. */
export function notResolvable(root: Item): string | undefined {
  if (root.type !== 'comment') return `it is a ${root.type}, not a comment thread`
  if (isProposal(root)) return 'it is a proposal: it ends when it is applied or declined'
  if (todoOf(root)) return 'it is a TODO: check it off with canvas_todo'
  if (isAnnotationCard(root) || annotationOf(root)) return 'it is an annotation, not a conversation'
  if (handoverThreadOf(root)) return 'it is a handover thread: it ends with the handover'
  return undefined
}

/** Is this comment (a root or any reply) in a resolved thread? The mark when it is. */
export function resolvedOf(board: Items, it: Item): Resolved | undefined {
  if (it.type !== 'comment') return undefined
  const root = threadRoot(board, it)
  return notResolvable(root) ? undefined : resolvedMark(root)
}

/** The roots of the resolved threads, the latest resolved first. */
export function resolvedThreads(board: Items): Item[] {
  return Object.values(board.items)
    .filter((it) => resolvedMark(it) && threadRoot(board, it).id === it.id && !notResolvable(it))
    .sort((a, b) => resolvedMark(b)!.at.localeCompare(resolvedMark(a)!.at) || a.id.localeCompare(b.id))
}

/** The board without its resolved threads (roots and replies), except the threads a comment in `keep` is in. */
export function withoutResolved<T extends Items>(board: T, keep: Iterable<string> = []): T {
  const gone = new Set(resolvedThreads(board).map((r) => r.id))
  if (!gone.size) return board
  for (const id of keep) {
    const it = board.items[id]
    if (it?.type === 'comment') gone.delete(threadRoot(board, it).id)
  }
  return { ...board, items: Object.fromEntries(Object.entries(board.items).filter(([, it]) => it.type !== 'comment' || !gone.has(threadRoot(board, it).id))) }
}

/** "resolved by codex-laptop, 2026-12-23 05:10 UTC" */
export const resolvedText = (r: Resolved): string => `resolved by ${r.by === 'person' ? 'the person' : displayName(r.by)}, ${whenText(r.at)}`

/** What an agent reads about them: how many, and how to open one. Empty when there are none. */
export function resolvedLine(n: number): string[] {
  return n ? [`Resolved threads: ${n} — done with, not waiting for you, not listed or drawn (ids: ["<comment id>"] reads one)`] : []
}

/** A `resolved` / `resolve` that asks for something the thread cannot do. */
export class ResolveError extends Error {}

/**
 * `data.resolved` as the canvas keeps it. What a caller sends is an intent, never the mark itself:
 *   - `resolved: true` on a thread's root resolves it: `by` is the caller (`who`: an agent's name, or `person`), `at` is
 *     now; one already resolved keeps its mark;
 *   - `resolved: null` or `false` reopens it;
 *   - any other value is an old copy of the mark (a read receipt writes back all of a comment's data): what the board has stays;
 *   - `resolve: true` on a new reply resolves the thread it answers, in the same change; it is not kept on the reply;
 *   - a person's new reply in a resolved thread reopens it (unless that same reply resolves it). An agent's does not.
 */
export function stampResolved(board: Items, ops: Op[], who: string, author: Author, now: string): Op[] {
  // the board as these ops go along, as far as threads need it: a reply may answer a comment added just before it
  const items: Record<string, Item> = { ...board.items }
  const out: Op[] = []
  const mark = (root: Item): Resolved => resolvedMark(root) ?? { by: who, at: now }
  const check = (root: Item, id: string) => {
    const why = notResolvable(root)
    if (why) throw new ResolveError(`"${id}" cannot be resolved — ${why}`)
  }
  const put = (id: string, resolved: Resolved | null) => {
    const cur = items[id]
    const { resolved: _was, ...rest }: Data = cur.data ?? {}
    items[id] = { ...cur, data: resolved ? { ...rest, resolved } : rest }
    // written into the op that already touches this comment, if one does: two updates of one comment in a change would
    // each start from the data the board has now
    const at = out.map((o) => (o.kind === 'add' ? o.item.id : o.id)).lastIndexOf(id)
    const o = out[at]
    if (o?.kind === 'add') out[at] = { ...o, item: items[id] }
    else if (o?.kind === 'update') out[at] = { ...o, patch: { ...o.patch, data: { ...((o.patch.data as Data | undefined) ?? {}), resolved } } }
    // only the key: the canvas merges a comment's data
    else out.push({ kind: 'update', id, patch: { data: { resolved } } })
  }

  for (const op of ops) {
    if (op.kind === 'remove') {
      delete items[op.id]
      out.push(op)
      continue
    }
    if (op.kind === 'add') {
      if (op.item.type !== 'comment') {
        items[op.item.id] = op.item
        out.push(op)
        continue
      }
      const { resolved: sent, resolve, ...data }: Data = op.item.data ?? {}
      const was = resolvedMark(items[op.item.id])
      const isNew = !items[op.item.id]
      let item: Item = op.item.data ? { ...op.item, data } : op.item
      const root = threadRoot({ items: { ...items, [item.id]: item } }, item)
      const isRoot = root.id === item.id
      if (isRoot && (sent === true || resolve === true)) {
        check(item, item.id)
        item = { ...item, data: { ...data, resolved: was ?? { by: who, at: now } } }
      } else if (isRoot && was && sent !== null && sent !== false) item = { ...item, data: { ...data, resolved: was } }
      else if (sent === true) throw new ResolveError(`"${item.id}" is a reply — set resolved on the thread's first comment "${root.id}", or send data.resolve: true with the reply`)
      items[item.id] = item
      out.push({ ...op, item })
      if (isRoot) continue
      if (resolve === true) {
        check(root, root.id)
        if (!resolvedMark(root)) put(root.id, mark(root))
      } else if (isNew && author === 'user' && resolvedMark(root)) put(root.id, null)
      continue
    }
    const cur = items[op.id]
    if (cur?.type !== 'comment' || !op.patch.data || typeof op.patch.data !== 'object') {
      if (cur) items[op.id] = { ...cur, ...op.patch, id: cur.id } as Item
      out.push(op)
      continue
    }
    const { resolved: sent, resolve, ...data }: Data = op.patch.data as Data
    const root = threadRoot({ items }, cur)
    let set: Data = {}
    if (root.id === cur.id) {
      if (sent === true || resolve === true) {
        check(cur, cur.id)
        set = { resolved: mark(cur) }
      } else if ((sent === null || sent === false) && cur.data?.resolved !== undefined) set = { resolved: null }
    } else if (sent === true || resolve === true) throw new ResolveError(`"${cur.id}" is a reply — set resolved on the thread's first comment "${root.id}"`)
    const next: Data = { ...(cur.data ?? {}), ...data, ...set }
    if (next.resolved === null) delete next.resolved
    items[op.id] = { ...cur, ...op.patch, id: cur.id, data: next } as Item
    out.push({ ...op, patch: { ...op.patch, data: { ...data, ...set } } })
  }
  return out
}
