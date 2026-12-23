// "Boards it may use": asked before an agent is let in (a connect request's card, "Enter a code"). Nothing is chosen at
// first, and every board is given only when that was chosen, never because nothing is ticked (docs/canvas.md "Remote agents").
import { useEffect, useId, useRef, useState } from 'react'
import { useAccess, type Reach } from '../access'
import { reachOf } from '../allBoards'
import { api, type ProjectSummary } from '../api'
import { firstOfBoards, focusField } from '../focusField'
import { ignoreSecondTap } from '../secondTap'
import { BoardPicker, goneBoards, useBoards, type GoneBoards } from './BoardPicker'
import { ProjectPicker } from './ProjectPicker'

type Want = 'all' | 'boards' | 'projects'

/** `button`: what the form's button says, for "press … again". */
export function useReachChoice(button: string, onChange: () => void) {
  const { grant } = useAccess()
  const boards = useBoards()
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [want, setWant] = useState<Want | null>(null)
  const [ticked, setTicked] = useState<{ boards: string[]; projects: string[] }>({ boards: [], projects: [] })
  const [find, setFind] = useState('')
  const [gone, setGone] = useState<GoneBoards | null>(null)
  const box = useRef<HTMLFieldSetElement>(null)
  useEffect(() => void api.listProjects().then(setProjects, () => {}), []) // without them that option is not offered

  const some = want === 'boards' || want === 'projects' ? ticked[want] : []
  const tick = (what: 'boards' | 'projects') => (id: string, on: boolean) => {
    // from what it is by then: two rows can be ticked before the page is drawn again
    setTicked((was) => ({ ...was, [what]: on ? [...was[what].filter((x) => x !== id), id] : was[what].filter((x) => x !== id) }))
    setGone(null)
    onChange()
  }
  return {
    boards,
    projects,
    want,
    ticked,
    find,
    setFind,
    gone,
    box,
    choose: (w: Want) => {
      setWant(w)
      setGone(null)
      onChange()
    },
    tickBoard: tick('boards'),
    tickProject: tick('projects'),
    /** "all boards", "2 boards"; null while there is something left to choose. This page gives at most what it has itself. */
    text: want === 'all' ? reachOf(grant?.boards?.length ?? 0, grant?.projects?.length ?? 0) : some.length ? reachOf(want === 'boards' ? some.length : 0, some.length) : null,
    /** What is left to choose, with the focus moved there; null: nothing. */
    missing: (): string | null => {
      if (want === 'all' || some.length) return null
      const to = !box.current ? null : want === 'boards' ? firstOfBoards(box.current) : box.current.querySelector<HTMLElement>(want ? '.projects-list input' : 'input[type="radio"]')
      if (to) focusField(to)
      return !want ? 'Choose which boards it may use.' : want === 'boards' ? 'Tick at least one board.' : 'Tick at least one project.'
    },
    /** Only what is chosen now: ticks of the other list stay in the form, and are not sent. */
    reach: (): Reach => (want === 'all' ? { allBoards: true } : want === 'boards' ? { boards: ticked.boards } : { projects: ticked.projects }),
    /** It was refused: is it about ticked boards that are gone? Then the list says so. */
    refused: async (e: Error) => {
      const g = want === 'boards' && (e as { field?: string }).field === 'boards' ? await goneBoards(boards, ticked.boards, [], button) : undefined
      if (g) setGone(g)
      return !!g
    },
    clear: () => {
      setWant(null)
      setTicked({ boards: [], projects: [] })
      setFind('')
      setGone(null)
    },
  }
}

/** `manages`: it also gets the right to manage agents, which no limit holds back. */
export function ReachChoice({ choice: c, busy, manages }: { choice: ReturnType<typeof useReachChoice>; busy: boolean; manages?: boolean }) {
  const { grant } = useAccess()
  const uid = useId()
  const list = useRef<HTMLDivElement>(null)
  const loaded = c.boards.list !== null
  useEffect(() => {
    if (c.want && c.want !== 'all') list.current?.scrollIntoView({ block: 'nearest' })
  }, [c.want, loaded])
  const limit = grant?.boards?.length ? reachOf(grant.boards.length, 0) : grant?.projects?.length ? `in ${reachOf(0, grant.projects.length)}, also ones made later` : null
  const option = (want: Want, text: string, more?: string) => (
    <label>
      <input
        type="radio"
        name={`${uid}-reach`}
        checked={c.want === want}
        onChange={(e) => {
          e.target.focus({ preventScroll: true }) // from a field: a phone's keyboard goes away
          c.choose(want)
          ignoreSecondTap() // the list opens or closes
        }}
      />
      {text}
      {more && <span className="muted">{more}</span>}
    </label>
  )
  return (
    <fieldset className="reach-choice" disabled={busy} ref={c.box}>
      <fieldset className="access-fieldset" role="radiogroup" aria-required="true">
        <legend>Boards it may use</legend>
        {option('all', limit ? 'Every board you can use' : 'Every board', limit ?? 'also ones made later')}
        {option('boards', 'Only some boards')}
        {/* a page limited to boards cannot give a project: the agent would get all of its boards */}
        {c.projects.length > 1 && !grant?.boards?.length && option('projects', 'Only some projects')}
      </fieldset>
      <div ref={list}>
        {c.want === 'boards' && <BoardPicker must saidInstead={manages ? 'It may also manage agents, and so reach every board, not only ticked ones.' : undefined} boards={c.boards} projects={c.projects} value={c.ticked.boards} find={c.find} onFind={c.setFind} had={NONE} inProjects={0} gone={busy ? null : c.gone /* the focus goes there, once it can */} onTick={c.tickBoard} />}
        {c.want === 'projects' && <ProjectPicker must projects={c.projects} value={c.ticked.projects} onTick={c.tickProject} />}
      </div>
    </fieldset>
  )
}

const NONE: string[] = []

/** Sending turns the buttons off, which loses the focus: back to the button once it is over. */
export function useBackToButton(busy: boolean) {
  const button = useRef<HTMLButtonElement>(null)
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !busy && document.activeElement === document.body) button.current?.focus({ preventScroll: true })
    was.current = busy
  }, [busy])
  return button
}

export const codeComplete = (code: string) => code.replace(/[\s-]/g, '').length === 8
export const CODE_MISSING = 'Type the code it shows, like ABCD-EFGH.'
