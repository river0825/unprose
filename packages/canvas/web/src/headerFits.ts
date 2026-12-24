// The desktop header's row can still run off the window when it is at its widest (Studio on and a long agent's
// suggestion, even with the read-only parts hidden: styles.css "the desktop header"). Then the compact header takes
// over until the window is wider than it was when the row ran off (Q1084).
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

/** The row holds more than it shows: its own width is the window's, so what does not fit is in scrollWidth. */
export const runsOff = (row: { scrollWidth: number; clientWidth: number }) => row.scrollWidth > row.clientWidth + 1

/** Whether `row` (the desktop header, while `desktop`) ran off at this window width or a wider one. A row that got
 * narrower meanwhile (the suggestion was confirmed) waits for a wider window or the next visit: the compact header
 * has everything, and trying again would flash a row that runs off. */
export function useRunsOff(row: RefObject<HTMLElement | null>, desktop: boolean): boolean {
  // the window's width when the row ran off; 0: it fits
  const [at, setAt] = useState(0)
  useLayoutEffect(() => {
    const el = row.current
    if (!desktop || !el) return
    const check = () => {
      if (runsOff(el)) setAt(window.innerWidth)
    }
    check()
    // the row grows when something is added to it or its words change (Studio's status arrives later), the window
    // narrows, or the font arrives. Not a ResizeObserver: next to React Flow's, WebKit reports a loop as a page error.
    let frame = 0
    let live = true
    const later = () => {
      if (!live) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(check)
    }
    const changed = new MutationObserver(later)
    changed.observe(el, { childList: true, subtree: true, characterData: true })
    window.addEventListener('resize', later)
    void document.fonts?.ready.then(later)
    return () => {
      live = false
      cancelAnimationFrame(frame)
      changed.disconnect()
      window.removeEventListener('resize', later)
    }
  })
  useEffect(() => {
    if (!at) return
    const wider = () => {
      if (window.innerWidth > at) setAt(0)
    }
    window.addEventListener('resize', wider)
    return () => window.removeEventListener('resize', wider)
  }, [at])
  return at > 0
}
