// The browser refused to copy: select the text and say how to copy it by hand. Render it after each refused copy
// with a new `key`, so a second try selects (and announces) again.
import { useEffect, useRef, useState, type RefObject } from 'react'
import './copy-blocked.css'

export function CopyBlocked({ target }: { target: RefObject<HTMLElement | null> }) {
  const note = useRef<HTMLSpanElement>(null)
  const [selected, setSelected] = useState(true)
  useEffect(() => {
    const el = target.current
    const selection = window.getSelection()
    if (!el || !selection) return setSelected(false)
    const check = () => setSelected(!selection.isCollapsed && el.contains(selection.anchorNode))
    // Safari does not paint a selection that is set again to the same text: clear it, then select in the next frame.
    selection.removeAllRanges()
    const frame = requestAnimationFrame(() => {
      selection.selectAllChildren(el)
      note.current?.scrollIntoView({ block: 'nearest' })
      document.addEventListener('selectionchange', check)
    })
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('selectionchange', check)
    }
  }, [target])
  return (
    <span className="copy-blocked" role="alert" ref={note}>
      {selected ? 'Copying was blocked. The text is selected: tap it and choose Copy, or press ⌘C / Ctrl+C.' : 'Copying was blocked. Press Copy again to select the text.'}
    </span>
  )
}
