import { useEffect, useRef, useState } from 'react'
import { ignoreSecondTap } from '../secondTap'
import { holdDraft } from './replyDrafts'

export const Check = () => (
  <svg className="check" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

/**
 * Resolve, or Reopen on a resolved thread. The thread stays as it is until the canvas has the change; `run` says whether
 * it went through. `label` names the thread where the button is one of many.
 */
export function ThreadButton({ rootId, resolved, run, className, label }: { rootId: string; resolved: boolean; run: (byKey: boolean) => Promise<boolean>; className?: string; label?: string }) {
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    // a disabled button drops the focus: back to it when it can be pressed again
    if (!busy && refocus.current) ref.current?.focus()
    if (!busy) return
    const t = setTimeout(() => setSlow(true), 300)
    return () => {
      clearTimeout(t)
      setSlow(false)
    }
  }, [busy])
  return (
    <button
      ref={ref}
      type="button"
      className={className}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={busy}
      onPointerDown={() => holdDraft(rootId)}
      // the reply box keeps the focus: on a phone the keyboard stays up, so the page does not move under the finger and
      // the first tap resolves instead of only closing the keyboard
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation()
        const byKey = e.detail === 0
        setBusy(true)
        void run(byKey).then((done) => {
          // what was pressed moves or goes: a second tap would land on what is under the finger by then
          if (done && !byKey) ignoreSecondTap()
          refocus.current = !done && byKey
          setBusy(false)
        })
      }}
    >
      {slow ? (
        resolved ? 'Reopening…' : 'Resolving…'
      ) : resolved ? (
        'Reopen'
      ) : (
        <>
          <Check />
          Resolve
        </>
      )}
    </button>
  )
}
