import { useEffect, type RefObject } from 'react'

/**
 * Keeps `ref` in reach while the on-screen keyboard is up. iPhone Safari draws the keyboard over the page, and above it
 * floats its own address bar: a tap there only closes the keyboard (Q1071 review, iOS 27 on an SE). So while the bottom
 * of the page is covered, the element goes to the top of what can be seen. `--kb-lift` on the element says how far up.
 */
export function useKeyboardLift(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport
    const el = ref.current
    if (!vv || !el) return
    let frame = 0
    const place = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--kb-lift', '0px')
        const r = el.getBoundingClientRect()
        // rects and the visual viewport's offset are both from the layout viewport's top
        const covered = r.bottom > vv.offsetTop + vv.height + 1
        el.style.setProperty('--kb-lift', covered ? `${Math.round(r.top - (vv.offsetTop + 8))}px` : '0px')
      })
    }
    place()
    vv.addEventListener('resize', place)
    vv.addEventListener('scroll', place)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', place)
      vv.removeEventListener('scroll', place)
      el.style.removeProperty('--kb-lift')
    }
  }, [ref])
}
