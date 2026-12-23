import { useEffect, useRef } from 'react'
import type { Toast } from '../store'

/** `onEscape`: Esc in a toast closed it; the focus has to go somewhere. */
export function Toasts({ toasts, onDrop, onEscape }: { toasts: Toast[]; onDrop: (id: number) => void; onEscape: (t: Toast) => void }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) =>
        t.action ? (
          <ActionToast key={t.id} toast={t} action={t.action} onDrop={onDrop} onEscape={onEscape} />
        ) : (
          <div key={t.id} className={`toast ${t.kind ?? ''}`}>
            {t.text}
          </div>
        ),
      )}
    </div>
  )
}

/** A toast with a button. Its time stops while the pointer or the focus is on it. */
function ActionToast({ toast, action, onDrop, onEscape }: { toast: Toast; action: NonNullable<Toast['action']>; onDrop: (id: number) => void; onEscape: (t: Toast) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const left = useRef(toast.ms)
  const running = useRef<{ timer: ReturnType<typeof setTimeout>; since: number } | null>(null)
  const on = useRef({ pointer: false, focus: false })
  const drop = useRef(() => {})
  drop.current = () => onDrop(toast.id)
  const pause = () => {
    if (!running.current) return
    clearTimeout(running.current.timer)
    left.current -= Date.now() - running.current.since
    running.current = null
  }
  const update = () => {
    if (on.current.pointer || on.current.focus) pause()
    else if (!running.current) running.current = { timer: setTimeout(() => drop.current(), Math.max(left.current, 0)), since: Date.now() }
  }
  useEffect(() => {
    update()
    if (toast.focus) button.current?.focus()
    return pause
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: 'pointer' | 'focus', v: boolean) => {
    on.current[k] = v
    update()
  }
  return (
    <div
      className={`toast ${toast.kind ?? ''} has-action`}
      data-no-board-keys
      // a finger that left says nothing: only a mouse holds it
      onPointerEnter={(e) => e.pointerType === 'mouse' && set('pointer', true)}
      onPointerLeave={() => set('pointer', false)}
      onFocus={() => set('focus', true)}
      onBlur={() => set('focus', false)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onDrop(toast.id)
        onEscape(toast)
      }}
    >
      <div className="toast-text">
        <div className="toast-title">{toast.text}</div>
        {toast.hint && <div className="toast-hint">{toast.hint}</div>}
      </div>
      <button
        ref={button}
        type="button"
        aria-label={action.name}
        onClick={() => {
          onDrop(toast.id)
          action.run()
        }}
      >
        {action.label}
      </button>
    </div>
  )
}
