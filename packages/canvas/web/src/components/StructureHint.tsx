// On a phone a whole structure fits the screen but its words do not read, and nothing on it shows that its file has
// problems. Says both at a fixed size: a tap opens a card, and what the check found (docs/canvas.md "On a phone").
import { useStore } from '@xyflow/react'
import type { Board } from '../../../src/model'
import { diagramOf, type DiagramInfo } from '../diagrams/frame'
import { diagramContent } from '../diagrams/content'
import { useFrameFindings } from '../diagrams/findings'
import { noticeOf, structureOnScreen } from '../diagrams/structureNotice'
import './structure-hint.css'

/** `below`: the zoom from which a card reads. */
export function StructureHint({ board, below, onChecks }: { board: Board; below: number; onChecks: (frame: string) => void }) {
  const small = useStore((s) => s.transform[2] < below)
  const frame = useStore((s) => {
    const [x, y, zoom] = s.transform
    const shown = [...s.nodeLookup.values()]
      .filter((n) => !n.hidden)
      .map((n) => ({ id: n.id, left: x + n.internals.positionAbsolute.x * zoom, top: y + n.internals.positionAbsolute.y * zoom, width: (n.measured.width ?? 0) * zoom, height: (n.measured.height ?? 0) * zoom }))
    return structureOnScreen(board.items, shown, s)
  })
  const diagram = frame ? diagramOf(board, board.items[frame]) : undefined
  if (!diagram?.frame) return null
  return (
    <div className="structure-hint">
      {small ? <span className="structure-hint-tap">Tap a card to read it</span> : null}
      <Notice board={board} diagram={diagram as DiagramInfo & { frame: NonNullable<DiagramInfo['frame']> }} onChecks={onChecks} />
    </div>
  )
}

function Notice({ board, diagram, onChecks }: { board: Board; diagram: DiagramInfo & { frame: NonNullable<DiagramInfo['frame']> }; onChecks: (frame: string) => void }) {
  const findings = useFrameFindings(board, diagram.frame, diagram.key, diagram.level, diagram.source, diagram.kind)
  const text = noticeOf(findings.length, !diagramContent(board, diagram.key, diagram.source))
  return text ? (
    <button type="button" className="structure-hint-checks" onClick={() => onChecks(diagram.frame.id)}>
      {text}
    </button>
  ) : null
}
