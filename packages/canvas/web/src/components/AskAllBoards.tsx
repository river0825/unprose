// "Make a token for all boards?": asked when a form of the agents page was to be limited and nothing is ticked
// (web/src/allBoards.ts), before it is sent.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { doubtAbout, reachOf, type Choice, type Doubt } from '../allBoards'

/** The second tap of a double tap, which iPhone Safari may send up to about 0.4 s late. */
const DOUBLE_TAP = 800

interface Asking {
  doubt: Doubt
  yes: () => void
}

/**
 * `ask(choice, yes)`: true when it asks, and `yes` is called if that is what was meant; false when there is nothing to
 * ask. `settling()`: just closed, a press now is the second tap on its button.
 */
export function useAskAllBoards(form: React.RefObject<HTMLFormElement | null>) {
  const [asking, setAsking] = useState<Asking | null>(null)
  const closedAt = useRef(-Infinity)
  const goTo = useRef<Doubt['list'] | null>(null)
  const answered = useRef(false) // once, also when two clicks come before it is gone from the page
  const settling = () => performance.now() - closedAt.current < DOUBLE_TAP

  const ask = (c: Choice, yes: () => void) => {
    const doubt = doubtAbout(c)
    if (doubt) {
      answered.current = false
      setAsking({ doubt, yes })
    }
    return !!doubt
  }
  /** `list`: where to go on, when it was not meant */
  const close = (list: Doubt['list'] | null) => {
    if (answered.current) return false
    answered.current = true
    goTo.current = list
    closedAt.current = performance.now()
    const page = form.current?.closest<HTMLElement>('.agents-page')
    if (page) {
      page.style.pointerEvents = 'none' // the second tap would land on what is under the dialog
      setTimeout(() => {
        page.style.pointerEvents = ''
        if (list && document.activeElement === document.body) focusList(list) // that second tap took the focus away
      }, DOUBLE_TAP)
    }
    setAsking(null)
    return true
  }
  /** To the list, not to the search or the button: ticking is next, and a phone's keyboard stays away. */
  const focusList = useCallback(
    (list: Doubt['list']) => {
      const f = form.current
      if (!f) return
      const more = f.querySelector<HTMLDetailsElement>('details.new-token-more')
      if (more) more.open = true
      const to = f.querySelector<HTMLElement>(list === 'projects' ? '.projects-list input' : '.board-picker-list label input') ?? f.querySelector<HTMLElement>('.board-picker .access-field input')
      if (!to) return
      to.focus({ preventScroll: true })
      const r = to.getBoundingClientRect()
      if (r.top < 0 || r.bottom > window.innerHeight) to.scrollIntoView({ block: 'nearest' })
    },
    [form],
  )
  useEffect(() => {
    if (asking || !goTo.current) return
    focusList(goTo.current)
    goTo.current = null
  }, [asking, focusList])

  return {
    asking,
    ask,
    settling,
    focusList,
    back: () => void close(asking?.doubt.list ?? null),
    go: () => {
      if (close(null)) asking?.yes()
    },
  }
}

interface AskAllBoardsProps {
  form: React.RefObject<HTMLFormElement | null>
  asking: Asking
  /** how many projects are ticked: every board in those */
  projects: number
  title: (what: string) => string
  /** what the pressed button says */
  button: string
  onBack: () => void
  onGo: () => void
}

export function AskAllBoards({ form, asking, projects, title, button, onBack, onGo }: AskAllBoardsProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const uid = useId()
  const [early, setEarly] = useState(true)
  useEffect(() => {
    dialog.current?.showModal()
    const t = setTimeout(() => setEarly(false), DOUBLE_TAP)
    return () => clearTimeout(t)
  }, [])
  // on the page itself: from within the cell of a table, iPhone Safari shows it to no assistive technology
  return createPortal(
    <dialog
      ref={dialog}
      role="alertdialog"
      className="close-uncopied"
      aria-labelledby={`${uid}-t`}
      aria-describedby={`${uid}-d`}
      onMouseDown={(e) => e.target === e.currentTarget && e.preventDefault()} // the second tap, beside it: the focus stays on its button
      onCancel={(e) => {
        e.preventDefault()
        onBack()
      }}
      onClose={onBack} // a browser may close it at the second Esc whatever onCancel says
    >
      <h2 id={`${uid}-t`}>{title(projects ? `every board in ${reachOf(0, projects)}` : 'all boards')}</h2>
      <p id={`${uid}-d`}>
        {asking.doubt.text} It could use every board{projects ? ' in the ticked projects' : ''}, also ones made later.
      </p>
      <div className="close-uncopied-actions">
        <button type="button" className="primary" onClick={onBack}>
          Go back
        </button>
        <button type="button" aria-disabled={early} onClick={() => !early && onGo()}>
          {button}
        </button>
      </div>
    </dialog>,
    form.current?.closest('.agents-page') ?? document.body,
  )
}
