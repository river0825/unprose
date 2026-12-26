// Catch-all listeners as badges, and which wires a viewer chose to see (docs/canvas.md → "Wires").
// Pure (no React), so the rules can be tested on their own.
import type { Edge } from '@xyflow/react'
import { shownText } from '../../../src/boardLink'
import { FAN, catchAllWires, eventOf, type CatchAllReason } from '../../../src/catchAllWires'
import type { Board, Item } from '../../../src/model'

export { FAN, catchAllWires, eventOf, type CatchAllReason }

/** A badge on a block standing for collapsed wires: `in` on the listener, `out` on the block that emits. */
export interface WireBadge {
  key: string
  end: 'in' | 'out'
  text: string
  title: string
  wires: string[]
  /** every wire it stands for is drawn again (the badge was clicked) */
  open: boolean
}

const nameOf = (it: Item | undefined) => String(it?.data?.nodeId ?? (it?.text === undefined ? undefined : shownText(it.text).split('\n')[0]) ?? it?.id ?? '?')
const WHY: Record<CatchAllReason, string> = {
  wildcard: 'a wildcard listener',
  resume: 'resumes a waiting human step',
  clock: 'on a timer',
  'fan-out': `one event to ${FAN}+ blocks`,
  'fan-in': `listens to ${FAN}+ blocks`,
}

/** The badges each block shows for its catch-all wires (block id → badges, `in` first). */
export function wireBadges(board: Board, catchAll: Map<string, CatchAllReason>, expanded: Set<string>): Map<string, WireBadge[]> {
  const ins = new Map<string, Map<string, { text: string; wires: Item[] }>>()
  const outs = new Map<string, Item[]>()
  for (const [id, reason] of catchAll) {
    const w = board.items[id]
    const e = eventOf(w)
    if (!w || !e) continue
    // a hub collects many events: one badge for all of them; otherwise one per subscription name
    const text = reason === 'fan-in' ? 'hub' : e.resume ? `resume: ${e.event}` : `on ${e.event}`
    const byText = ins.get(w.to!) ?? new Map()
    ins.set(w.to!, byText)
    const g = byText.get(text) ?? { text, wires: [] }
    g.wires.push(w)
    byText.set(text, g)
    outs.set(w.from!, [...(outs.get(w.from!) ?? []), w])
  }
  const open = (ws: Item[]) => ws.every((w) => expanded.has(w.id))
  const line = (w: Item, dir: 'from' | 'to') => {
    const e = eventOf(w)!
    const name = e.resume ? `resume: ${e.event}` : e.event
    return `${name}${e.condition ? ` if ${e.condition}` : ''} ${dir === 'from' ? '←' : '→'} ${nameOf(board.items[dir === 'from' ? w.from! : w.to!])} (${WHY[catchAll.get(w.id)!]})`
  }
  const out = new Map<string, WireBadge[]>()
  const add = (id: string, b: WireBadge) => out.set(id, [...(out.get(id) ?? []), b])
  for (const [to, byText] of ins) {
    for (const g of byText.values()) {
      const events = new Set(g.wires.map((w) => eventOf(w)!.event))
      const text = g.text === 'hub' ? `on ${events.size} event${events.size === 1 ? '' : 's'} · ${new Set(g.wires.map((w) => w.from)).size} blocks` : g.text
      add(to, { key: `in:${to}:${g.text}`, end: 'in', text, title: g.wires.map((w) => line(w, 'from')).join('\n'), wires: g.wires.map((w) => w.id), open: open(g.wires) })
    }
  }
  for (const [from, ws] of outs) {
    const events = [...new Set(ws.map((w) => eventOf(w)!.event))]
    const targets = [...new Set(ws.map((w) => w.to!))]
    const where = targets.length === 1 ? nameOf(board.items[targets[0]]) : `${targets.length} blocks`
    const what = events.length === 1 ? events[0] : `${events.length} events`
    add(from, { key: `out:${from}`, end: 'out', text: `${what} → ${where}`, title: ws.map((w) => line(w, 'to')).join('\n'), wires: ws.map((w) => w.id), open: open(ws) })
  }
  return out
}

/** Which wires are drawn: every one, only those touching the selection, or none. */
export type WireMode = 'all' | 'selected' | 'none'
export const WIRE_MODES: WireMode[] = ['all', 'selected', 'none']

/** Items whose selection does not pick wires (as for focus): containers and comments. */
const NO_PICK = new Set<Item['type']>(['frame', 'lane', 'comment'])

/**
 * Apply the viewer's wire mode: in `selected` only wires touching a selected block are drawn, in `none`
 * no wire is; a wire that is itself selected (e.g. picked in the Inspector's Wiring list) is always drawn.
 * Comment tethers are not wires and stay; trace wires follow the trace view instead. Returns the same array when nothing changes.
 */
export function applyWireMode(edges: Edge[], mode: WireMode, selected: string[], board: Board): Edge[] {
  const picked = new Set(selected.filter((id) => board.items[id] && !NO_PICK.has(board.items[id].type)))
  let changed = false
  const out = edges.map((e) => {
    // traces have their own view (flow/traceView.ts)
    if (e.type !== 'item' || board.items[e.id]?.role === 'trace') return e
    const show = e.selected || (!e.hidden && (mode === 'all' || (mode === 'selected' && (picked.has(e.source) || picked.has(e.target)))))
    if (show === !e.hidden) return e
    changed = true
    return { ...e, hidden: !show }
  })
  return changed ? out : edges
}
