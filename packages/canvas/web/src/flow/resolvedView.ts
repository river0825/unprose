// How a resolved thread (src/resolved.ts) is worded on the page: its title, who resolved it, what it is about.
// docs/canvas.md "Resolved threads". Pure.
import { shownText } from '../../../src/boardLink'
import type { Board, Item } from '../../../src/model'
import { displayName } from '../../../src/routing'
import type { Resolved } from '../../../src/resolved'
import { itemName, type Chat } from '../inspector/chat'

/** A thread by its first line of text. */
export const threadTitle = (root: Item): string =>
  shownText(root.text ?? '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .find(Boolean) ?? 'Untitled comment'

export const resolverName = (r: Resolved): string => (r.by === 'person' ? 'you' : displayName(r.by))

/** "About Charge card, 2 replies" */
export function aboutLine(board: Board, chat: Chat): string {
  const there = chat.about.filter((a) => board.items[a])
  const about = !chat.about.length
    ? 'About the whole board'
    : there.length
      ? `About ${itemName(board, board.items[there[0]], 40)}${there.length > 1 ? ` and ${there.length - 1} more` : ''}`
      : 'About an item no longer on the board'
  const n = chat.messages.length - 1
  return n ? `${about}, ${n} ${n === 1 ? 'reply' : 'replies'}` : about
}

export const couldNot = (what: 'resolve' | 'reopen', readOnly: boolean): string =>
  `Could not ${what} the thread. ${readOnly ? 'You have read-only access to this board.' : 'Check your connection and try again.'}`
