import { useLayoutEffect, useRef, useState } from 'react'
import type { Item } from '../../../src/model'
import { draftNow, useDraft } from '../drafts'
import { notSent, readyToSave, type Why } from '../saveError'
import { isTouch } from '../usePhone'
import { useEdit } from './EditContext'
import { replyKey } from './replyKeys'

/**
 * A message of a thread, edited in place (Q1093, docs/evidence/Q1093/design.md §1 F). Said to the agent, so only Save
 * (Enter, on touch a new line; ⌘/Ctrl+Enter) saves; leaving keeps the change, as the item's edit draft (drafts.ts), and
 * Cancel drops it. Offline nothing is saved and the change stays in the field, with why under it (Q1113).
 */
export function MessageEdit({ item }: { item: Item }) {
  const edit = useEdit()
  const boardId = edit.boardId ?? ''
  const [draft, setDraft] = useDraft(boardId, 'edit', item.id)
  const field = useRef<HTMLTextAreaElement>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Why | null>(null)
  const original = item.text ?? ''
  const editing = edit.editingId === item.id

  // opened for editing: the message as it is, the caret at its end
  useLayoutEffect(() => {
    if (!editing) return
    if (!draftNow(boardId, 'edit', item.id)) setDraft(original)
    requestAnimationFrame(() => {
      const f = field.current
      if (!f) return
      f.focus()
      f.setSelectionRange(f.value.length, f.value.length)
    })
  }, [editing]) // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    setDraft('')
    setFailed(null)
    if (edit.editingId === item.id) edit.cancelEdit()
  }
  const save = async () => {
    const text = draftNow(boardId, 'edit', item.id)
    if (busy || !text.trim()) return
    if (text === original) return close()
    field.current?.blur() // ends a composition: the whole word goes with it
    setBusy(true)
    try {
      const r = (await edit.saveMessage?.(item.id, text)) ?? { ok: true as const }
      if (r.ok) close()
      else setFailed(r.why)
    } finally {
      setBusy(false)
    }
  }
  const press = (run: () => void) => ({
    // the field keeps the focus until the press is over: a keyboard that went away would move the button from under the finger
    onMouseDown: (e: React.MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
    },
    onDoubleClick: (e: React.MouseEvent) => e.stopPropagation(),
    onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation()
      run()
    },
  })
  const why = failed === 'offline' && edit.online ? readyToSave : failed ? notSent(failed) : ''
  return (
    <div className="message-edit reply-box has-draft nodrag" data-no-board-keys>
      <textarea
        ref={field}
        className="reply edit nodrag nopan nowheel"
        aria-label="Edit message"
        aria-describedby={failed ? `edit-error-${item.id}` : undefined}
        value={draft}
        readOnly={busy}
        onChange={(e) => {
          setDraft(e.target.value)
          setFailed(null)
        }}
        onBlur={() => {
          // left: the change stays as a draft; nothing changed, nothing is kept
          if (draftNow(boardId, 'edit', item.id) === original) setDraft('')
          if (edit.editingId === item.id) edit.cancelEdit()
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          const does = replyKey({ key: e.key, shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, repeat: e.repeat, isComposing: e.nativeEvent.isComposing, keyCode: e.keyCode }, isTouch())
          if (does === 'type') return
          e.preventDefault()
          if (does === 'send') void save()
          else if (does === 'leave') e.currentTarget.blur()
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      />
      <div className="edit-actions nodrag nopan">
        <button type="button" className="ghost edit-cancel nodrag nopan" disabled={busy} {...press(close)}>
          Cancel
        </button>
        <button type="button" className="primary reply-send nodrag nopan" disabled={busy || !draft.trim()} aria-busy={busy || undefined} {...press(() => void save())}>
          Save
        </button>
      </div>
      {failed && (
        <p id={`edit-error-${item.id}`} className={`send-error ${failed === 'offline' && edit.online ? 'ready' : ''}`} role={failed === 'offline' && edit.online ? undefined : 'alert'} aria-live="polite">
          {why}
        </p>
      )}
    </div>
  )
}

/** Is a change to this message typed and not saved? */
export function useUnsavedEdit(boardId: string, item: Item): boolean {
  const [draft] = useDraft(boardId, 'edit', item.id)
  return Boolean(draft) && draft !== (item.text ?? '')
}
