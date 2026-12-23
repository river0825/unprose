// "Back to “Order placed”": after a link in a text moved the view, the way back to that text (docs/canvas.md "Links in
// text"). It stays until taken: panning and zooming do not end it.
import type { LinkJumps } from '../flow/useLinkJumps'
import './link-back.css'

const KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥←' : 'Alt+←'

export function LinkBack({ jumps }: { jumps: LinkJumps }) {
  const where = jumps.back?.name ? `“${jumps.back.name}”` : 'where you were'
  return (
    <>
      {jumps.back ? (
        <button type="button" className="link-back" aria-label={`Back to ${where}`} title={`Back to where the view was (${KEY})`} onClick={jumps.goBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
          </svg>
          <span>
            Back<span className="link-back-where"> to {where}</span>
          </span>
        </button>
      ) : null}
      <span className="visually-hidden" role="status">
        {jumps.said}
      </span>
    </>
  )
}
