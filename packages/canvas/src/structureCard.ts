// What a structure diagram's parts look like (docs/diagrams.md "structure"): sizes, colours, icons and where each line of
// a card's text sits. The template sizes cards with it, the snapshot and the page draw them with it. Pure.
import { STRUCTURE_LABELS, type StructureKind, type StructureLinkKind, type StructureNode } from './diagrams/structure.js'
import { measure, wrapCjk as wrap } from './textMetrics.js'
import { shownText } from './boardLink.js'
import { diagramFrameId, type Board, type Item } from './model.js'
import type { Pt } from './edgeLabel.js'

type Words = Partial<Record<keyof typeof STRUCTURE_LABELS, string>>
/** `data.structure` on the items of a structure diagram; `of` is the diagram's key. */
export type StructureData =
  | { part: 'node'; of: string; node: StructureNode; words?: Words }
  | { part: 'group'; of: string; members: string[]; depth: number }
  | { part: 'link'; of: string; kind: StructureLinkKind; pair?: 'out' | 'back'; other?: string }
  | { part: 'legend'; of: string; entries: LegendEntry[] }

/** Icon tile, card, outline: [light, dark]. */
export const STRUCTURE_COLORS: Record<StructureKind, { light: [string, string, string]; dark: [string, string, string] }> = {
  person: { light: ['#9fe39a', '#e7f6e4', '#6b976b'], dark: ['#66b664', '#293b32', '#508952'] },
  agent: { light: ['#d4b4ff', '#f2ebfa', '#8c79aa'], dark: ['#a07bd9', '#333047', '#7860a4'] },
  program: { light: ['#ffe14a', '#fcf5d3', '#9d8d38'], dark: ['#d6ba22', '#3d3c26', '#9e8c24'] },
  store: { light: ['#7dbdff', '#dfedfa', '#567faa'], dark: ['#4f8fd8', '#243447', '#3f6ea3'] },
  resource: { light: ['#ffb648', '#fcecd2', '#a67b38'], dark: ['#d9922e', '#3d3528', '#a0702c'] },
  outside: { light: ['#ffb0cf', '#fcebf0', '#a6778c'], dark: ['#d67aa2', '#3d303d', '#9e5f7d'] },
}

/** 24×24 line drawings: no fill, stroke 2, round ends. */
export const STRUCTURE_ICONS: Record<StructureKind | 'opens' | 'limit', string> = {
  person: 'M12 3.8a3.7 3.7 0 1 0 0 7.4a3.7 3.7 0 1 0 0-7.4zM4.5 20.2c0-3.9 3.2-6.4 7.5-6.4s7.5 2.5 7.5 6.4',
  agent: 'M6 8.5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 8.5V4.2M10 4.2h4M9 12.8v2.4M15 12.8v2.4',
  program: 'M3.5 5h17v14h-17zM7.3 9.2l3 2.8-3 2.8M12.8 15h4',
  store: 'M5 6.5c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6.5v11c0 1.7 3.1 3 7 3s7-1.3 7-3v-11M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  resource: 'M3 7h18v10H3zM9 7v10M15 7v10M6 10.6v2.8',
  outside: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17zM3.5 12h17M12 3.5c2.5 2.3 3.7 5.2 3.7 8.5s-1.2 6.2-3.7 8.5c-2.5-2.3-3.7-5.2-3.7-8.5s1.2-6.2 3.7-8.5z',
  opens: 'M10.5 4.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM15 15l5 5M10.5 8v5M8 10.5h5',
  limit: 'M4 17a8 8 0 0 1 16 0M12 17l4-5M4 20h16',
}

export const STRUCTURE_LINES: Record<StructureLinkKind, { width: number; dash?: string; round?: boolean }> = {
  control: { width: 2.25 },
  data: { width: 1.75, dash: '9 5' },
  event: { width: 2.75, dash: '0.1 6', round: true },
}

const PAD = 12
/** A group's room round its cards: sides and bottom, and the top with its title. */
export const GROUP_PAD = 20
export const GROUP_TOP = 44
export const GROUP_TITLE = { x: 12, baseline: 20, font: 13, weight: 600 } as const
export const groupTitleBox = (g: { x: number; y: number; text?: string }) => ({ x: g.x + GROUP_TITLE.x, y: g.y + 7, w: Math.ceil(measure(g.text ?? '', GROUP_TITLE.font, GROUP_TITLE.weight)), h: 18 })

/** One line of text in a card: from its top-left, `y` the baseline; `end`: x is its right end. */
export interface CardText { x: number; y: number; text: string; font: number; weight: number; tone: 'ink' | 'ink2' | 'marker'; end?: boolean }
export interface CardLayout {
  h: number
  texts: CardText[]
  /** the line above the facts */
  rule?: number
  limitIcon?: { x: number; y: number }
  /** the bottom row: its top, and its icon */
  opens?: { y: number; h: number; icon: { x: number; y: number }; missing: boolean }
  nameLines: number
  doesLines: number
}

const NOT_HERE = 'Not on this board'
const cut = (lines: string[], n: number, w: number, font: number, weight: number) => {
  if (lines.length <= n) return lines
  let last = lines[n - 1]
  while (last && measure(`${last}…`, font, weight) > w) last = [...last].slice(0, -1).join('')
  return [...lines.slice(0, n - 1), `${last}…`]
}

/**
 * Every line of a card and its height, for a card `w` wide. `opensTitle`: the title of what it opens; none, and the row
 * gives its key and says it is not on the board. `h`: the height the card is drawn at, when that is settled already: the
 * row fills what is left (what it opens may have come, gone or been renamed since the file was drawn).
 */
export function layoutCard(node: StructureNode, w: number, words: Words = {}, opensTitle?: string, h?: number): CardLayout {
  const inner = w - 2 * PAD
  const say = (k: keyof typeof STRUCTURE_LABELS) => words[k] ?? STRUCTURE_LABELS[k]
  const texts: CardText[] = []
  const block = (lines: string[], x: number, y: number, lh: number, font: number, weight: number, tone: CardText['tone']) => {
    lines.forEach((text, i) => texts.push({ x, y: y + i * lh + (lh + font * 0.72) / 2, text, font, weight, tone }))
    return y + lines.length * lh
  }
  const headX = PAD + 28 + 10
  const name = wrap(node.name, w - PAD - headX, 15, 600)
  let y = block(name, headX, PAD - 3, 20, 15, 600, 'ink')
  y = block(wrap(say(node.kind), w - PAD - headX, 11.5), headX, y, 15, 11.5, 400, 'ink2')
  y = Math.max(y, PAD + 28) + 8
  const does = wrap(node.does, inner, 13)
  y = block(does, PAD, y, 18, 13, 400, 'ink')
  const out: CardLayout = { h: 0, texts, nameLines: name.length, doesLines: does.length }
  if (node.limit) {
    y += 8
    out.limitIcon = { x: PAD, y: y + 1 }
    y = block(wrap(`${say('limit')}: ${node.limit}`, inner - 20, 12.5, 600), PAD + 20, y, 17, 12.5, 600, 'ink')
  }
  if (node.facts.length) {
    y += 8
    out.rule = y
    y += 6
    const days = node.facts.map((f) => f.as_of).filter((d): d is string => !!d)
    const day = days.find((d) => days.filter((o) => o === d).length === Math.max(...days.map((v) => days.filter((o) => o === v).length)))
    for (const f of node.facts) {
      const label = f.as_of && f.as_of !== day ? `${f.label} (${f.as_of})` : f.label
      const value = f.value
      if (measure(label, 12.5) + 10 + measure(value, 12.5, 600) <= inner) {
        texts.push({ x: w - PAD, y: y + 13.5, text: value, font: 12.5, weight: 600, tone: 'ink', end: true })
        y = block([label], PAD, y, 18, 12.5, 400, 'ink2')
      } else {
        y = block(wrap(label, inner, 12.5), PAD, y, 18, 12.5, 400, 'ink2')
        for (const line of wrap(value, inner, 12.5, 600)) {
          texts.push({ x: w - PAD, y: y + 13.5, text: line, font: 12.5, weight: 600, tone: 'ink', end: true })
          y += 18
        }
      }
    }
    if (day) y = block([`${say('as_of')} ${day}`], PAD, y, 16, 11.5, 400, 'ink2')
  }
  y += PAD
  if (node.opens) {
    const missing = opensTitle === undefined
    const room = h === undefined ? Infinity : Math.max(32, h - y)
    let lines = wrap(opensTitle ?? node.opens, inner - 22, 12.5, 600)
    let note = missing
    if (missing && 15 + lines.length * 17 + 16 > room) ((note = false), (lines = wrap(`${NOT_HERE}: ${node.opens}`, inner - 22, 12.5, 600)))
    lines = cut(lines, Math.max(1, Math.floor((room - 14) / 17)), inner - 22, 12.5, 600)
    const text = lines.length * 17 + (note ? 16 : 0)
    const row = room === Infinity ? 15 + text : room
    const top = y + (row - text) / 2
    out.opens = { y, h: row, icon: { x: PAD, y: top + 0.5 }, missing }
    const end = block(lines, PAD + 22, top, 17, 12.5, 600, missing ? 'ink2' : 'marker')
    if (note) block([NOT_HERE], PAD + 22, end, 16, 11.5, 400, 'ink2')
    y += row
  }
  out.h = Math.ceil(y)
  return out
}

/** One width for every card of a diagram: 240, or 280 when a name or a sentence runs long. */
export function cardWidth(nodes: StructureNode[], words: Words = {}): number {
  return nodes.some((n) => {
    const l = layoutCard(n, 240, words)
    return l.nameLines > 2 || l.doesLines > 4
  }) ? 280 : 240
}

export interface LegendEntry { what: 'node' | 'link'; kind: StructureKind | StructureLinkKind; text: string; x: number; y: number }
export const LEGEND_ROW = 28
/** The legend's entries in rows no wider than `w`: the node kinds in use, then the lines. */
export function layoutLegend(kinds: StructureKind[], links: StructureLinkKind[], words: Words, w: number): { entries: LegendEntry[]; w: number; h: number } {
  const entries: LegendEntry[] = []
  let [x, y, wide] = [0, 0, 0]
  for (const [what, kind] of [...kinds.map((k) => ['node', k] as const), ...links.map((k) => ['link', k] as const)]) {
    const text = words[kind] ?? STRUCTURE_LABELS[kind]
    const long = (what === 'node' ? 28 : 56) + Math.ceil(measure(text, 12.5))
    if (x && x + long > w) ((x = 0), (y += LEGEND_ROW))
    entries.push({ what, kind, text, x, y })
    wide = Math.max(wide, x + long)
    x += long + 22
  }
  return { entries, w: wide, h: y + 20 }
}

/** What a structure card opens, on this board: that diagram's frame. */
export function opensFrame(b: Pick<Board, 'items'>, node: Pick<StructureNode, 'opens'>): Item | undefined {
  return node.opens ? b.items[diagramFrameId(node.opens)] : undefined
}
export const titleOf = (frame: Item | undefined, key: string) => (frame ? shownText(frame.text ?? '').split('\n')[0].trim() || key : undefined)
/** The title of every diagram on the board, by key: what `RenderOpts.titles` takes. */
export function diagramTitles(b: Pick<Board, 'items'>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const it of Object.values(b.items)) {
    const key = it.type === 'frame' ? (it.data?.diagram as { key?: string } | undefined)?.key : undefined
    if (key && it.id === diagramFrameId(key)) out[key] = titleOf(it, key)!
  }
  return out
}
/** A card's node with the name it has on the board: the person may have changed it there. */
export const nodeOf = (it: Pick<Item, 'text'>, s: Extract<StructureData, { part: 'node' }>): StructureNode => (it.text?.trim() ? { ...s.node, name: it.text } : s.node)
/** A card of a structure as it is drawn now. */
export function cardOf(it: Pick<Item, 'text' | 'w' | 'h'>, s: Extract<StructureData, { part: 'node' }>, opensTitle?: string): CardLayout {
  return layoutCard(nodeOf(it, s), it.w, s.words, opensTitle, it.h)
}

/** Where a line that ends in an arrowhead stops: inside it, so its square end does not show past the tip. */
export function trimmed(pts: Pt[], kind: StructureLinkKind): Pt[] {
  const by = kind === 'control' ? 8 : 1
  const [p, q] = pts.slice(-2)
  const long = Math.hypot(q.x - p.x, q.y - p.y)
  if (long <= by) return pts
  return [...pts.slice(0, -1), { x: q.x - ((q.x - p.x) / long) * by, y: q.y - ((q.y - p.y) / long) * by }]
}
/** The heads, pointing right with the tip at 0,0. */
export const STRUCTURE_HEADS = { control: 'M-11 -5.5L0 0L-11 5.5z', open: 'M-9 -5L-0.5 0L-9 5' } as const
