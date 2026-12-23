import { useEffect, useRef, useState } from 'react'
import { Linkified } from './Linkified'
import type { TextLink } from '../../../src/boardLink'

interface Props {
  text: string
  editing: boolean
  onCommit: (text: string, andContinue?: boolean) => void
  onCancel: () => void
  className?: string
  placeholder?: string
  /** the text split at its links, when it is already laid out in lines */
  parts?: Array<string | TextLink>
}

/**
 * Inline text that turns into a textarea while editing.
 * Enter saves, Shift+Enter newline, ⌘/Ctrl+Enter saves and continues below, Escape cancels.
 */
export function EditableText({ text, editing, onCommit, onCancel, className, placeholder, parts }: Props) {
  const [draft, setDraft] = useState(text)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (editing) {
      setDraft(text)
      requestAnimationFrame(() => {
        ref.current?.focus()
        ref.current?.select()
      })
    }
  }, [editing, text])

  if (!editing) {
    return (
      <div className={`text ${className ?? ''}`}>
        {text ? <Linkified text={text} parts={parts} /> : <span className="placeholder">{placeholder ?? ''}</span>}
      </div>
    )
  }
  return (
    <textarea
      ref={ref}
      className="edit nodrag nowheel"
      aria-label="Edit text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onCommit(draft)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          onCommit(draft, true)
        } else if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          onCommit(draft)
        }
      }}
      onMouseDown={(e) => e.stopPropagation()}
    />
  )
}
