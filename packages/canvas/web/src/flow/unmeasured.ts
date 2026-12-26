// React Flow draws a wire from where the handles of its two nodes were measured. When it measures a node while the page is
// still handing it that node from before (a board loading), it forgets the handles and, as the size did not change, never
// measures them again: every wire of the board was missing until the next reload, on a phone now and then.
import { useEffect } from 'react'
import { useStore, useUpdateNodeInternals, type InternalNode } from '@xyflow/react'

/** The ids of the nodes that have a size but no handles: those whose wires are not drawn. */
export const unmeasured = (nodes: Iterable<Pick<InternalNode, 'id' | 'hidden' | 'measured' | 'internals'>>): string[] =>
  [...nodes].filter((n) => !n.hidden && n.measured.width && n.measured.height && !n.internals.handleBounds).map((n) => n.id)

/** Has them measured again, whenever there are any. */
export function MeasureAgain(): null {
  const ids = useStore((s) => unmeasured(s.nodeLookup.values()).join('\n'))
  const measure = useUpdateNodeInternals()
  useEffect(() => {
    if (ids) measure(ids.split('\n'))
  }, [ids, measure])
  return null
}
