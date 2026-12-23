// How long the view takes to move: at once for a person who asked their system for less motion. React Flow animates in
// JS, so the style sheet's prefers-reduced-motion rule does not reach it.
export const glide = (ms: number): number => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms)
