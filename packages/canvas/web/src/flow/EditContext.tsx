import { createContext, useContext } from 'react'
import type { Op } from '../../../src/model'
import type { Sent } from '../saveError'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface EditApi {
  /** the board shown: what is typed and not sent is kept per board (drafts.ts) */
  boardId?: string
  /** id of the item (or arrow) whose text / label is being edited */
  editingId: string | null
  startEdit: (id: string) => void
  /** `andContinue` = ⌘Enter: save, then open a sibling sticky below in edit mode. */
  commitText: (id: string, text: string, andContinue?: boolean) => void
  commitLabel: (id: string, label: string) => void
  cancelEdit: () => void
  /** comment-attach mode: clicking an item attaches a new comment to it */
  attachTarget: ((id: string) => void) | null
  /** open the item context menu at a screen position */
  openMenu: (id: string, x: number, y: number) => void
  /** end of a resize gesture; `rect` is relative to the node's parent, as React Flow reports it */
  resize: (id: string, rect: Rect) => void
  /** set the points a wire is folded at, source end to target end (flow coordinates; empty: straightened — flow/folds.ts) */
  bend: (id: string, points: Array<{ x: number; y: number }>) => void
  /** expand or fold a comment (a per-viewer preference); expanding marks it read */
  setCommentOpen: (id: string, open: boolean) => void
  /** add a reply to a comment thread; empty text is ignored. Not ok: it did not go through, and why (saveError.ts) */
  reply: (rootId: string, text: string) => Promise<Sent> | void
  /** a new comment's Comment button: send its card's text (Q1093) */
  sendComment?: (draftId: string, text: string) => Promise<Sent>
  /** a new comment's Discard: drop its card and text, with Undo */
  discardComment?: (draftId: string) => void
  /** a new comment's card was left: it goes if it is empty */
  leaveComment?: () => void
  /** save a message of a thread edited in place (Save) */
  saveMessage?: (id: string, text: string) => Promise<Sent>
  /** new comments not sent yet: their cards are on this page only */
  newComments?: ReadonlySet<string>
  /** the page is connected to the canvas */
  online?: boolean
  /** a click on a folded comment: open it; on a phone also select it, which brings up its actions (flow/ThreadBar.tsx) */
  openThread?: (rootId: string) => void
  /**
   * resolve a thread, with the reply typed in its box if there is one, or reopen it (docs/canvas.md "Resolved threads");
   * `byKey`: pressed from the keyboard. False: it did not go through, and the person was told
   */
  resolveThread?: (rootId: string, byKey: boolean) => Promise<boolean>
  reopenThread?: (rootId: string, byKey: boolean) => Promise<boolean>
  /** is this item gone from the board? */
  isGone?: (id: string) => boolean
  /** the first line of an item's text: how a label names it */
  nameOf?: (id: string) => string | undefined
  /** a workflow script block: open its source in the large view (`edit`: straight in Edit mode) */
  openSource: (id: string, mode: 'view' | 'edit') => void
  /** apply ops made on a node itself, e.g. a UI mock table cell edited in place (a proposal, docs/diagrams.md §6c) */
  commitOps?: (ops: Op[], label: string) => void
  /** UI mock items proposed for removal, and what they hold: drawn struck until the file changes */
  uiRemoved?: ReadonlySet<string>
  /**
   * the pointer is on (or off) callout `n` of a UI element (docs/diagrams.md §6c): on its pin — light up its card —
   * or on its card — outline its pin
   */
  hoverCallout?: (elementId: string, n: number, on: boolean, from: 'pin' | 'card') => void
  /** a click on callout `n`'s pin: select its card and bring it into view (in Annotations: pins, show or hide the card) */
  showCallout?: (elementId: string, n: number) => void
  /**
   * the pointer is on (or off) a marker on an item — an annotation's pin, a draft's ✎, a TODO's square — or on the card
   * it stands for (flow/annotationsView.ts): light the other one
   */
  hoverMark?: (cardId: string, on: boolean, from: 'pin' | 'card') => void
  /** a click on a marker: select its card and bring it into view (a card not drawn — Annotations: pins — is shown, or put away again) */
  showMark?: (cardId: string) => void
  /** check a TODO off, with what was found out (posted in its thread for the Answered by agent), or reopen a done one */
  checkTodo?: (id: string, answer?: string) => void
  reopenTodo?: (id: string) => void
  /** who a draft annotation is for (the holder of its file), and who answers the board (Answered by), as people read them */
  holderOf?: (draftId: string) => string | undefined
  answeredBy?: () => string | undefined
  /** hide a frame's contents or show them again (docs/canvas.md "Hiding a frame"): a change on the board, for everyone */
  setHidden?: (id: string, hide: boolean) => void
}

export const EditContext = createContext<EditApi>({
  editingId: null,
  startEdit: () => undefined,
  commitText: () => undefined,
  commitLabel: () => undefined,
  cancelEdit: () => undefined,
  attachTarget: null,
  openMenu: () => undefined,
  resize: () => undefined,
  bend: () => undefined,
  setCommentOpen: () => undefined,
  reply: () => undefined,
  openSource: () => undefined,
})

export const useEdit = () => useContext(EditContext)
