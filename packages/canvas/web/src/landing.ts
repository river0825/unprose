// What is selected once the view has gone somewhere by itself: a link, Go to…, "show on the board".
import type { Board } from '../../src/model'

/**
 * The structure a phone's panel was opened on, for its view to go back to. A tap on the empty board leaves the panel about
 * the whole board (`about` empty), and the view is still that structure's; something else selected is not.
 */
export const openedOn = (about: string[], structure: string | undefined, before: string | undefined): string | undefined => structure ?? (about.length ? undefined : before)

/**
 * A phone shows a whole diagram without selecting it: selected, one tap on the bin beside it deletes everything in it
 *. The panel is then about that diagram (`about`) with nothing selected.
 */
export function landing(board: Pick<Board, 'items'>, ids: string[], phone: boolean): { select: string[]; about?: string } {
  const it = phone && ids.length === 1 ? board.items[ids[0]] : undefined
  return it?.type === 'frame' && it.role === 'diagram' ? { select: [], about: it.id } : { select: ids }
}
