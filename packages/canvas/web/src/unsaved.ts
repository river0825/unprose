// The page shows the person's own edit before the canvas has it (Q1113, docs/evidence/Q1093/design.md §2).
// - The canvas could not be reached: the edit stays on the page, marked, in an outbox that is sent in order once the page
//   is back online (kept for this browser tab, like drafts.ts).
// - The canvas refused it: the edit is taken off the page again, so nobody thinks it is saved.
import { applyOps, type Board, type Item, type Op } from '../../src/model'

/** Each item the edit touched: as it was before, and as the page drew it after (null: not there). */
export type Applied = Record<string, { was: Item | null; drawn: Item | null }>

export function applyOptimistic(board: Board, ops: Op[]): { board: Board; applied: Applied } {
  if (!ops.length) return { board, applied: {} }
  const { board: next, before } = applyOps(board, ops, 'user')
  const applied: Applied = {}
  for (const [id, was] of Object.entries(before)) applied[id] = { was, drawn: next.items[id] ?? null }
  return { board: next, applied }
}

/** The board without that edit; an item something else changed since is left as it is now. */
export function takeBack(board: Board, applied: Applied): Board {
  let items: Record<string, Item> | undefined
  for (const [id, { was, drawn }] of Object.entries(applied)) {
    if ((board.items[id] ?? null) !== drawn) continue
    items ??= { ...board.items }
    if (was) items[id] = was
    else delete items[id]
  }
  return items ? { ...board, items } : board
}

/** An edit the canvas has not got yet, as it was committed. */
export interface Pending {
  ops: Op[]
  note: string
  undoable: boolean
}

/** The items an outbox touches: they are drawn marked "Not saved". */
export function unsavedIds(outbox: readonly Pending[]): Set<string> {
  const ids = new Set<string>()
  for (const p of outbox) for (const op of p.ops) ids.add(op.kind === 'add' ? op.item.id : op.id)
  return ids
}

/** The canvas's board with the outbox on top: a snapshot from the canvas must not undo what is still to be sent. */
export function overlay(board: Board, outbox: readonly Pending[]): Board {
  let b = board
  for (const p of outbox) b = applyOps(b, p.ops, 'user').board
  return b
}

const key = (boardId: string) => `unprose.outbox.${boardId}`
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const session = (): Store | undefined => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage)

export function readOutbox(boardId: string, storage: Store | undefined = session()): Pending[] {
  try {
    const v = JSON.parse(storage?.getItem(key(boardId)) ?? '[]')
    return Array.isArray(v) ? v.filter((p) => p && Array.isArray(p.ops) && typeof p.note === 'string') : []
  } catch {
    return []
  }
}

export function writeOutbox(boardId: string, outbox: readonly Pending[], storage: Store | undefined = session()): void {
  try {
    if (outbox.length) storage?.setItem(key(boardId), JSON.stringify(outbox))
    else storage?.removeItem(key(boardId))
  } catch {
    /* full or blocked: kept for this page only */
  }
}
