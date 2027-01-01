// Undo and redo after a reload: this browser tab keeps which changes they are about, per board, like unsaved.ts
// keeps what is still to be sent. Only the seq and the words: the change itself may be a whole diagram, and the canvas has
// it in its log.
import type { Change } from '../../src/model'

/** One entry on the undo/redo stack: a change the canvas took, and the note it was made with. */
export interface StackEntry {
  seq: number
  label: string
  /** missing after a reload, until it is asked for */
  change?: Change
}
export interface Stacks {
  undo: StackEntry[]
  redo: StackEntry[]
}

const KEPT = 100
const key = (boardId: string) => `unprose.undo.${boardId}`
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const session = (): Store | undefined => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage)

export const entryOf = (change: Change, label: string): StackEntry => ({ seq: change.seq, label, change })
/** Both stacks are in the order the canvas took the changes; one that could not be undone goes back to its place. */
export const putBack = (stack: readonly StackEntry[], entry: StackEntry): StackEntry[] => [...stack, entry].sort((a, b) => a.seq - b.seq).slice(-KEPT)

/** how far back the deletion of an item that a link asks for is looked for: each one may be a whole diagram to fetch */
const LOOKED_AT = 5
/** The latest of this tab's changes, if it deleted `itemId`, with the name the item had. */
export async function deletionOf(undo: readonly StackEntry[], itemId: string, ask: (seq: number) => Promise<Change | undefined>): Promise<{ seq: number; name?: string } | undefined> {
  for (const e of undo.slice(-LOOKED_AT).reverse()) {
    const change = e.change ?? (await ask(e.seq))
    if (change?.ops.some((o) => o.kind === 'remove' && o.id === itemId)) return { seq: e.seq, name: change.before[itemId]?.text }
  }
}

/** `boardSeq`: the board's latest change; an entry after it is from another life of the board. */
export function readUndo(boardId: string, boardSeq: number, storage: Store | undefined = session()): Stacks {
  const entries = (v: unknown): StackEntry[] =>
    Array.isArray(v) ? v.filter((e) => e && Number.isInteger(e.seq) && e.seq > 0 && e.seq <= boardSeq && typeof e.label === 'string').map(({ seq, label }) => ({ seq, label })) : []
  try {
    const v = JSON.parse(storage?.getItem(key(boardId)) ?? '{}')
    return { undo: entries(v?.undo), redo: entries(v?.redo) }
  } catch {
    return { undo: [], redo: [] }
  }
}

export function writeUndo(boardId: string, { undo, redo }: Stacks, storage: Store | undefined = session()): void {
  const slim = (s: StackEntry[]) => s.slice(-KEPT).map(({ seq, label }) => ({ seq, label }))
  try {
    if (undo.length || redo.length) storage?.setItem(key(boardId), JSON.stringify({ undo: slim(undo), redo: slim(redo) }))
    else storage?.removeItem(key(boardId))
  } catch {
    /* full or blocked: kept for this page only */
  }
}
