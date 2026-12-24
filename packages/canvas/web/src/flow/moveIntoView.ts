interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
const EDGE = 12

/** How far the board moves (screen px) for `card` to be whole inside `area`, clear of what covers its top and bottom:
 * nothing when it is in view already; a card larger than the area shows its top left corner. */
export function moveIntoView(card: Box, area: Box, covers: { head: number; low: number } = { head: 0, low: 0 }): [number, number] {
  const axis = (from: number, to: number, low: number, high: number) => {
    if (from >= low && to <= high) return 0
    return from < low || to - from > high - low - 2 * EDGE ? low + EDGE - from : high - EDGE - to
  }
  return [axis(card.left, card.right, area.left, area.right), axis(card.top, card.bottom, area.top + covers.head, area.bottom - covers.low)]
}
