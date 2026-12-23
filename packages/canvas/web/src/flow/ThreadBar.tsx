import { Panel } from '@xyflow/react'
import { useEdit } from './EditContext'
import { useUnsentReply } from './ReplyBox'
import { ThreadButton } from './ThreadButton'

/**
 * The open thread's actions on a phone, at a fixed size: the card shrinks with the board, too small to press.
 * Gone while something is typed, and without Resolve while a reply is not sent: it is beside the reply then (ReplyBox).
 */
export function ThreadBar({ rootId, resolved }: { rootId: string; resolved: boolean }) {
  const edit = useEdit()
  const unsent = useUnsentReply(rootId)
  const act = resolved ? edit.reopenThread : edit.resolveThread
  if (!act) return null
  return (
    <Panel position="bottom-left" className="thread-bar">
      <div role="group" aria-label="Thread actions" data-no-board-keys>
        {(resolved || !unsent) && <ThreadButton key={`${rootId}${resolved}`} resolved={resolved} run={(byKey) => act(rootId, byKey)} />}
        <button type="button" onClick={() => edit.setCommentOpen(rootId, false)}>
          {resolved ? 'Hide' : 'Fold'}
        </button>
      </div>
    </Panel>
  )
}
