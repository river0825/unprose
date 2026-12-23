// Whether the phone layout is on (styles.css "small screens").
import { useSyncExternalStore } from 'react'

const QUERY = '(max-width: 720px)'
const subscribe = (changed: () => void) => {
  const m = window.matchMedia(QUERY)
  m.addEventListener('change', changed)
  return () => m.removeEventListener('change', changed)
}
export const isPhone = () => window.matchMedia(QUERY).matches
export const usePhone = () => useSyncExternalStore(subscribe, isPhone)
/** Fingers only: no mouse, and a keyboard on the screen. */
export const isTouch = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches
/** A finger does not hover, though iOS sends the mouse events of a hover before a tap — and drops the tap if they change what is drawn. */
export const canHover = () => window.matchMedia('(hover: hover)').matches
