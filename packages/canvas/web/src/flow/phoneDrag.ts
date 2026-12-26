// A structure is wider than a phone or a tablet, so a finger lands on a card when it means to move the view. There a card stays put
// until it is selected: the swipe pans, and a card that was tapped first is dragged as anywhere else. On a phone the panel shows
// which card that is; with it closed (`panelClosed`) none is dragged, however it came to be selected.
import type { ItemNode } from './boardToFlow'
import { structureOf } from '../../../src/structureWires'

/** `nodes` with a structure's unselected ones held still; `cache` keeps each changed node the same object between draws. */
export function holdUnselected(nodes: ItemNode[], fingers: boolean, cache: WeakMap<ItemNode, ItemNode>, panelClosed = false): ItemNode[] {
  if (!fingers) return nodes
  return nodes.map((n) => {
    if ((n.selected && !panelClosed) || n.draggable === false || !structureOf(n.data.item)) return n
    let held = cache.get(n)
    if (!held) cache.set(n, (held = { ...n, draggable: false }))
    return held
  })
}
