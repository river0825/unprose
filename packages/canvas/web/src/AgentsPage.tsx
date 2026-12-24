// Connected agents (docs/canvas.md "Remote agents"): the agents and browsers let in from elsewhere, the
// requests waiting, "Enter a code", and new access tokens (made only on a page on the canvas machine).
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ACCESS_CHANGED_EVENT, accessApi, shortUa, Unreachable, useAccess, type AccessRequestView, type AgentView, type AuditEntry, type Setup, type WhyNotManage } from './access'
import { api, type ProjectSummary } from './api'
import { navigate } from './BoardPage'
import { copyText } from './clipboard'
import { CopyBlocked } from './components/CopyBlocked'
import { focusField } from './focusField'
import { timeAgo } from './time'
import { doubtAbout, reachOf } from './allBoards'
import { AskAllBoards, useAskAllBoards } from './components/AskAllBoards'
import { BoardPicker, goneBoards, useBoards, type Boards, type GoneBoards } from './components/BoardPicker'
import { ProjectPicker } from './components/ProjectPicker'
import { CODE_MISSING, codeComplete, ReachChoice, useBackToButton, useReachChoice } from './components/ReachChoice'
import { RequestCard } from './components/RequestCard'
import { usePendingRequests } from './components/AccessCenter'
import { openReport } from './components/ReportIssue'
import './access.css'
import { handleOf } from '../../src/routing'
import { feedbackDraft } from '../../src/issueLink'

const HOW: Record<AgentView['via'], string> = { token: 'Token', oauth: 'OAuth', device: 'Device code', browser: 'Browser' }

/** Where to go on after a form closed: the button of an agent's row, brought back on the screen. */
interface GoTo {
  id: string
  button: 'access' | 'rename'
  /** read out once the focus is there */
  say?: string
}

const NEW_TOKEN = '#new-token'
const setHash = (hash: string) => history.replaceState(history.state, '', location.pathname + location.search + hash)

export function AgentsPage() {
  const me = useAccess()
  const [agents, setAgents] = useState<AgentView[] | null>(null)
  const [canManage, setCanManage] = useState(false)
  const [whyNot, setWhyNot] = useState<WhyNotManage | undefined>(undefined)
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const [justGranted, setJustGranted] = useState(false)
  const couldNot = useRef(false)
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [created, setCreated] = useState<{ agent: AgentView; token: string; setup: Setup } | null>(null)
  // the open result's token was copied; if not, everything that would lose it asks first (`leave`)
  const saved = useRef(false)
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null)
  const leave = (go: () => void) => (created && !saved.current ? setLeaving({ go }) : go())
  useEffect(() => {
    if (!created) return
    const warn = (e: BeforeUnloadEvent) => {
      if (!saved.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [created])
  const newToken = useRef<HTMLHeadingElement>(null)
  const live = usePendingRequests(me.canApprove)

  const boards = useBoards()
  const reloadBoards = boards.reload
  // the form is open only when asked for; `asked` counts, so asking again goes back to it
  const [formOpen, setFormOpen] = useState(() => location.hash === NEW_TOKEN)
  const [asked, setAsked] = useState(formOpen ? 1 : 0)
  const openForm = useCallback(() => {
    setHash(NEW_TOKEN)
    setFormOpen(true)
    setAsked((n) => n + 1)
  }, [])
  const closeForm = () => {
    setHash('')
    setFormOpen(false)
  }
  const newTokenLink = useRef<HTMLAnchorElement>(null)
  const listHead = useRef<HTMLHeadingElement>(null)
  // "Saved" or "New" on a row, until the next form opens
  const [mark, setMark] = useState<{ id: string; text: string } | null>(null)
  const [goTo, setGoTo] = useState<GoTo | null>(null)
  const [said, setSaid] = useState('')
  const [trying, setTrying] = useState(false)

  const load = useCallback((): Promise<boolean> => {
    return accessApi
      .agents()
      .then((r) => {
        setAgents(r.agents)
        // the right to manage arrived while this page was open (a manage-rights request was allowed)
        if (r.canManage && couldNot.current) setJustGranted(true)
        couldNot.current = !r.canManage
        setCanManage(r.canManage)
        setWhyNot(r.whyNotManage)
        setAudit(r.audit ?? [])
        setError(null)
        return true
      })
      .catch((e: Error) => (setError(e.message), false))
  }, [])
  const granted = useCallback(() => void load(), [load])
  const tryAgain = async () => {
    setTrying(true)
    const ok = await load()
    setTrying(false)
    if (ok) (newToken.current ?? listHead.current)?.focus() // the button is gone
  }
  useEffect(() => {
    document.title = 'Connected agents — Unprose canvas'
    void load()
    void reloadBoards() // their titles are in the table
    void api.listProjects().then(setProjects)
    const on = () => void load()
    window.addEventListener(ACCESS_CHANGED_EVENT, on)
    return () => window.removeEventListener(ACCESS_CHANGED_EVENT, on)
  }, [load, reloadBoards])

  const page = useRef<HTMLElement>(null)
  // asked for (or /agents#new-token opened directly or reloaded): start at its heading
  useLayoutEffect(() => {
    if (!asked || !page.current || !newToken.current) return
    // opened directly: no focus ring on a phone nobody has typed on (access.css); a key press brings it back
    if (asked === 1 && !page.current.hasAttribute('data-touched')) page.current.toggleAttribute('data-touched', matchMedia('(pointer: coarse)').matches)
    newToken.current.focus({ preventScroll: true })
    return holdInView(newToken.current, page.current, 'start')
  }, [asked])
  useEffect(() => {
    const on = () => location.hash === NEW_TOKEN && openForm()
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [openForm])
  // the result starts at the heading too, wherever the form was scrolled to while it was filled in
  useLayoutEffect(() => {
    if (created && page.current && newToken.current) return holdInView(newToken.current, page.current, 'start')
  }, [created])
  // the form in (or above) the list is gone by now: back to the agent it was about
  useLayoutEffect(() => {
    if (!goTo) return
    const row = page.current?.querySelector<HTMLElement>(`tr[data-agent="${CSS.escape(goTo.id)}"]`)
    const button = row?.querySelector<HTMLElement>(`[data-go="${goTo.button}"]`)
    if (row && button) {
      row.closest('.agents-table-wrap')!.scrollLeft = 0
      button.focus({ preventScroll: true })
    } else listHead.current?.focus()
    // an agent that connects now goes in above this row and would push it off the screen
    const letGo = row && button && holdInView(row.querySelector('td')!, page.current!, 'nearest')
    const timer = goTo.say && window.setTimeout(() => setSaid(goTo.say!), 200) // after the focus, or it is talked over
    return () => {
      if (letGo) letGo()
      if (timer) window.clearTimeout(timer)
    }
  }, [goTo])

  // the server socket sends every pending request when it opens, then each new one
  const requests: AccessRequestView[] = live
  const [gone, setGone] = useState<Set<string>>(new Set())
  // a new one goes below: the one being answered stays where it is
  const waiting = requests.filter((r) => !gone.has(r.id) && (r.via !== 'manage' || canManage)).reverse()

  const askNewToken = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    if (created) return setAsked((n) => n + 1)
    setMark(null)
    openForm()
  }
  const back = (to: GoTo, text?: string) => {
    setSaid('')
    setMark(text ? { id: to.id, text } : null)
    setGoTo(to)
  }
  const closeResult = () => {
    const { agent } = created!
    setCreated(null)
    back({ id: agent.id, button: 'access', say: `${agent.name} is in the list.` }, 'New')
  }
  const newTokenSection = (formOpen || created) && (
    <section className="agents-section" aria-labelledby="new-token">
      {/* tabIndex: the link in the page head moves the focus here */}
      <h2 id="new-token" tabIndex={-1} ref={newToken}>
        New token
      </h2>
      {/* the requests themselves are below the whole result; takes no height, so nothing moves when it appears */}
      {created && (
        <div className="waiting-below" role="status">
          {waiting.length > 0 && <a href="#waiting-h">{waiting.length} waiting to connect ↓</a>}
        </div>
      )}
      {created ? (
        <Created c={created} projects={projects} boards={boards} saved={saved} onClose={() => leave(closeResult)} />
      ) : canManage ? (
        <NewToken
          projects={projects}
          boards={boards}
          publicUrl={me.publicUrl}
          onCreated={(c) => {
            saved.current = false
            setCreated(c)
            closeForm()
            setAgents((l) => (l && !l.some((a) => a.id === c.agent.id) ? [c.agent, ...l] : l))
            void load()
          }}
          onCancel={() => {
            closeForm()
            newTokenLink.current?.focus()
          }}
        />
      ) : agents === null ? (
        !error && <p className="muted">Loading…</p>
      ) : (
        <p className="muted" aria-describedby="why-manage">
          Tokens are made on a page that may manage agents — see <a href="#why-manage">why this page cannot, and how to get the right</a>. From here you can approve agents that show you a code.
        </p>
      )}
    </section>
  )

  return (
    <main
      className="list-page agents-page"
      ref={page}
      onPointerDownCapture={(e) => e.currentTarget.toggleAttribute('data-touched', e.pointerType === 'touch')}
      onKeyDownCapture={(e) => e.currentTarget.removeAttribute('data-touched')}
    >
      <div className="list-head">
        <h1>Connected agents</h1>
        <a className="docs-link new-token-link" href={NEW_TOKEN} ref={newTokenLink} onClick={askNewToken}>
          New token
        </a>
        <a
          className="docs-link"
          href="/"
          onClick={(e) => {
            e.preventDefault()
            leave(() => navigate('/'))
          }}
        >
          Boards
        </a>
        <a className="docs-link" href="/docs/canvas#remote-agents"
          onClick={(e) => {
            if (!created || saved.current || e.metaKey || e.ctrlKey || e.shiftKey) return
            const { href } = e.currentTarget
            e.preventDefault()
            leave(() => location.assign(href))
          }}
        >
          Docs
        </a>
        {me.grant?.as === 'browser' && (
          <button
            type="button"
            className="ghost"
            onClick={() =>
              void accessApi.signOut().then(() => location.reload())
            }
          >
            Sign out
          </button>
        )}
      </div>
      <p className="sub">
        Agents on other machines and cloud agents (claude.ai, ChatGPT, cloud Codex) connect to <code className="mono">{me.publicUrl}/mcp</code>. Every change they make is signed with their name. Revoke one and it is out at once.
      </p>
      {/* above everything that can grow: an agent that connects meanwhile must not push Copy and Done away */}
      {newTokenSection}
      {error && (
        <div className="empty agents-error" role="alert">
          <p>{error}</p>
          <button type="button" disabled={trying} onClick={() => void tryAgain()}>
            Try again
          </button>
        </div>
      )}
      {agents !== null && !canManage && whyNot && <CannotManage why={whyNot} publicUrl={me.publicUrl} onGranted={granted} />}
      {justGranted && canManage && (
        <p className="access-ok manage-granted" role="status">
          Allowed: this browser may manage agents now. Change access and revoke below, or make a token with New token above.
        </p>
      )}

      <section className="agents-section" aria-labelledby="waiting-h">
        <h2 id="waiting-h">Waiting to connect</h2>
        {waiting.length ? (
          <div className="agents-requests">
            {waiting.map((r) => (
              <RequestCard key={r.id} request={r} oneClick={me.oneClick} onDone={() => setGone((s) => new Set(s).add(r.id))} />
            ))}
          </div>
        ) : (
          <p className="muted">Nobody is waiting. When an agent connects, its request shows up here and on every open page.</p>
        )}
        <EnterCode onDone={() => void load()} />
      </section>

      <section className="agents-section" aria-labelledby="list-h">
        <h2 id="list-h" tabIndex={-1} ref={listHead}>
          Agents and browsers
        </h2>
        {agents === null ? (
          !error && <p className="muted">Loading…</p>
        ) : agents.length === 0 ? (
          <p className="muted">
            None yet.{' '}
            {canManage ? (
              <>
                <a href={NEW_TOKEN} onClick={askNewToken}>
                  Make a token
                </a>
                , or connect
              </>
            ) : (
              'Connect'
            )}{' '}
            an agent to {me.publicUrl}/mcp and approve it.
          </p>
        ) : (
          <div className="agents-table-wrap">
            <table className="agents-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">How</th>
                  <th scope="col">Access</th>
                  <th scope="col">Created</th>
                  <th scope="col">Last used</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <AgentRow
                    key={a.id}
                    a={a}
                    canManage={canManage}
                    projects={projects}
                    boards={boards}
                    mark={mark?.id === a.id ? mark.text : undefined}
                    onChange={() => void load()}
                    onEdit={() => (setMark(null), setSaid(''))}
                    onSaved={(now) => {
                      setAgents((l) => l && l.map((x) => (x.id === now.id ? now : x)))
                      back({ id: now.id, button: 'access', say: `Saved. ${now.name}: ${accessText(now, projects, boards).replaceAll(' · ', ', ')}.` }, 'Saved')
                      void load()
                    }}
                    onBack={(button) => back({ id: a.id, button })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canManage && audit.length > 0 && <AuditSection audit={audit} />}

      {canManage && <FeedbackSection />}

      <p className="visually-hidden" role="status">
        {said}
      </p>
      {leaving && (
        <CloseUncopied
          onKeep={() => setLeaving(null)}
          onClose={() => {
            saved.current = true // decided: the browser does not ask again
            setLeaving(null)
            leaving.go()
          }}
        />
      )}
    </main>
  )
}

/**
 * Scroll to `target` and keep it there (`start`: at the top; `nearest`: anywhere on the screen) while the lists above
 * it load or grow, until the person does something (or 5 s). Returns the way to stop.
 */
function holdInView(target: HTMLElement, page: HTMLElement, block: ScrollLogicalPosition): () => void {
  const restoration = history.scrollRestoration
  history.scrollRestoration = 'manual' // a reload would put the old position back over this one
  const hold = () => target.scrollIntoView({ block, inline: 'nearest' })
  const sizes = new ResizeObserver(hold)
  const input = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const
  const stop = () => {
    history.scrollRestoration = restoration
    sizes.disconnect()
    window.clearTimeout(timer)
    for (const type of input) window.removeEventListener(type, stop, true)
  }
  const timer = window.setTimeout(stop, 5000)
  for (const type of input) window.addEventListener(type, stop, { capture: true, passive: true })
  sizes.observe(page)
  hold()
  return stop
}

/**
 * Keep an open form where it is on the screen when something comes in above it (a request, an agent), so that a tap
 * lands on what was there. Browsers that do this themselves are told not to (access.css), or it would be done twice.
 */
function useStayPut(form: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = form.current
    if (!el) return
    const inPage = () => el.getBoundingClientRect().top + window.scrollY
    let was = inPage()
    const sizes = new ResizeObserver(() => {
      const from = window.scrollY
      window.scrollBy(0, Math.round(inPage() - was))
      was += window.scrollY - from // Safari scrolls whole pixels: the rest is made up for next time, not added up
    })
    sizes.observe(el.closest('.agents-page')!)
    return () => sizes.disconnect()
  }, [form])
}

/**
 * What agents told the owner about Unprose itself (`unprose_feedback`), newest first. "File on GitHub" opens the
 * report dialog prefilled with the agent's words (and the tools it named) — never the board it happened on.
 */
function FeedbackSection() {
  const [items, setItems] = useState<Awaited<ReturnType<typeof accessApi.feedback>>['feedback'] | null>(null)
  useEffect(() => {
    accessApi.feedback().then((r) => setItems(r.feedback.slice().reverse())).catch(() => setItems([]))
  }, [])
  return (
    <section className="agents-section" aria-labelledby="feedback-h">
      <h2 id="feedback-h">Feedback from agents</h2>
      <p className="muted">
        What agents found hard or missing in Unprose (they send it with <span className="mono">unprose_feedback</span>). Kept on this machine only; <em>File on GitHub</em> turns one into a public issue you check and submit.
      </p>
      {items === null ? (
        <p className="muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="muted">Nothing yet.</p>
      ) : (
        <ul className="feedback-list">
          {items.slice(0, 50).map((f) => (
            <li key={f.id} className="feedback-item">
              <div className="feedback-meta">
                <span className="muted">
                  <strong>{f.by}</strong> · {timeAgo(f.at)}
                  {f.kind ? <> · {f.kind === 'bug' ? 'problem' : 'idea'}</> : null}
                  {f.board ? <> · board <span className="mono">{f.board}</span></> : null}
                  {f.about?.length ? <> · {f.about.join(', ')}</> : null}
                </span>
                <button type="button" className="ghost small feedback-file" aria-label={`File on GitHub: ${f.title || f.text.slice(0, 60)}`} onClick={() => openReport(feedbackDraft(f))}>
                  File on GitHub
                </button>
              </div>
              {f.title ? <div className="feedback-title">{f.title}</div> : null}
              <div>{f.text}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * Why this page cannot make, change or revoke tokens, and the two ways to get the right: open it on the canvas
 * machine (or through an SSH tunnel to it), or ask for manage rights for this browser with a pairing code that a
 * page which already manages agents approves.
 */
function CannotManage({ why, publicUrl, onGranted }: { why: WhyNotManage; publicUrl: string; onGranted: () => void }) {
  const port = why.port ?? 4400
  const myName = useAccess().grant?.name ?? 'this browser'
  const local = `http://localhost:${port}/agents`
  const [ask, setAsk] = useState<{ id: string; code: string; expiresAt: string } | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!ask) return
    let stop = false
    const tick = async () => {
      try {
        const r = await accessApi.pollManage(ask.id)
        if (stop) return
        if (r.status === 'approved') {
          setStatus('Allowed — this browser may manage agents now.')
          window.dispatchEvent(new Event(ACCESS_CHANGED_EVENT))
          onGranted()
          return
        }
        if (r.status !== 'pending') {
          setStatus(r.locked ? 'Locked after too many wrong codes. Ask again.' : r.status === 'denied' ? 'Denied.' : 'The request expired. Ask again.')
          setAsk(null)
          return
        }
      } catch {
        /* keep polling */
      }
      if (!stop) setTimeout(() => void tick(), 2000)
    }
    void tick()
    return () => {
      stop = true
    }
  }, [ask, onGranted])
  const request = async () => {
    setErr(null)
    setStatus(null)
    try {
      setAsk(await accessApi.requestManage())
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const reason =
    why.reason === 'remote' ? (
      <>
        You opened this page through <span className="mono">{publicUrl}</span>, not on the canvas machine, and this browser was not given the right to manage agents. You can approve agents that show you a code; making, changing and revoking tokens is kept to the canvas machine and the browsers it trusts, so someone who only reaches the tunnel cannot take over your agents.
      </>
    ) : why.reason === 'host' ? (
      <>
        This page runs on the canvas machine but was opened as <span className="mono">{location.host}</span>, not as localhost — managing agents needs the page opened as <span className="mono">{local}</span>.
      </>
    ) : why.reason === 'agent' ? (
      <>Agent tokens never manage agents.</>
    ) : (
      <>
        You opened this page from elsewhere without signing in this browser. Managing agents is kept to the canvas machine and the browsers it trusts.
      </>
    )
  return (
    <section className="manage-why" id="why-manage" aria-labelledby="why-manage-h">
      <h2 id="why-manage-h">Why can’t I change or revoke agents here?</h2>
      <p>{reason}</p>
      {why.reason !== 'agent' && (
        <>
          <p>To manage agents, either:</p>
          <ol>
            <li>
              <strong>Open it on the canvas machine</strong>: <span className="mono">{local}</span>
              {why.reason !== 'host' && (
                <>
                  {' '}
                  — or from your computer, forward the canvas port and open that address here: <code className="mono">ssh -L {port}:localhost:{port} &lt;canvas host&gt;</code>
                </>
              )}
            </li>
            {why.canRequest && (
              <li>
                <strong>Ask for manage rights for this browser</strong>: a page that already manages agents (or the canvas machine) approves it by typing a code.{' '}
                {!ask && (
                  <button type="button" className="small" onClick={() => void request()}>
                    Request manage rights
                  </button>
                )}
                {ask && (
                  <div className="manage-ask" role="status">
                    <div className="code-show mono" aria-label="Pairing code for manage rights">
                      {ask.code}
                    </div>
                    <p className="muted">
                      Open <strong>Connected agents</strong> on the canvas machine (<span className="mono">{local}</span>) or in a browser that already manages agents: the request “<strong>{myName} asks to manage agents</strong>” is there — type this code to allow it. It works once and expires in 10 minutes. Waiting…
                    </p>
                  </div>
                )}
              </li>
            )}
          </ol>
        </>
      )}
      {status && <p className={status.startsWith('Allowed') ? 'access-ok' : 'access-error'}>{status}</p>}
      {err && (
        <p className="access-error" role="alert">
          {err}
        </p>
      )}
    </section>
  )
}

/** The last changes to access: tokens made, access changed, revoked, manage rights given. */
function AuditSection({ audit }: { audit: AuditEntry[] }) {
  return (
    <section className="agents-section" aria-labelledby="audit-h">
      <h2 id="audit-h">Access log</h2>
      <ul className="feedback-list audit-list">
        {audit.slice(0, 20).map((l, i) => (
          <li key={`${l.at}-${i}`}>
            <span className="muted">{timeAgo(l.at)} · </span>
            <strong>{l.by}</strong> {l.what}
          </li>
        ))}
      </ul>
    </section>
  )
}

const isAboutBoards = (e: Error | null) => (e as { field?: string } | null)?.field === 'boards'

const same = (a: string[], z: string[]) => a.length === z.length && a.every((x) => z.includes(x))

const NONE: string[] = []

/** Sending turns the buttons off, which loses the focus: where to put it when that failed. */
function useRefocus(form: React.RefObject<HTMLFormElement | null>, busy: boolean, focusList: (list: 'boards') => void) {
  const to = useRef<'boards' | 'button' | null>(null)
  useEffect(() => {
    if (busy || !to.current) return
    if (to.current === 'boards') focusList('boards')
    else form.current?.querySelector<HTMLElement>('button[type="submit"]')?.focus({ preventScroll: true })
    to.current = null
  }, [form, busy, focusList])
  return to
}

/** The ticks of a form's projects and boards, and what was ticked or searched on the way (allBoards.ts). */
function useLimits(hadProjects: string[], hadBoards: string[]) {
  const [picked, setPicked] = useState(hadProjects)
  const [onlyBoards, setOnlyBoards] = useState(hadBoards)
  const [find, setFind] = useState('')
  const [ticked, setTicked] = useState({ boards: false, projects: false })
  const tick = (what: 'boards' | 'projects') => (id: string, on: boolean) => {
    if (on) setTicked((t) => ({ ...t, [what]: true }))
    // from what it is by then: two rows can be ticked before the page is drawn again
    ;(what === 'boards' ? setOnlyBoards : setPicked)((was) => (on ? [...was.filter((x) => x !== id), id] : was.filter((x) => x !== id)))
  }
  return {
    picked,
    onlyBoards,
    find,
    setFind,
    tickProject: tick('projects'),
    tickBoard: tick('boards'),
    choice: { boards: onlyBoards.length, projects: picked.length, find, hadBoards: hadBoards.length, hadProjects: hadProjects.length, tickedBoards: ticked.boards, tickedProjects: ticked.projects },
  }
}

/** Change an agent's access and its project / board limits in place. */
function AccessEditor({ a, projects, boards, onDone, onCancel }: { a: AgentView; projects: ProjectSummary[]; boards: Boards; onDone: (now: AgentView) => void; onCancel: () => void }) {
  const [scope, setScope] = useState<'read' | 'write'>(a.scope)
  const [hadProjects] = useState(a.projects ?? [])
  const [had] = useState(a.boards ?? [])
  const { picked, onlyBoards, find, setFind, tickProject, tickBoard, choice } = useLimits(hadProjects, had)
  const [gone, setGone] = useState<GoneBoards | null>(null)
  const [err, setErr] = useState<Error | null>(null)
  const [busy, setBusy] = useState(false)
  const [fromSearch, setFromSearch] = useState(false) // where it was pressed: errors are said there
  const form = useRef<HTMLFormElement>(null)
  const wide = useAskAllBoards(form)
  const save = async (search = false, allBoards = false) => {
    if (!allBoards && (busy || wide.asking || wide.settling())) return
    if (!allBoards && wide.ask(choice, () => void save(search, true))) return
    setFromSearch(search)
    setBusy(true)
    setErr(null)
    setGone(null)
    try {
      // only what was changed here: another page may have limited it since
      const limits = { ...(same(picked, hadProjects) ? {} : { projects: picked }), ...(same(onlyBoards, had) ? {} : { boards: onlyBoards }) }
      onDone((await accessApi.updateAccess(a.id, { scope, ...limits, ...(allBoards ? { allBoards: true } : {}) })).agent)
    } catch (e) {
      const g = isAboutBoards(e as Error) ? await goneBoards(boards, onlyBoards, had, 'Save access') : undefined
      if (g) setGone(g)
      else setErr(e as Error)
      if (!g && allBoards) refocus.current = search ? 'boards' : 'button'
    } finally {
      setBusy(false)
    }
  }
  const refocus = useRefocus(form, busy, wide.focusList)
  // the link that opened it is gone: go on from here
  useEffect(() => form.current?.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true }), [])
  useStayPut(form)
  const reach = reachOf(onlyBoards.length, picked.length)
  // projects it is limited to that this page does not list (another machine's) stay selectable
  const all = [...projects.map((p) => ({ id: p.id, name: p.name, boards: p.boards })), ...(a.projects ?? []).filter((id) => !projects.some((p) => p.id === id)).map((id) => ({ id, name: id, boards: undefined }))]
  return (
    <form
      ref={form}
      className="access-editor"
      aria-label={`Access of ${a.name}`}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <fieldset className="access-fieldset access-scope">
        <legend>Access</legend>
        <label>
          <input type="radio" name={`scope-${a.id}`} checked={scope === 'write'} onChange={() => setScope('write')} /> Read and draw
        </label>
        <label>
          <input type="radio" name={`scope-${a.id}`} checked={scope === 'read'} onChange={() => setScope('read')} /> Read only
        </label>
      </fieldset>
      {all.length > 0 && <ProjectPicker projects={all} value={picked} onTick={tickProject} />}
      <BoardPicker boards={boards} projects={projects} value={onlyBoards} find={find} onFind={setFind} had={had} inProjects={picked.length} gone={gone} action={{ label: 'Save access', busy, error: fromSearch ? err : null, press: () => void save(true) }} onTick={(id, on) => (tickBoard(id, on), setGone(null), setErr(null))} />
      <div className="access-card-actions">
        <button type="submit" className="primary small" disabled={busy}>
          Save access for {reach}
        </button>
        <button type="button" className="small" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {err && !fromSearch && (
        <p className="access-error" role="alert">
          {err.message}
        </p>
      )}
      <p className="muted">Takes effect on its next request; the change is written to the access log.</p>
      {wide.asking && <AskAllBoards form={form} asking={wide.asking} projects={picked.length} title={(what) => `Let ${a.name} use ${what}?`} button={`Save access for ${reach}`} onBack={wide.back} onGo={wide.go} />}
    </form>
  )
}

interface AgentRowProps {
  a: AgentView
  canManage: boolean
  projects: ProjectSummary[]
  boards: Boards
  /** "Saved" or "New", next to Change access */
  mark?: string
  onChange: () => void
  onEdit: () => void
  onSaved: (now: AgentView) => void
  /** a form of this row closed: back to the button that opened it */
  onBack: (button: GoTo['button']) => void
}

function AgentRow({ a, canManage, projects, boards, mark, onChange, onEdit, onSaved, onBack }: AgentRowProps) {
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(a.name)
  const stopRenaming = () => {
    setRenaming(false)
    onBack('rename')
  }
  const rename = async () => {
    const n = name.trim()
    if (!n || n === a.name) return stopRenaming()
    try {
      await accessApi.rename(a.id, n)
      stopRenaming()
      onChange()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const act = async (forget: boolean) => {
    if (!forget && !confirm(`Revoke ${a.name}? It loses access at once.`)) return
    try {
      await accessApi.revoke(a.id, forget)
      onChange()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const off = !canManage && !a.revokedAt
  return (
    <>
    <tr className={a.revokedAt ? 'revoked' : undefined} data-agent={a.id}>
      <td>
        {renaming ? (
          <form
            className="agent-rename"
            onSubmit={(e) => {
              e.preventDefault()
              void rename()
            }}
          >
            <label className="visually-hidden" htmlFor={`rename-${a.id}`}>
              New name for {a.name}
            </label>
            <input id={`rename-${a.id}`} value={name} autoFocus maxLength={60} placeholder="codex-b" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && stopRenaming()} />
            <button type="submit" className="small primary">
              Save
            </button>
          </form>
        ) : (
          <>
            <span className="agent-name">
              <strong>{a.name}</strong>
              {a.via !== 'browser' && <span className="mention-chip agent-handle" title="Mention it in a comment with this handle">@{a.handle ?? handleOf(a.name)}</span>}
            </span>
            {canManage && !a.revokedAt && (
              <button type="button" className="link agent-rename-btn" data-go="rename" onClick={() => (setName(a.name), setRenaming(true))} aria-label={`Rename ${a.name}`}>
                Rename
              </button>
            )}
          </>
        )}
        {a.revokedAt && <span className="badge-revoked"> revoked {timeAgo(a.revokedAt)}</span>}
        {a.manage && <span className="muted"> · manages agents</span>}
      </td>
      <td>
        {HOW[a.via]}
        {a.clientName && a.clientName !== a.name ? <span className="muted"> ({a.clientName})</span> : null}
      </td>
      <td>
        {a.scope === 'write' ? 'Read and draw' : 'Read only'}
        <br />
        <span className="muted">{limitsText(a, projects, boards)}</span>
        {canManage && !a.revokedAt && !editing && (
          <div className="agent-access">
            <button type="button" className="link" data-go="access" onClick={() => (onEdit(), setEditing(true))} aria-label={`Change access of ${a.name}`}>
              Change access
            </button>
            {/* its room is always kept; it is read out by the page's status line */}
            <span className="agent-mark" aria-hidden="true">
              {mark}
            </span>
          </div>
        )}
      </td>
      <td>
        {timeAgo(a.createdAt)}
        <br />
        <span className="muted">by {a.createdBy}</span>
      </td>
      <td>
        {a.lastUsedAt ? (
          <>
            {timeAgo(a.lastUsedAt)}
            <br />
            <span className="muted">
              {a.lastIp ? <span className="mono">{a.lastIp}</span> : null}
              {a.lastUserAgent ? ` · ${shortUa(a.lastUserAgent)}` : ''}
            </span>
          </>
        ) : (
          <span className="muted">never</span>
        )}
      </td>
      <td className="actions">
        {canManage &&
          (a.revokedAt ? (
            <button type="button" className="ghost small" onClick={() => void act(true)} aria-label={`Forget ${a.name}`}>
              Forget
            </button>
          ) : (
            <button type="button" className="small danger" onClick={() => void act(false)} aria-label={`Revoke ${a.name}`}>
              Revoke
            </button>
          ))}
        {off && (
          <span className="actions-off">
            <button type="button" className="small" disabled aria-describedby="why-manage" title="This page may not manage agents — see “Why can’t I change or revoke agents here?” above">
              Change access
            </button>
            <button type="button" className="small" disabled aria-describedby="why-manage" title="This page may not manage agents — see “Why can’t I change or revoke agents here?” above">
              Revoke
            </button>
            <a className="why-link" href="#why-manage">
              Why?
            </a>
          </span>
        )}
        {err && (
          <span className="access-error" role="alert">
            {err}
          </span>
        )}
      </td>
    </tr>
    {editing && (
      <tr className="access-edit-row">
        <td colSpan={6}>
          <AccessEditor a={a} projects={projects} boards={boards} onCancel={() => (setEditing(false), onBack('access'))} onDone={(now) => (setEditing(false), onSaved(now))} />
        </td>
      </tr>
    )}
    </>
  )
}

function EnterCode({ onDone }: { onDone: () => void }) {
  const me = useAccess()
  const readOnly = me.grant?.scope === 'read'
  const [code, setCode] = useState('')
  const [scope, setScope] = useState<'read' | 'write'>('write')
  const [msg, setMsg] = useState<{ ok: boolean; text: string; atCode?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const codeInput = useRef<HTMLInputElement>(null)
  const button = useBackToButton(busy)
  const reach = useReachChoice('Approve', () => setMsg(null))
  // Approved: the request card above and the board list go away and the page gets shorter, which would leave the
  // message far above the screen (Q1079). Bring it into view and keep it there while that happens.
  const said = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = said.current
    if (!msg?.ok || !el) return
    return holdInView(el, el.closest<HTMLElement>('.agents-page') ?? document.body, 'nearest')
  }, [msg])
  const submit = async () => {
    if (sending.current) return
    if (!codeComplete(code)) {
      setMsg({ ok: false, text: CODE_MISSING, atCode: true })
      return focusField(codeInput.current!)
    }
    const missing = reach.missing()
    if (missing) return setMsg({ ok: false, text: missing })
    sending.current = true
    setBusy(true)
    setMsg(null)
    try {
      const { via } = await accessApi.approveCode(code, readOnly ? 'read' : scope, reach.reach())
      setMsg({ ok: true, text: via === 'manage' ? 'Approved — that browser may manage agents now, and so reach every board.' : `Approved for ${reach.text} — it is connecting now.` })
      setCode('')
      reach.clear() // the next one is not to get what this one got
      onDone()
    } catch (e) {
      if (!(await reach.refused(e as Error))) setMsg({ ok: false, text: (e as Error).message })
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  return (
    <form
      className="enter-code"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <h3>Enter a code</h3>
      <p className="muted">For an agent that shows you a code: its OAuth page, a terminal agent, or a browser asking to sign in.</p>
      <div className="access-card-row">
        <label className="access-field">
          <span>Code</span>
          <input
            ref={codeInput}
            type="text"
            className="code-input mono"
            value={code}
            onChange={(e) => (setCode(e.target.value.toUpperCase()), setMsg(null))}
            placeholder="ABCD-EFGH"
            maxLength={11}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
          />
        </label>
        <label className="access-field">
          <span>Access</span>
          <select value={readOnly ? 'read' : scope} onChange={(e) => setScope(e.target.value as 'read' | 'write')} disabled={busy}>
            {!readOnly && <option value="write">Read and draw</option>}
            <option value="read">Read only</option>
          </select>
        </label>
      </div>
      {msg?.atCode && (
        <p className="access-error" role="alert">
          {msg.text}
        </p>
      )}
      <ReachChoice choice={reach} busy={busy} />
      {me.canManage && <p className="muted">A code that asks to manage agents reaches every board, whatever you choose.</p>}
      {msg && !msg.atCode && (
        <p className={msg.ok ? 'access-ok' : 'access-error'} role={msg.ok ? 'status' : 'alert'} ref={said}>
          {msg.text}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy} ref={button}>
        Approve{reach.text && ` for ${reach.text}`}
      </button>
    </form>
  )
}

function NewToken({ projects, boards, publicUrl, onCreated, onCancel }: { projects: ProjectSummary[]; boards: Boards; publicUrl: string; onCreated: (c: { agent: AgentView; token: string; setup: Setup }) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [scope, setScope] = useState<'read' | 'write'>('write')
  const { picked, onlyBoards, find, setFind, tickProject, tickBoard, choice } = useLimits(NONE, NONE)
  const [gone, setGone] = useState<GoneBoards | null>(null)
  const [url, setUrl] = useState(publicUrl)
  const [err, setErr] = useState<Error | null>(null)
  const [busy, setBusy] = useState(false)
  const more = useRef<HTMLDetailsElement>(null)
  // Zhuyin symbols in a name are a word not chosen yet: asked about once. (The order in which a phone ends the typing
  // and presses the button is not to be relied on, so the name itself is looked at.)
  const askedAbout = useRef('')
  const [fromSearch, setFromSearch] = useState(false) // where it was pressed: errors are said there
  const form = useRef<HTMLFormElement>(null)
  const wide = useAskAllBoards(form)
  const refocus = useRefocus(form, busy, wide.focusList)
  const submit = async (search = false, sure = false) => {
    if (!sure && (busy || wide.asking || wide.settling())) return
    setFromSearch(search)
    if (/[\u3105-\u312f]/.test(name) && askedAbout.current !== name.trim()) {
      askedAbout.current = name.trim()
      return setErr(new Error(`“${name.trim()}” still has Zhuyin symbols in it. Check the name, then press Make token again.`))
    }
    if (!sure && wide.ask(choice, () => void submit(search, true))) return
    // nothing ticked, and either nothing was touched or it was asked about. Not read off the ticks alone: they can be lost
    const allBoards = !onlyBoards.length && (sure || !doubtAbout(choice))
    setBusy(true)
    setErr(null)
    setGone(null)
    try {
      onCreated(await accessApi.create({ name: name.trim() || 'agent', scope, ...(picked.length ? { projects: picked } : {}), boards: onlyBoards, ...(allBoards ? { allBoards } : {}), publicUrl: url.trim() || undefined }))
    } catch (e) {
      const g = isAboutBoards(e as Error) ? await goneBoards(boards, onlyBoards, [], 'Make token') : undefined
      if (g) {
        if (more.current) more.current.open = true // before the board takes the focus
        return setGone(g)
      }
      // no answer is not "nothing made": the canvas may have stopped after making it
      setErr(e instanceof Unreachable ? new Error(`${e.message} If a new agent shows up in the list below, revoke it: its token was never shown.`) : (e as Error))
      if (sure) refocus.current = search ? 'boards' : 'button'
    } finally {
      setBusy(false)
    }
  }
  const limitedTo = [
    picked.length ? projects.filter((p) => picked.includes(p.id)).map((p) => p.name).join(', ') : '',
    onlyBoards.length ? `only ${onlyBoards.length} ${onlyBoards.length === 1 ? 'board' : 'boards'}` : '',
  ].filter(Boolean)
  return (
    <form
      ref={form}
      className="new-token"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <fieldset className="access-fieldset access-scope">
        <legend>Access</legend>
        <label>
          <input type="radio" name="scope" checked={scope === 'write'} onChange={() => setScope('write')} /> Read and draw
        </label>
        <label>
          <input type="radio" name="scope" checked={scope === 'read'} onChange={() => setScope('read')} /> Read only
        </label>
      </fieldset>
      <details className="new-token-more" ref={more}>
        <summary>
          <strong>More options</strong>{' '}
          <span className="muted">
            {limitedTo.join(' · ') || 'all projects and boards'} · {url.trim() || publicUrl}
          </span>
        </summary>
        <label className="access-field">
          <span>Canvas address agents use</span>
          <input className="mono" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://canvas.example.com" />
        </label>
        {projects.length > 0 && <ProjectPicker projects={projects} value={picked} onTick={tickProject} />}
        <BoardPicker boards={boards} projects={projects} value={onlyBoards} find={find} onFind={setFind} had={NONE} inProjects={picked.length} gone={gone} action={{ label: 'Make token', busy, error: fromSearch ? err : null, press: () => void submit(true) }} onTick={(id, on) => (tickBoard(id, on), setGone(null), setErr(null))} />
      </details>
      {/* last, right above the button: a phone's keyboard then leaves both in view */}
      <div className="access-field">
        <div className="new-token-name-line">
          <label className="new-token-name" htmlFor="new-token-name">
            Name
          </label>
          <span id="new-token-name-hint">Optional. Shown on every change it makes.</span>
        </div>
        <input id="new-token-name" aria-describedby="new-token-name-hint" value={name} onChange={(e) => setName(e.target.value)} placeholder="codex-laptop" maxLength={60} />
      </div>
      {err && !fromSearch && (
        <p className="access-error" role="alert">
          {err.message}
        </p>
      )}
      <div className="new-token-actions">
        <button type="submit" className="primary" disabled={busy}>
          Make token for {reachOf(onlyBoards.length, picked.length)}
        </button>
        {/* not while sending: the token is shown only once, here */}
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {wide.asking && <AskAllBoards form={form} asking={wide.asking} projects={picked.length} title={(what) => `Make a token for ${what}?`} button={`Make token for ${reachOf(0, picked.length)}`} onBack={wide.back} onGo={wide.go} />}
    </form>
  )
}

/** `note` is said next to the text, never copied with it. */
function Copyable({ label, text, note, onCopied }: { label: string; text: string; note?: string; onCopied: (text: string) => void }) {
  const [copied, setCopied] = useState(false)
  const [refused, setRefused] = useState(0)
  const box = useRef<HTMLPreElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    const ok = await copyText(text)
    window.clearTimeout(timer.current)
    setCopied(ok)
    // a refusal stays on the page: a token is shown only once, so the person must not miss it
    setRefused((n) => (ok ? 0 : n + 1))
    if (!ok) return
    onCopied(text)
    timer.current = window.setTimeout(() => setCopied(false), 3000)
  }
  return (
    <div className="copyable">
      <div className="copyable-head">
        <span>{label}</span>
        <button
          type="button"
          className="small"
          aria-label={`Copy ${label}`}
          onClick={() => void copy()}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {note && <p className="copyable-note">{note}</p>}
      <pre className="mono" ref={box}>
        {text}
      </pre>
      {refused > 0 && <CopyBlocked key={refused} target={box} />}
    </div>
  )
}

/** "project shop-floor · board Checkout flow": what the canvas wrote down, by name; an id where the name is not known. */
function limitsText(a: AgentView, projects: ProjectSummary[], boards: Boards): string {
  const some = (one: string, names: string[]) => {
    if (!names.length) return []
    const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ')
    return [`${one}${names.length > 1 ? 's' : ''} ${list}`]
  }
  const limits = [...some('project', (a.projects ?? []).map((id) => projects.find((p) => p.id === id)?.name ?? id)), ...some('board', (a.boards ?? []).map((id) => boards.title(id) || id))]
  return limits.join(' · ') || 'all projects and boards'
}

const accessText = (a: AgentView, projects: ProjectSummary[], boards: Boards) => `${a.scope === 'read' ? 'read only' : 'read and draw'} · ${limitsText(a, projects, boards)}`

function Created({ c, projects, boards, saved, onClose }: { c: { agent: AgentView; token: string; setup: Setup }; projects: ProjectSummary[]; boards: Boards; saved: { current: boolean }; onClose: () => void }) {
  // "Make token" went away with its form: carry on from the line about the new token, not from the top of the page
  const head = useRef<HTMLParagraphElement>(null)
  useEffect(() => head.current?.focus({ preventScroll: true }), [])
  // copied with a button, or selected and copied by hand; the claude.ai box has no token in it
  const copied = (text: string) => {
    if (text.includes(c.token)) saved.current = true
  }
  return (
    <div className="created" onCopy={() => copied(String(window.getSelection()))}>
      <div className="created-head">
        <p className="created-warn" tabIndex={-1} ref={head}>
          <strong>Token for {c.agent.name}</strong> — {accessText(c.agent, projects, boards)}. Copy it now: it is not shown again (only its fingerprint is kept).
        </p>
        <button type="button" onClick={onClose}>
          Done
        </button>
      </div>
      <Copyable label="Token" text={c.token} onCopied={copied} />
      <Copyable label="Claude Code" text={c.setup.claudeCode} onCopied={copied} />
      <Copyable label="Codex (~/.codex/config.toml)" text={c.setup.codex} onCopied={copied} />
      <Copyable
        label="claude.ai connector (OAuth, no token)"
        text={c.setup.claudeAi}
        onCopied={copied}
        note="In claude.ai, open Settings → Connectors → Add custom connector and paste this address. It needs no token: you approve it on the canvas."
      />
      <Copyable label="Any agent, stdio MCP server" text={c.setup.stdio} onCopied={copied} />
      <Copyable label="MCP JSON config" text={c.setup.json} onCopied={copied} />
      <button type="button" onClick={onClose}>
        Done
      </button>
    </div>
  )
}

/** Done was pressed and the token was not copied: it would be gone. */
function CloseUncopied({ onKeep, onClose }: { onKeep: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const uid = useId()
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    dialog.current?.showModal()
    // Safari does not focus a clicked button: then back to the result's first line
    return () => (opener && opener !== document.body ? opener : document.querySelector<HTMLElement>('.created-warn'))?.focus({ preventScroll: true })
  }, [])
  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      className="close-uncopied"
      aria-labelledby={`${uid}-t`}
      aria-describedby={`${uid}-d`}
      onCancel={(e) => {
        e.preventDefault()
        onKeep()
      }}
    >
      <h2 id={`${uid}-t`}>Close without copying the token?</h2>
      <p id={`${uid}-d`}>It is not shown again. Without it you would have to make a new one.</p>
      <div className="close-uncopied-actions">
        <button type="button" className="primary" onClick={onKeep}>
          Keep it open
        </button>
        <button type="button" onClick={onClose}>
          Close anyway
        </button>
      </div>
    </dialog>
  )
}
