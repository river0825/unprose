/** The second tap of a double tap, which iPhone Safari may send up to about 0.4 s late. */
const DOUBLE_TAP = 800
/** px: how far from the first one it may land. Less than the 44 to the next option. */
const NEAR = 32

let last: { x: number; y: number } | null = null // where the pointer went down, until a key is pressed
let stop = () => {}
window.addEventListener('mousedown', (e) => void (last = { x: e.clientX, y: e.clientY }), { capture: true })
window.addEventListener('keydown', () => void (last = null), { capture: true })

/**
 * Called when what was just tapped moves the page: a second tap there would tick or open whatever is under the finger by
 * then. It does nothing. A tap anywhere else, and the keyboard, work at once. (packages/canvas/src/accessRoutes.ts has its own.)
 * `anywhere`: the tap opens the keyboard, which moves the page, so the second one is not known by where it lands; none
 * counts for that long, and the field keeps the focus.
 */
export function ignoreSecondTap({ anywhere = false } = {}) {
  if (!last) return
  stop()
  const at = last
  const ignore = (e: MouseEvent) => {
    if (!e.detail) return // a key
    if (!anywhere && Math.hypot(e.clientX - at.x, e.clientY - at.y) > NEAR) return stop() // on to something else: back here is meant
    e.preventDefault() // on mousedown: a field does not take the focus
    e.stopPropagation()
  }
  // before the browser makes a click or a focus of it
  const ignoreTouch = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault()
    e.stopPropagation()
  }
  const touches = anywhere ? (['touchstart', 'touchend'] as const) : []
  window.addEventListener('mousedown', ignore, { capture: true })
  window.addEventListener('click', ignore, { capture: true })
  window.addEventListener('dblclick', ignore, { capture: true }) // comes even when both clicks were ignored
  for (const t of touches) window.addEventListener(t, ignoreTouch, { capture: true, passive: false })
  const timer = setTimeout(() => stop(), DOUBLE_TAP)
  stop = () => {
    clearTimeout(timer)
    window.removeEventListener('mousedown', ignore, { capture: true })
    window.removeEventListener('click', ignore, { capture: true })
    window.removeEventListener('dblclick', ignore, { capture: true })
    for (const t of touches) window.removeEventListener(t, ignoreTouch, { capture: true })
  }
}
