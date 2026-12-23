// A domain story's highlights (docs/diagrams.md §6b "Highlights"): the colours, the letters, and what a drawn item carries.
// Pure and without zod, so the page and the snapshot read an item's marks without the file's schema.

/** A highlight's colour: the group colours that show against the board (grey and white would mark nothing). */
export const DS_HIGHLIGHT_COLORS = ['orange', 'blue', 'yellow', 'pale-yellow', 'lilac', 'green', 'pink', 'red', 'purple'] as const
export type DsHighlightColor = (typeof DS_HIGHLIGHT_COLORS)[number]
/**
 * What a drawn item of a highlighted element carries (`data.highlights`), in the file's order: the category, its colour and
 * its letter — the same letter as in the legend, so a category is told apart without its colour.
 */
export interface DsHighlightMark { id: string; text: string; color: DsHighlightColor; mark: string }
/** A, B … Z, AA, AB …: the letter of the category at `i` (numbers already say the order of the story). */
export function highlightLetter(i: number): string {
  return (i >= 26 ? highlightLetter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
}
/** An item's highlights (`data.highlights`), as stored: only what is well-formed, since a board item can come from anywhere. */
export function highlightsOf(data: Record<string, unknown> | undefined): DsHighlightMark[] {
  const list = data?.highlights
  if (!Array.isArray(list)) return []
  return (list as Array<Partial<DsHighlightMark> | null>).filter((h): h is DsHighlightMark => !!h && typeof h.text === 'string' && typeof h.mark === 'string' && (DS_HIGHLIGHT_COLORS as readonly unknown[]).includes(h.color))
}

/** "Highlights: A Done by hand, C New" — for a tooltip and a screen reader. */
export const sayHighlights = (hs: DsHighlightMark[]): string => `${hs.length > 1 ? 'Highlights' : 'Highlight'}: ${hs.map((h) => `${h.mark} ${h.text}`).join(', ')}`

// ── where the marks are drawn — one geometry for the page and the snapshot ──

/** The plate behind a pictogram: centred on the item, from its top edge. */
export const HL_PLATE = { w: 60, h: 56, r: 8 }
/** A letter tab beside the plate, and the smaller one at an arrow's number circle. */
export const HL_TAB = 16
export const HL_SEQ_TAB = 14
const MAX_TABS = 6
export type HlTab = { mark: string; color?: DsHighlightColor }
/** The letter tabs of an element: all of them up to six, else five and "+k". */
export const highlightTabs = (hs: DsHighlightMark[]): HlTab[] => (hs.length > MAX_TABS ? [...hs.slice(0, MAX_TABS - 1), { mark: `+${hs.length - MAX_TABS + 1}` }] : hs)
/** Tab `i` of `count`: its top-left corner from the plate's. Up to three sit at their own band; more stagger in two columns. */
export function highlightTabAt(i: number, count: number): { x: number; y: number } {
  return count <= 3 ? { x: -HL_TAB, y: Math.round(((i + 0.5) * HL_PLATE.h) / count - HL_TAB / 2) } : { x: i % 2 ? -2 * HL_TAB : -HL_TAB, y: Math.round((i * (HL_PLATE.h - HL_TAB)) / (count - 1)) }
}
/** Tab `i` at a number circle: its top-left corner from the circle's centre. `left`: the arrow leaves to the left, so they grow that way, off its actor. */
export const highlightSeqTabAt = (i: number, count: number, left: boolean): { x: number; y: number } => ({ x: left ? -5 - HL_SEQ_TAB - (HL_SEQ_TAB + 1) * (count - 1 - i) : 5 + (HL_SEQ_TAB + 1) * i, y: 5 })
/** The box all tabs of a number circle take, from its centre; none without highlights. */
export function highlightSeqBox(hs: DsHighlightMark[], left: boolean): { x: number; y: number; w: number; h: number } | undefined {
  const count = highlightTabs(hs).length
  return count ? { x: highlightSeqTabAt(0, count, left).x, y: 5, w: (HL_SEQ_TAB + 1) * count - 1, h: HL_SEQ_TAB } : undefined
}
