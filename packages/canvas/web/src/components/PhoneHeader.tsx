// The short header: on a phone, a tablet, a phone on its side (below 1200px, or a desktop window whose header ran off:
// headerFits.ts). Back, the title, who answers, a menu with everything else, and the panel's button — each big enough to
// tap, only the title gives way (docs/canvas.md "On a phone"). The desktop's header is Header in BoardPage.tsx.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { StudioControl } from './StudioControl'
import type { Story } from '../flow/boardStories'
import './phone-header.css'

interface Menu {
  /** "Agent is watching" / "Agent is away" */
  presence: string
  watching: boolean
  connected: boolean
  handed: boolean
  onHandoff: () => void
  onGoTo?: () => void
  /** the stories that have highlights, and the way to each one's list in the panel */
  highlights?: Story[]
  onHighlights?: (frameId: string) => void
  boardId: string
  navigate: (path: string) => void
}

function MoreMenu({ presence, watching, connected, handed, onHandoff, onGoTo, highlights = [], onHighlights, boardId, navigate }: Menu) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  // said until the menu closes: the agent stops watching once it has the board, which must not read as a failure
  const [sent, setSent] = useState(false)
  useEffect(() => setSent((s) => open && (s || handed)), [open, handed])
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLElement>('.more-menu :is(button, a):not([disabled])')?.focus()
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away, true)
    // turning the phone moves the button the menu hangs from: close it
    const turned = window.matchMedia('(orientation: portrait)')
    const shut = () => setOpen(false)
    turned.addEventListener('change', shut)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      turned.removeEventListener('change', shut)
    }
  }, [open])
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      return close()
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    e.stopPropagation()
    const rows = [...(root.current?.querySelectorAll<HTMLElement>('.more-menu :is(button, a):not([disabled])') ?? [])]
    const at = rows.indexOf(document.activeElement as HTMLElement)
    rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus()
  }
  return (
    <div ref={root} className="more" data-no-board-keys onKeyDown={onKeyDown}>
      <button ref={button} type="button" className="ghost more-btn" aria-expanded={open} aria-controls="more-menu" aria-label={watching ? 'More actions, agent is watching' : 'More actions'} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
        {watching ? <span className="more-dot" aria-hidden="true" /> : null}
      </button>
      {open ? (
        <div id="more-menu" className="more-menu" role="group" aria-label="More actions">
          <p className="more-status" role="status">
            <span>{presence}</span>
            <span className="muted">{connected ? 'live' : 'offline'}</span>
          </p>
          {handed || sent ? (
            <p className="more-status more-handed" role="status">
              Handed to agent
            </p>
          ) : (
            <button type="button" className="more-row" disabled={!watching} aria-describedby={watching ? undefined : 'more-why'} onClick={onHandoff}>
              Hand to agent
              {watching ? null : (
                <span id="more-why" className="more-why">
                  Agent is not watching
                </span>
              )}
            </button>
          )}
          {onGoTo ? (
            <button
              type="button"
              className="more-row"
              onClick={() => {
                close()
                onGoTo()
              }}
            >
              Go to…
            </button>
          ) : null}
          {onHighlights
            ? highlights.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="more-row"
                  onClick={() => {
                    close()
                    onHighlights(s.id)
                  }}
                >
                  {highlights.length > 1 ? `Highlights: ${s.title}` : 'Highlights'}
                </button>
              ))
            : null}
          <StudioControl boardId={boardId} />
          <a
            className="more-row"
            href="/agents"
            onClick={(e) => {
              e.preventDefault()
              navigate('/agents')
            }}
          >
            Agents
          </a>
          <a className="more-row" href="/docs">
            Docs
          </a>
        </div>
      ) : null}
    </div>
  )
}

/** `narrow`: a phone held upright (≤720px) — only "‹" and "Panel"; wider (a tablet, a phone on its side, up to 1199px)
 * the back button says Boards, the panel's button says what it does, and the board's kind follows the title. */
export function PhoneHeader({ back, title, editing, narrow = true, kind, answeredBy, menu, panelOpen, setPanelOpen, unsaved }: { back: ReactNode; title: ReactNode; editing: boolean; narrow?: boolean; kind?: string; answeredBy: ReactNode; menu?: Menu; panelOpen: boolean; setPanelOpen: (open: boolean) => void; unsaved?: ReactNode }) {
  return (
    <header className={`header phone${narrow ? '' : ' wide'}${editing ? ' editing' : ''}`}>
      {back}
      {narrow ? (
        title
      ) : (
        // the title gives way inside its own line, so the row never wraps; the kind stays right after it
        <span className="title-group">
          {title}
          {kind ? <span className="kind">{kind}</span> : null}
        </span>
      )}
      {/* loading, or the board is gone: only the way back and the title */}
      {menu ? (
        <>
          {answeredBy}
          {/* edits made offline wait to be sent: out of the menu, where they are seen (Q1113) */}
          {unsaved}
          <MoreMenu {...menu} />
          {narrow ? (
            <button type="button" className="ghost panel-btn" aria-pressed={panelOpen} aria-controls="board-panel" aria-label={panelOpen ? 'Hide panel' : 'Show panel'} onClick={() => setPanelOpen(!panelOpen)}>
              Panel
            </button>
          ) : (
            <button type="button" className="ghost panel-btn" aria-pressed={panelOpen} aria-controls="board-panel" onClick={() => setPanelOpen(!panelOpen)}>
              {panelOpen ? 'Hide panel' : 'Show panel'}
            </button>
          )}
        </>
      ) : null}
    </header>
  )
}
