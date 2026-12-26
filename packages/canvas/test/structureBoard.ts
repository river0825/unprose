import type { Board, Item } from '../src/model.js'
import { placeInFrame, render } from '../src/templates/index.js'
/** A board with nothing on it, and one with items put on it: no store needed. */
export const emptyBoard = (): Board => ({ id: 'b', title: 'Board', kind: 'freeform', seq: 0, createdAt: '', updatedAt: '', items: {} }) as unknown as Board
export const applyOps = (b: Board, items: Item[]): Board => ({ ...b, items: { ...b.items, ...Object.fromEntries(items.map((i) => [i.id, i])) } })
/** A structure drawn on a board in its own frame, as a draw does. */
export const draw = (board: Board, content: unknown, key: string, now = '2026-05-01T00:00:00.000Z'): Board => applyOps(board, placeInFrame(board.items, { kind: 'structure', key, title: 'A place' }, render('structure', content, { scope: key, now }), now).items)
