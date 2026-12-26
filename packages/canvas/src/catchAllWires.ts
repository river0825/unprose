// Which workflow wires the page folds into badges instead of drawing (docs/canvas.md → "Wires"). Pure: shared by the
// page (web/src/flow/catchAll.ts) and the layout check, which skips what is not drawn.
import type { Board, Item } from './model.js'

/**
 * Why a workflow wire is a catch-all: it stands for a subscription that listens to (or fans out across)
 * many blocks, so as a line it runs across the whole graph without saying much about the flow.
 * - `wildcard`: its event pattern contains `*` (`*.failed`, `build.*`);
 * - `resume`: a human step's `resume_on` — the trigger wakes a waiting step, it does not start one;
 * - `clock`: its source is a cron trigger (`on: cron`, e.g. `tick`) — a sweep on a timer, not a next step;
 * - `fan-out`: one block sends the same event to FAN or more different blocks;
 * - `fan-in`: one block listens to FAN or more different blocks (a hub such as `park` on every failure).
 * The two hub rules count only the wires the first three left, so a trigger's resume fan-out does not
 * turn its real start wire into a catch-all.
 */
export type CatchAllReason = 'wildcard' | 'resume' | 'clock' | 'fan-out' | 'fan-in'

/** How many different blocks make a fan-out / fan-in a hub. */
export const FAN = 4

type WireEvent = { event: string; condition?: string; resume?: boolean }

/** The `on:` subscription a workflow wire stands for (data.event), if it is one. */
export function eventOf(it: Item | undefined): WireEvent | undefined {
  if (!it || it.type !== 'arrow' || it.role === 'trace' || it.role === 'owns' || it.role === 'delegates') return undefined
  const e = it.data?.event as Partial<WireEvent> | undefined
  return e && typeof e.event === 'string' ? (e as WireEvent) : undefined
}

/** Every catch-all wire on the board, with why. Only workflow wires (arrows carrying `data.event`) can be one. */
export function catchAllWires(board: Board): Map<string, CatchAllReason> {
  const wires = Object.values(board.items).filter((it) => it.from && it.to && board.items[it.from] && board.items[it.to] && eventOf(it))
  const out = new Map<string, CatchAllReason>()
  // first the kinds a wire is by itself
  for (const w of wires) {
    const e = eventOf(w)!
    const src = board.items[w.from!]
    const cfg = src.data?.config as { on?: unknown } | undefined
    const reason: CatchAllReason | undefined = e.event.includes('*') ? 'wildcard' : e.resume ? 'resume' : src.data?.kind === 'trigger' && cfg?.on === 'cron' ? 'clock' : undefined
    if (reason) out.set(w.id, reason)
  }
  // then hubs, counted over the wires that are left (a trigger's resumes do not make its real start wire a fan-out)
  const rest = wires.filter((w) => !out.has(w.id))
  const fanOut = new Map<string, Set<string>>() // source|event → targets
  const fanIn = new Map<string, Set<string>>() // target → sources
  for (const w of rest) {
    const k = `${w.from}|${eventOf(w)!.event}`
    if (!fanOut.has(k)) fanOut.set(k, new Set())
    fanOut.get(k)!.add(w.to!)
    if (!fanIn.has(w.to!)) fanIn.set(w.to!, new Set())
    fanIn.get(w.to!)!.add(w.from!)
  }
  for (const w of rest) {
    if (fanOut.get(`${w.from}|${eventOf(w)!.event}`)!.size >= FAN) out.set(w.id, 'fan-out')
    else if (fanIn.get(w.to!)!.size >= FAN) out.set(w.id, 'fan-in')
  }
  return out
}
