import { useEffect, type RefObject } from 'react'

const typing = (el: Element | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')

/**
 * On a phone, while a field in the panel is typed in, the panel is cut to the part of the screen that can be seen.
 * iPhone Safari draws the keyboard over the page and pushes the page up instead: on a low screen (SE) the open chat's
 * Resolve went above the screen's top and its Reply under Safari's bar. A field on a phone brings up the keyboard, so
 * the focus is the sign: iOS 27 shrinks `innerHeight` with the keyboard, which leaves no height to compare with.
 * `kb-sheet` on the root with `--kb-h` and `--kb-below` is what styles.css cuts the sheet with.
 */
export function useKeyboardSheet(panel: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport
    const el = panel.current
    const slot = el?.closest<HTMLElement>('.panel-slot')
    const box = slot?.parentElement
    if (!vv || !el || !slot || !box) return
    const root = document.documentElement
    let frame = 0
    let sheet = 0 // the sheet's height before it was cut
    const off = () => {
      root.classList.remove('kb-sheet')
      root.style.removeProperty('--kb-h')
      root.style.removeProperty('--kb-below')
    }
    const place = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const field = document.activeElement
        const phone = matchMedia('(max-width: 720px) and (pointer: coarse)').matches
        if (!phone || !typing(field) || !el.contains(field)) return off()
        const cut = root.classList.contains('kb-sheet')
        if (!cut) sheet = slot.getBoundingClientRect().height
        // the sheet sits at the bottom of `box`; rects and the visual viewport's offset share the layout viewport's top
        const bottom = box.getBoundingClientRect().bottom
        const shownTop = vv.offsetTop
        const shownBottom = vv.offsetTop + vv.height
        const below = Math.max(0, bottom - shownBottom)
        const top = Math.max(bottom - sheet, shownTop)
        root.style.setProperty('--kb-below', `${Math.round(below)}px`)
        root.style.setProperty('--kb-h', `${Math.round(Math.max(140, bottom - below - top))}px`)
        if (!cut) {
          root.classList.add('kb-sheet')
          requestAnimationFrame(() => (field as HTMLElement).scrollIntoView({ block: 'nearest' }))
        }
      })
    }
    vv.addEventListener('resize', place)
    vv.addEventListener('scroll', place)
    el.addEventListener('focusin', place)
    el.addEventListener('focusout', place)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', place)
      vv.removeEventListener('scroll', place)
      el.removeEventListener('focusin', place)
      el.removeEventListener('focusout', place)
      off()
    }
  }, [panel])
}
