// What "Copy as image" (flow/copyImage.ts) takes in. Pure.
import type { Board } from '../../../src/model'
import { withoutResolved } from '../../../src/resolved'

/** The ids to draw: the selection, every item inside a selected frame (at any depth), and the wires between them; never a resolved thread, even one opened for now. */
export function captureIds(all: Board, selected: string[]): { nodes: Set<string>; edges: Set<string> } {
  const board = withoutResolved(all)
  const items = Object.values(board.items)
  const nodes = new Set(selected.filter((id) => board.items[id] && board.items[id].type !== 'arrow'))
  // children of captured containers, until nothing new is added
  for (let grew = true; grew; ) {
    grew = false
    for (const it of items) if (it.parent && nodes.has(it.parent) && !nodes.has(it.id) && it.type !== 'arrow') (nodes.add(it.id), (grew = true))
  }
  const edges = new Set<string>()
  for (const it of items) {
    if (it.type === 'arrow' && it.from && it.to && nodes.has(it.from) && nodes.has(it.to)) edges.add(it.id)
    // a comment's tether to the item it is about
    if (it.type === 'comment' && it.target && nodes.has(it.id) && nodes.has(it.target)) edges.add(`tether:${it.id}`)
  }
  return { nodes, edges }
}
