// Whether the phone layout is on (styles.css "small screens").
import { useSyncExternalStore } from 'react'

const QUERY = '(max-width: 720px)'
/** Too narrow for the desktop header's twelve parts (about 1027px, more with a suggestion or a long name): a tablet, a phone on its side — the phone's header (styles.css "compact header"). */
export const COMPACT_HEADER_QUERY = '(max-width: 1199px)'
const watch = (query: string) => (changed: () => void) => {
  const m = window.matchMedia(query)
  m.addEventListener('change', changed)
  return () => m.removeEventListener('change', changed)
}
const watchPhone = watch(QUERY)
const watchCompact = watch(COMPACT_HEADER_QUERY)
export const isPhone = () => window.matchMedia(QUERY).matches
export const usePhone = () => useSyncExternalStore(watchPhone, isPhone)
const isCompactHeader = () => window.matchMedia(COMPACT_HEADER_QUERY).matches
export const useCompactHeader = () => useSyncExternalStore(watchCompact, isCompactHeader)
/** Fingers only: no mouse, and a keyboard on the screen. */
export const isTouch = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches
/** A finger does not hover, though iOS sends the mouse events of a hover before a tap — and drops the tap if they change what is drawn. */
export const canHover = () => window.matchMedia('(hover: hover)').matches
