import { useEffect, useRef, useState } from 'react'
import { sendDraft, useAnyDraft, useDraft, type DraftKind } from '../drafts'
import type { Item } from '../../../src/model'
import { notSent, readyToSend, type Sent, type Why } from '../saveError'
import { ignoreSecondTap } from '../secondTap'
import { isTouch } from '../usePhone'
import { useEdit } from './EditContext'
import { replyKey } from './replyKeys'
import { ThreadButton } from './ThreadButton'

/** Is a reply to this thread typed and not sent? A folded card says so. */
export function useUnsentReply(rootId: string, messages?: readonly Item[]): boolean {
  const boardId = useEdit().boardId ?? ''
  const reply = Boolean(useDraft(boardId, 'reply', rootId)[0].trim())
  // a change to one of its messages not saved yet (Q1093) folds under the same pencil
  const ids = messages?.map((m) => m.id) ?? []
  const editing = useAnyDraft(boardId, 'edit', ids, (id) => messages?.find((m) => m.id === id)?.text ?? '')
  return reply || editing
}

/**
 * The reply box of a card. Only Reply, Enter (not on touch) and ⌘/Ctrl+Enter send; leaving the box keeps the text, which
 * is the same draft as in the panel's Chat about this thread. `thread`: the thread can be resolved or reopened. That button
 * is part of the box, so it is in sight wherever the box is, also above a phone's keyboard.
 */
export function ReplyBox({
  rootId,
  onFocus,
  placeholder = 'Reply',
  thread,
  kind = 'reply',
  about = rootId,
  label = 'Reply',
  ariaLabel = 'Reply to this thread',
  onSend,
  autoFocus = false,
}: {
  rootId: string
  onFocus: () => void
  placeholder?: string
  thread?: { resolved: boolean; act: (rootId: string, byKey: boolean) => Promise<boolean> }
  /** the draft it types into (drafts.ts): a reply to this thread, or a new comment on an item (Q1093) */
  kind?: Extract<DraftKind, 'reply' | 'comment'>
  about?: string
  /** the send button's word */
  label?: string
  ariaLabel?: string
  /** sends the text; by default a reply to the thread */
  onSend?: (text: string) => Promise<Sent> | void
  autoFocus?: boolean
}) {
  const edit = useEdit()
  const boardId = edit.boardId ?? ''
  const [draft, setDraft] = useDraft(boardId, kind, about)
  // why the last press did not send: said under the field until more is typed or a send goes through (Q1113)
  const [failed, setFailed] = useState<Why | null>(null)
  useEffect(() => {
    if (autoFocus) requestAnimationFrame(() => {
      const f = field.current
      f?.focus()
      f?.setSelectionRange(f.value.length, f.value.length) // opened again with its text: type on at the end
    })
  }, [autoFocus])
  const field = useRef<HTMLTextAreaElement>(null)
  // sent and left: the end of a word an input method was composing must not write the old text back
  const over = useRef(false)
  const [acting, setActing] = useState(false)
  const typed = Boolean(draft.trim())
  const act = async (byKey: boolean) => {
    if (!thread) return false
    if (typed && !thread.resolved) {
      field.current?.blur() // ends a composition: the whole word goes with it
      over.current = true
    }
    setActing(true)
    try {
      return await thread.act(rootId, byKey)
    } finally {
      setActing(false)
    }
  }
  const send = () => {
    const touch = isTouch()
    field.current?.blur() // ends a composition; on touch it also puts the keyboard away, so the sent reply is seen
    over.current = true
    // nothing on the second press of a double click
    sendDraft(boardId, kind, about, async (text) => {
      const r = await (onSend ? onSend(text) : edit.reply(rootId, text))
      if (!r || r.ok) {
        setFailed(null)
        return true
      }
      setFailed(r.why)
      return false
    })
    if (!touch) field.current?.focus()
  }
  return (
    <div className={`reply-box nodrag ${typed ? 'has-draft' : ''}`}>
      <textarea
        ref={field}
        // nopan: a finger scrolls a long reply, not the board
        className="reply nodrag nopan nowheel"
        rows={1}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-describedby={failed ? `send-error-${rootId}` : undefined}
        value={draft}
        readOnly={acting}
        onChange={(e) => {
          if (over.current) return
          setDraft(e.target.value)
          setFailed(null)
        }}
        onFocus={() => {
          over.current = false
          // on touch the buttons come into view above the field: a late second tap would press one
          if (isTouch() && !typed) setTimeout(ignoreSecondTap)
          onFocus()
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          const does = replyKey({ key: e.key, shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, repeat: e.repeat, isComposing: e.nativeEvent.isComposing, keyCode: e.keyCode }, isTouch())
          if (does === 'type') return
          e.preventDefault()
          if (does === 'send') send()
          else if (does === 'leave') e.currentTarget.blur()
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        className="primary reply-send nodrag nopan"
        data-no-board-keys
        // not `disabled` while empty: a press on a disabled button takes the focus from the box (the second press of a
        // double click, the reply on its way: Q1113), so it says so and does nothing
        aria-disabled={!typed || acting}
        // the box keeps the focus until the press is over: a keyboard that went away would move the button from under the finger
        onMouseDown={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          // the card grows by the reply: a second tap would land on it
          if (e.detail) ignoreSecondTap()
          if (typed && !acting) send()
        }}
      >
        {label}
      </button>
      {thread && (
        // its keys and clicks are its own: Enter on the card edits it, a double click too
        <div className={`thread-actions nodrag nopan ${thread.resolved ? 'reopen' : ''}`} data-no-board-keys onKeyDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <ThreadButton key={String(thread.resolved)} resolved={thread.resolved} withReply={typed} run={act} />
        </div>
      )}
      {failed && (
        // under the field, the whole width: the text is still in it
        <p id={`send-error-${rootId}`} className={`send-error ${failed === 'offline' && edit.online ? 'ready' : ''}`} role={failed === 'offline' && edit.online ? undefined : 'alert'} aria-live="polite">
          {failed === 'offline' && edit.online ? readyToSend(label) : notSent(failed)}
        </p>
      )}
    </div>
  )
}
