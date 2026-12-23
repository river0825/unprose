import { useRef, useState } from 'react'
import { sendDraft, useDraft } from '../drafts'
import { ignoreSecondTap } from '../secondTap'
import { isTouch } from '../usePhone'
import { useEdit } from './EditContext'
import { replyKey } from './replyKeys'
import { ThreadButton } from './ThreadButton'

/** Is a reply to this thread typed and not sent? A folded card says so. */
export function useUnsentReply(rootId: string): boolean {
  return Boolean(useDraft(useEdit().boardId ?? '', 'reply', rootId)[0].trim())
}

/**
 * The reply box of a card. Only Reply, Enter (not on touch) and ⌘/Ctrl+Enter send; leaving the box keeps the text, which
 * is the same draft as in the panel's Chat about this thread. `thread`: the thread can be resolved or reopened. That button
 * is part of the box, so it is in sight wherever the box is, also above a phone's keyboard.
 */
export function ReplyBox({ rootId, onFocus, placeholder = 'Reply', thread }: { rootId: string; onFocus: () => void; placeholder?: string; thread?: { resolved: boolean; act: (rootId: string, byKey: boolean) => Promise<boolean> } }) {
  const edit = useEdit()
  const boardId = edit.boardId ?? ''
  const [draft, setDraft] = useDraft(boardId, 'reply', rootId)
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
    sendDraft(boardId, 'reply', rootId, (text) => edit.reply(rootId, text)) // nothing on the second press of a double click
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
        aria-label="Reply to this thread"
        value={draft}
        readOnly={acting}
        onChange={(e) => {
          if (!over.current) setDraft(e.target.value)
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
        disabled={!typed || acting}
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
          send()
        }}
      >
        Reply
      </button>
      {thread && (
        // its keys and clicks are its own: Enter on the card edits it, a double click too
        <div className={`thread-actions nodrag nopan ${thread.resolved ? 'reopen' : ''}`} data-no-board-keys onKeyDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <ThreadButton key={String(thread.resolved)} resolved={thread.resolved} withReply={typed} run={act} />
        </div>
      )}
    </div>
  )
}
