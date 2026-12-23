import { useEffect, useRef, useState } from 'react'
import { Panel } from '@xyflow/react'
import { useEdit } from './EditContext'
import { ThreadButton } from './ThreadButton'
import { useKeyboardLift } from './keyboardLift'

/** Whether the focus is in the side panel: typing there is about the panel's chat, not the thread open on the board. */
function usePanelFocused(): boolean {
  const [inPanel, setInPanel] = useState(false)
  useEffect(() => {
    const check = () => setInPanel(Boolean(document.activeElement?.closest('.panel')))
    // a focused field that goes away (its thread resolved from the panel) sends no focusout: look again on the next
    // frame, and on every press
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(check)
    }
    document.addEventListener('focusin', check)
    document.addEventListener('focusout', later)
    document.addEventListener('pointerdown', later, true)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('focusin', check)
      document.removeEventListener('focusout', later)
      document.removeEventListener('pointerdown', later, true)
    }
  }, [])
  return inPanel
}

/** The open thread's actions on a phone, at a fixed size: the card shrinks with the board, too small to press. */
export function ThreadBar({ rootId, resolved }: { rootId: string; resolved: boolean }) {
  const edit = useEdit()
  const ref = useRef<HTMLDivElement>(null)
  useKeyboardLift(ref) // Resolve stays in reach while a reply is typed
  // a Resolve above the keyboard while replying in the panel would resolve another thread than the one replied to
  const hidden = usePanelFocused()
  const act = resolved ? edit.reopenThread : edit.resolveThread
  if (!act) return null
  return (
    <Panel ref={ref} position="bottom-left" className="thread-bar" hidden={hidden}>
      <div role="group" aria-label="Thread actions" data-no-board-keys>
        <ThreadButton key={`${rootId}${resolved}`} rootId={rootId} resolved={resolved} run={(byKey) => act(rootId, byKey)} />
        <button type="button" onClick={() => edit.setCommentOpen(rootId, false)}>
          {resolved ? 'Hide' : 'Fold'}
        </button>
      </div>
    </Panel>
  )
}
