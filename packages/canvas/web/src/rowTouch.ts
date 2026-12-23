// Ticking rows of checkboxes with a finger: the row that was touched is the one that changes. iPhone Safari takes two taps
// within about 0.4 s and 45 px for a double tap and sends the click of the second one to the first row, which unticks it
// again; with almost no time between them it sends one click for both. On the agents page a list with nothing ticked means
// "all". Safari cannot be stopped from it (these touches are not cancelable), and it knows best which touches are taps, so
// its click is waited for and each row that was touched since the last one changes once, whichever row the click is on.
// A click without a touch (mouse, keyboard, VoiceOver) is left alone.
import { useEffect } from 'react'

const ROWS = '.projects-list label, .board-picker-list label'
const MOVED = 10 // px: maybe a drag, not a tap
const LATE = 800 // ms: a click comes this long after its touch at most
const AT_ONCE = 150 // ms between two taps that may get one click
const HELD = 500 // ms: a long press. Its click, if any, is on its own row

interface TouchLike {
  changedTouches: ArrayLike<{ identifier: number; clientX: number; clientY: number; target: EventTarget | null }>
  timeStamp: number
}
type ClickLike = Pick<MouseEvent, 'target' | 'timeStamp' | 'isTrusted' | 'preventDefault' | 'stopPropagation'>

/** One touch, until its click. */
interface Tap {
  id: number
  x: number
  y: number
  from: number
  /** when the finger was lifted; null: still down */
  to: number | null
  /** the checkbox of the row that was touched; null: beside the rows */
  box: HTMLInputElement | null
  moved: boolean
}

const boxOf = (t: EventTarget | null) => (t as Element | null)?.closest?.(ROWS)?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null

export class RowTouches {
  private taps: Tap[] = [] // no click yet, in the order they began
  private extra = 0 // clicks that may still come for taps that shared one
  private changed: { boxes: HTMLInputElement[]; at: number } = { boxes: [], at: -Infinity }
  private following: HTMLInputElement | null = null // the click on a row's words is followed by one on its checkbox

  /** `after`: once the browser is done with the click */
  constructor(private after: (run: () => void) => void = (run) => void setTimeout(run)) {}

  start(e: TouchLike) {
    this.forget(e.timeStamp)
    for (const f of Array.from(e.changedTouches)) {
      this.taps = this.taps.filter((t) => t.to !== null || t.id !== f.identifier)
      this.taps.push({ id: f.identifier, x: f.clientX, y: f.clientY, from: e.timeStamp, to: null, box: boxOf(f.target), moved: false })
    }
  }
  end(e: TouchLike) {
    for (const f of Array.from(e.changedTouches)) {
      const t = this.taps.find((t) => t.to === null && t.id === f.identifier)
      if (!t) continue // its click came first
      t.to = e.timeStamp
      // also a tap that only took away a selection: Safari keeps its end back until the next touch
      if (t.to - t.from >= HELD) this.taps = this.taps.filter((x) => x !== t)
      t.moved = Math.hypot(f.clientX - t.x, f.clientY - t.y) > MOVED
    }
  }
  cancel(e: TouchLike) {
    const ids = Array.from(e.changedTouches, (f) => f.identifier)
    this.taps = this.taps.filter((t) => t.to !== null || !ids.includes(t.id))
  }
  /** Before anything else sees the click. */
  click(e: ClickLike) {
    if (!e.isTrusted) return // our own, below
    const on = boxOf(e.target)
    const follows = this.following !== null && this.following === (e.target as unknown)
    this.following = null
    if (follows) return
    this.forget(e.timeStamp)
    const taps = this.take(on)
    const drop = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    if (!taps.length) {
      if (on && this.extra) {
        this.extra--
        drop()
      }
      return
    }
    this.extra = taps.length - 1
    // the same row twice is ticked and unticked
    const boxes = taps.flatMap((t) => t.box ?? []).filter((b, _, all) => all.filter((x) => x === b).length % 2)
    if (!taps.some((t) => t.box)) {
      // beside the rows: Safari may mean the nearest one, or the one before
      if (!on) return
      if (this.changed.boxes.includes(on) && e.timeStamp - this.changed.at < LATE) return drop()
      boxes.push(on)
    }
    this.changed = { boxes, at: e.timeStamp }
    // its own row is left to the browser, the others follow: the page is drawn again in between, and a checkbox drawn
    // within its own click loses its tick
    if (!on || !boxes.includes(on)) drop()
    else if (e.target !== (on as unknown)) this.following = on
    const others = boxes.filter((b) => b !== on)
    if (others.length) this.after(() => others.forEach((b) => b.click())) // does nothing when it is disabled
  }

  /** The touches a click on `on` now is for: the last one, and those right before it that got none. */
  private take(on: HTMLInputElement | null): Tap[] {
    const now = this.taps.at(-1)
    if (now?.to === null && now.box === on) {
      // where the finger still is: not for one before it, whose end may only have come with this touch
      this.taps.pop()
      return [now]
    }
    const up = this.taps.filter((t) => t.to !== null)
    const last = up.filter((t) => !t.moved).at(-1) ?? up.at(-1) ?? this.taps.at(-1)
    if (!last) return []
    const taken = [last]
    for (const t of up.slice(0, Math.max(0, up.indexOf(last))).reverse()) {
      if (t.moved || taken[0].from - t.to! > AT_ONCE) break
      taken.unshift(t)
    }
    this.taps = this.taps.filter((t) => !taken.includes(t))
    return taken
  }
  private forget(now: number) {
    this.taps = this.taps.filter((t) => now - (t.to ?? t.from) < LATE)
    if (now - this.changed.at > LATE) this.extra = 0
  }
}

/** For the page the rows are on. On the document: a tap elsewhere has its click too. */
export function useRowTouches() {
  useEffect(() => {
    const t = new RowTouches()
    const stop = new AbortController()
    const on = { capture: true, passive: true, signal: stop.signal }
    document.addEventListener('touchstart', (e) => t.start(e), on)
    document.addEventListener('touchend', (e) => t.end(e), on)
    document.addEventListener('touchcancel', (e) => t.cancel(e), on)
    document.addEventListener('click', (e) => t.click(e), { capture: true, signal: stop.signal })
    return () => stop.abort()
  }, [])
}
