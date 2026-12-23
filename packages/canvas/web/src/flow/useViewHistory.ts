// The view history (flow/viewHistory.ts) on React Flow's viewport: mark() before a jump, back() / forward() on ⌥← / ⌥→.
import { useCallback, useMemo, useRef } from 'react'
import { useReactFlow } from '@xyflow/react'
import { emptyHistory, goBack, goForward, overLink, pushView, type ViewHistory } from './viewHistory'
import { glide } from './motion'

export function useViewHistory() {
  const flow = useReactFlow()
  const h = useRef<ViewHistory>(emptyHistory())
  /** call right before moving the view somewhere else; `link`: a link in a text does it (flow/useLinkJumps.ts) */
  const mark = useCallback((link?: true) => {
    h.current = pushView(h.current, link ? { ...flow.getViewport(), link } : flow.getViewport())
  }, [flow])
  const back = useCallback(() => {
    const r = goBack(h.current, flow.getViewport())
    if (!r) return false
    h.current = r.next
    void flow.setViewport(r.to, { duration: glide(300) })
    return true
  }, [flow])
  const forward = useCallback(() => {
    const r = goForward(h.current, flow.getViewport())
    if (!r) return false
    h.current = r.next
    void flow.setViewport(r.to, { duration: glide(300) })
    return true
  }, [flow])
  /** is the next step that way a link's? */
  const byLink = useCallback((dir: 'back' | 'forward') => !!(dir === 'back' ? h.current.back.at(-1) : h.current.forward[0])?.link, [])
  /** the browser took a link's step: keep in step with it (the caller moves the view) */
  const unwind = useCallback(() => {
    h.current = overLink(h.current, flow.getViewport(), 'back')
  }, [flow])
  const rewind = useCallback(() => {
    h.current = overLink(h.current, flow.getViewport(), 'forward')
  }, [flow])
  return useMemo(() => ({ mark, back, forward, byLink, unwind, rewind }), [mark, back, forward, byLink, unwind, rewind])
}
