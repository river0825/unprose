// Which boards an agent is limited to, ticked from the canvas's list (docs/canvas.md "Remote agents").
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { reachOf } from '../allBoards'
import { api, asArray, type BoardSummary, type ProjectSummary } from '../api'

export interface Boards {
  /** null: not loaded yet. Latest first; a reload keeps the order and adds new boards at the end. */
  list: BoardSummary[] | null
  failed: boolean
  /** The boards there are now, or null when the canvas did not answer. */
  reload: () => Promise<BoardSummary[] | null>
  /** The title of a board seen since the page opened, also one deleted since. */
  title: (id: string) => string | undefined
}

export function useBoards(): Boards {
  const [list, setList] = useState<BoardSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  const titles = useRef(new Map<string, string>())
  const reload = useCallback(async () => {
    try {
      const now = asArray(await api.listBoards(), 'boards').sort((a, z) => (z.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
      for (const b of now) titles.current.set(b.id, b.title)
      setList((was) => {
        const kept = (was ?? []).flatMap((b) => now.find((n) => n.id === b.id) ?? [])
        return [...kept, ...now.filter((n) => !kept.includes(n))]
      })
      setFailed(false)
      return now
    } catch {
      setFailed(true)
      return null
    }
  }, [])
  const title = useCallback((id: string) => titles.current.get(id), [])
  return { list, failed, reload, title }
}

/** Ticked boards the canvas no longer has. */
export interface GoneBoards {
  ids: string[]
  message: string
}

/**
 * The canvas refused the limit: which of the ticked boards are gone (deleted while the form was open). Undefined when
 * that is not what was wrong, or the canvas does not say.
 */
export async function goneBoards(boards: Boards, picked: string[], had: string[], button: string): Promise<GoneBoards | undefined> {
  const now = await boards.reload()
  const ids = now ? picked.filter((id) => !had.includes(id) && !now.some((b) => b.id === id)) : []
  if (!ids.length) return undefined
  const names = ids.map((id) => `“${boards.title(id) || id}”`)
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
  return { ids, message: `${all} ${ids.length > 1 ? 'were' : 'was'} just deleted. Untick ${ids.length > 1 ? 'them' : 'it'}, then press ${button} again.` }
}

const FIND_FROM = 9

/** The form's own button, also offered over the search while a phone's keyboard covers the one at the end of the form. */
export interface PickerAction {
  /** "Make token": what the form's button says */
  label: string
  busy: boolean
  /** what went wrong when it was pressed here: said in the list, as the end of the form is under the keyboard */
  error: Error | null
  press: () => void
}

interface BoardPickerProps {
  boards: Boards
  projects: ProjectSummary[]
  value: string[]
  /** the words in the search */
  find: string
  onFind: (find: string) => void
  had: string[]
  /** how many projects are ticked in the same form */
  inProjects: number
  gone: GoneBoards | null
  /** not when `must`: the button of those forms is in view above the keyboard */
  action?: PickerAction
  /** one has to be ticked: none is not "all" here */
  must?: boolean
  /** what the ticks come to, when it is not what they say */
  saidInstead?: string
  onTick: (id: string, on: boolean) => void
}

export function BoardPicker({ boards, projects, value, find, onFind, had, inProjects, gone, action, must, saidInstead, onTick }: BoardPickerProps) {
  const [typing, setTyping] = useState(false) // changed since the search got the focus
  const [trying, setTrying] = useState(false)
  // ticked when the form opened: first, and in the list for as long as it is open, so that unticking can be undone
  const [first] = useState(value)
  const [ticked, setTicked] = useState<string[]>([])
  const box = useRef<HTMLDivElement>(null)
  const uid = useId()
  const { reload } = boards
  useEffect(() => void reload(), [reload])
  useEffect(() => {
    if (action?.error && box.current) box.current.scrollTop = 0
  }, [action?.error])
  const checkbox = (id: string) => box.current?.querySelector<HTMLInputElement>(`input[value="${CSS.escape(id)}"]`)
  useEffect(() => {
    if (!gone) return
    onFind('')
  }, [gone])
  useEffect(() => {
    if (gone && !find) checkbox(gone.ids[0])?.focus()
  }, [gone, find])

  const projectOf = (b: BoardSummary) => projects.find((p) => p.id === (b.project ?? 'personal'))?.name ?? (b.project && b.project !== 'personal' ? b.project : 'Personal')
  const list = boards.list ?? []
  const manyProjects = new Set(list.map(projectOf)).size > 1
  const rows = [...new Set([...first, ...had, ...list.map((b) => b.id), ...ticked, ...value])].map((id) => {
    const b = list.find((x) => x.id === id)
    if (!b) return { id, title: boards.title(id) || id, note: '(deleted, or not visible to you)', showId: false }
    const twin = list.some((x) => x !== b && x.title === b.title && projectOf(x) === projectOf(b))
    return { id, title: b.title.trim() || 'Untitled', note: manyProjects ? projectOf(b) : '', showId: twin || !b.title.trim() }
  })
  const searchable = rows.length >= FIND_FROM && boards.list !== null
  // Zhuyin at the end is a word not chosen yet: matched without it, or the list would be empty while it is typed
  const q = find.replace(/[\u3105-\u312f\u02ca\u02c7\u02cb\u02d9\s]+$/, '').trim().toLowerCase()
  // a pasted address has the id in it; ids are mostly not shown, so a few letters do not look in them
  const shown = q ? rows.filter((r) => [r.title, r.note].some((s) => s.toLowerCase().includes(q)) || (q.startsWith('b_') && r.id.toLowerCase().startsWith(q)) || q.includes(r.id.toLowerCase())) : rows
  const hidden = value.filter((id) => !shown.some((r) => r.id === id)).length
  const count = (n: number) => `${n} ${n === 1 ? 'board' : 'boards'}`
  // what the button would do now, as the line that says it is under the keyboard as well
  const reach = reachOf(value.length, inProjects)
  const said = !value.length
    ? must
      ? 'None ticked yet.'
      : `None ticked: it can use every board${inProjects ? ' in the ticked projects' : ''}.`
    : `${count(value.length)} ticked: it can use only ${value.length === 1 ? 'this one' : 'these'}${inProjects ? ', not the rest of the ticked projects' : ''}.${hidden ? ` ${hidden} ${hidden === 1 ? 'is' : 'are'} hidden by the search.` : ''}`
  const tryAgain = async () => {
    setTrying(true)
    await reload()
    setTrying(false)
  }

  return (
    <fieldset className="access-fieldset board-picker" aria-describedby={gone ? `${uid}-gone` : undefined}>
      <legend>{must ? 'Boards' : 'Boards (none ticked = all)'}</legend>
      {gone && (
        <p className="access-error" role="alert" id={`${uid}-gone`}>
          {gone.message}
        </p>
      )}
      {/* the list directly under the field, and as high with one match as with all: Safari takes taps just above a phone's
          keyboard for its own bar, and a list that shrinks would pull the button under it into that strip */}
      {searchable && (
        <div className="access-field">
          <label htmlFor={`${uid}-find`}>Find a board</label>
          <input
            id={`${uid}-find`}
            type="text"
            enterKeyHint="done"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="Title, project or address"
            value={find}
            onChange={(e) => (onFind(e.target.value), setTyping(true))}
            onBlur={() => setTyping(false)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault() // never sends the form
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              if (shown.length) checkbox(shown[0].id)?.focus() // also puts a phone's keyboard away
            }}
          />
          {/* Seen on touch while the search has the focus (access.css), and only after a change: on the focus alone Safari
              moves the page, and the second tap of a double tap on the field would land on this. Not a submit button: it
              would become the one that Enter presses in the form's other fields. Not in the Tab order: the form's own is. */}
          {action && find.trim() && typing && (
            <button
              type="button"
              className="primary small board-picker-go"
              tabIndex={-1}
              disabled={action.busy}
              onMouseDown={(e) => e.preventDefault()} // the search keeps the focus, or this would be gone before the click
              onClick={action.press}
            >
              {action.label} for {reach}
            </button>
          )}
        </div>
      )}
      <div className={`board-picker-list${searchable ? ' searchable' : ''}`} ref={box}>
        {action?.error && (
          <p className="access-error" role="alert">
            {action.error.message}
          </p>
        )}
        {boards.list ? (
          <>
            {shown.map((r) => (
              <label key={r.id}>
                <input
                  type="checkbox"
                  value={r.id}
                  checked={value.includes(r.id)}
                  onChange={(e) => {
                    e.target.focus({ preventScroll: true }) // from the search: a phone's keyboard goes away. Safari does not do it itself
                    if (e.target.checked) setTicked((t) => [...t, r.id])
                    onTick(r.id, e.target.checked)
                  }}
                />
                <span>
                  {r.title}
                  {r.note && <span className="muted"> {r.note}</span>}
                  {r.showId && <span className="muted mono"> {r.id}</span>}
                </span>
              </label>
            ))}
            {!rows.length && <p className="muted">No boards yet.</p>}
            {rows.length > 0 && !shown.length && <p className="muted">No board matches “{find.trim()}”.</p>}
          </>
        ) : boards.failed ? (
          <>
            <p>
              Could not load the boards.{had.length ? ` The limit stays as it is: ${count(had.length)}.` : ''}
            </p>
            <button type="button" className="small" disabled={trying} onClick={() => void tryAgain()}>
              Try again
            </button>
          </>
        ) : (
          <p className="muted">Loading boards…</p>
        )}
      </div>
      <p className="board-picker-said muted" role="status">
        {boards.list && (saidInstead ?? said)}
      </p>
    </fieldset>
  )
}
