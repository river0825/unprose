// The header on a phone: back, the title, who answers, a menu with everything else, and the panel's button — each big
// enough to tap, only the title gives way (docs/canvas.md "On a phone"). The desktop's header is Header in BoardPage.tsx.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { StudioControl } from './StudioControl'
import './phone-header.css'

interface Menu {
  /** "Agent is watching" / "Agent is away" */
  presence: string
  watching: boolean
  connected: boolean
  handed: boolean
  onHandoff: () => void
  onGoTo?: () => void
  boardId: string
  navigate: (path: string) => void
}

function MoreMenu({ presence, watching, connected, handed, onHandoff, onGoTo, boardId, navigate }: Menu) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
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
    return () => document.removeEventListener('pointerdown', away, true)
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
          {handed ? (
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

export function PhoneHeader({ back, title, editing, answeredBy, menu, panelOpen, setPanelOpen }: { back: ReactNode; title: ReactNode; editing: boolean; answeredBy: ReactNode; menu?: Menu; panelOpen: boolean; setPanelOpen: (open: boolean) => void }) {
  return (
    <header className={`header phone${editing ? ' editing' : ''}`}>
      {back}
      {title}
      {/* loading, or the board is gone: only the way back and the title */}
      {menu ? (
        <>
          {answeredBy}
          <MoreMenu {...menu} />
          <button type="button" className="ghost panel-btn" aria-pressed={panelOpen} aria-controls="board-panel" aria-label={panelOpen ? 'Hide panel' : 'Show panel'} onClick={() => setPanelOpen(!panelOpen)}>
            Panel
          </button>
        </>
      ) : null}
    </header>
  )
}
