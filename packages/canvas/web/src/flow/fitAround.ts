// "Fit view" that leaves nothing under the minimap or a phone's panel: pure, so it is tested without a browser.
import { getViewportForBounds } from '@xyflow/react'

export interface Box { x: number; y: number; w: number; h: number }
export type Padding = { top: `${number}px`; right: `${number}px`; bottom: `${number}px`; left: `${number}px` }

/** The margin around a fitted board, as React Flow reads a number: this share of the pane, half on each side. */
export const FIT_PADDING = 0.15
/** a phone's screen with a structure on it: the hint and the button over the top (components/structure-hint.css) take 99 px */
export const HINT_PADDING: Padding = { top: '110px', right: '16px', bottom: '16px', left: '16px' }
/** How near the minimap an item may come before room is made for it, and the clear space it then gets. */
const NEAR = 8
const GAP = 12
/** Never fit smaller than this share of the usual zoom to make room: unreadable text is worse than a covered corner. */
const LEAST = 0.75

const isUnder = (i: Box, v: { x: number; y: number; zoom: number }, cover: Box) => {
  const x = i.x * v.zoom + v.x
  const y = i.y * v.zoom + v.y
  return x < cover.x + cover.w + NEAR && x + i.w * v.zoom > cover.x - NEAR && y < cover.y + cover.h + NEAR && y + i.h * v.zoom > cover.y - NEAR
}

/**
 * The padding for fitting `content` into a pane. The usual margin, unless one of `items` would then lie under `cover` (the
 * minimap, bottom left; in the pane's own pixels): room is made beside it or above it, whichever shows the board larger.
 */
export function fitPadding(content: Box, items: Box[], pane: { w: number; h: number }, cover: Box | undefined, zoom: { min: number; max: number }): number | Padding {
  if (!cover || !(content.w > 0 && content.h > 0)) return FIT_PADDING
  const bounds = { x: content.x, y: content.y, width: content.w, height: content.h }
  const view = (p: number | Padding) => getViewportForBounds(bounds, pane.w, pane.h, zoom.min, zoom.max, p)
  const usual = view(FIT_PADDING)
  if (!items.some((i) => isUnder(i, usual, cover))) return FIT_PADDING
  const side = (size: number) => Math.floor((size - size / (1 + FIT_PADDING)) / 2)
  const px = (left: number, bottom: number): Padding => ({ top: `${side(pane.h)}px`, right: `${side(pane.w)}px`, bottom: `${bottom}px`, left: `${left}px` })
  const beside = px(Math.max(side(pane.w), Math.ceil(cover.x + cover.w + GAP)), side(pane.h))
  const above = px(side(pane.w), Math.max(side(pane.h), Math.ceil(pane.h - cover.y + GAP)))
  const best = view(beside).zoom > view(above).zoom ? beside : above
  return view(best).zoom < usual.zoom * LEAST ? FIT_PADDING : best
}

/** The same, with nothing of `items` under the corner buttons beside the panel (`cover`): room is made beside or above
 *  them, whichever shows it larger. */
export function aboveClear(content: Box, items: Box[], pane: { w: number; h: number }, usual: Padding, cover: Box | undefined, zoom: { min: number; max: number }): Padding {
  if (!cover || !(content.w > 0 && content.h > 0)) return usual
  const view = (p: Padding) => getViewportForBounds({ x: content.x, y: content.y, width: content.w, height: content.h }, pane.w, pane.h, zoom.min, zoom.max, p)
  if (!items.some((i) => isUnder(i, view(usual), cover))) return usual
  const beside = { ...usual, right: `${Math.ceil(pane.w - cover.x + GAP)}px` } as Padding
  const above = { ...usual, bottom: `${Math.ceil(pane.h - cover.y + GAP)}px` } as Padding
  return view(beside).zoom > view(above).zoom ? beside : above
}

/** Every one of `items` is whole in the pane, 4 px clear of what `room` leaves out (the 16 px of a fit are more than is needed). */
export function allShown(items: Box[], v: { x: number; y: number; zoom: number }, pane: { w: number; h: number }, room: Padding): boolean {
  const px = (s: string) => parseFloat(s) - 12 // of the 16 px beside what lies over the board
  return (
    items.length > 0 &&
    items.every((i) => {
      const [left, top] = [i.x * v.zoom + v.x, i.y * v.zoom + v.y]
      return left >= px(room.left) && top >= px(room.top) && left + i.w * v.zoom <= pane.w - px(room.right) && top + i.h * v.zoom <= pane.h - px(room.bottom)
    })
  )
}

/** With a phone's panel over the lower part of the board (`sheet` px high), what is shown goes above it, and below what
 *  lies over the top (`head` px). */
export const abovePanel = (sheet: number, head = 0): Padding => ({ top: `${Math.round(head) + 16}px`, right: '16px', bottom: `${Math.round(sheet) + 16}px`, left: '16px' })
