// Connected agents (docs/canvas.md "Remote agents"): the agents and browsers let in from elsewhere, the
// requests waiting, "Enter a code", and new access tokens (made only on a page on the canvas machine).
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ACCESS_CHANGED_EVENT, accessApi, shortUa, Unreachable, useAccess, type AccessRequestView, type AgentView, type AuditEntry, type Setup, type WhyNotManage } from './access'
import { api, type ProjectSummary } from './api'
import { navigate } from './BoardPage'
import { copyText } from './clipboard'
import { CopyBlocked } from './components/CopyBlocked'
import { timeAgo } from './time'
import { RequestCard } from './components/RequestCard'
import { usePendingRequests } from './components/AccessCenter'
import { openReport } from './components/ReportIssue'
import './access.css'
import { handleOf } from '../../src/routing'
import { feedbackDraft } from '../../src/issueLink'

const HOW: Record<AgentView['via'], string> = { token: 'Token', oauth: 'OAuth', device: 'Device code', browser: 'Browser' }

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

  const load = useCallback(() => {
    accessApi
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
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  const granted = useCallback(() => load(), [load])
  useEffect(() => {
    document.title = 'Connected agents — Unprose canvas'
    load()
    void api.listProjects().then(setProjects)
    const on = () => load()
    window.addEventListener(ACCESS_CHANGED_EVENT, on)
    return () => window.removeEventListener(ACCESS_CHANGED_EVENT, on)
  }, [load])

  const page = useRef<HTMLElement>(null)
  // /agents#new-token opened directly or reloaded: the heading is not there yet when the browser looks for it
  useLayoutEffect(() => {
    if (location.hash !== '#new-token' || !page.current || !newToken.current) return
    // no focus ring on a phone nobody has typed on (access.css); a key press brings it back
    page.current.toggleAttribute('data-touched', matchMedia('(pointer: coarse)').matches)
    newToken.current.focus({ preventScroll: true })
    return holdAtTop(newToken.current, page.current)
  }, [])
  // the result starts at the heading, wherever the form was scrolled to while it was filled in; so does the form after
  const hadResult = useRef(false)
  useLayoutEffect(() => {
    if (!page.current || !newToken.current || (!created && !hadResult.current)) return
    hadResult.current = !!created
    if (!created) newToken.current.focus({ preventScroll: true })
    return holdAtTop(newToken.current, page.current)
  }, [created])

  // the server socket sends every pending request when it opens, then each new one
  const requests: AccessRequestView[] = live
  const [gone, setGone] = useState<Set<string>>(new Set())
  const waiting = requests.filter((r) => !gone.has(r.id) && (r.via !== 'manage' || canManage))

  const newTokenSection = (
    <section key="new-token" className="agents-section" aria-labelledby="new-token">
      {/* tabIndex: the link in the page head and "Done" move the focus here */}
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
        <Created c={created} projects={projects} saved={saved} onClose={() => leave(() => setCreated(null))} />
      ) : canManage ? (
        <NewToken projects={projects} publicUrl={me.publicUrl} onCreated={(c) => ((saved.current = false), setCreated(c), load())} />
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
        <a className="docs-link" href="#new-token">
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
      {created && newTokenSection}
      {error && (
        <div className="empty" role="alert">
          {error}
        </div>
      )}
      {agents !== null && !canManage && whyNot && <CannotManage why={whyNot} publicUrl={me.publicUrl} onGranted={granted} />}
      {justGranted && canManage && (
        <p className="access-ok manage-granted" role="status">
          Allowed — this browser may manage agents now: change access, revoke and make tokens below.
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
        <EnterCode onDone={load} />
      </section>

      <section className="agents-section" aria-labelledby="list-h">
        <h2 id="list-h">Agents and browsers</h2>
        {agents === null ? (
          !error && <p className="muted">Loading…</p>
        ) : agents.length === 0 ? (
          <p className="muted">None yet. Make a token below, or connect an agent to {me.publicUrl}/mcp and approve it.</p>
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
                  <AgentRow key={a.id} a={a} canManage={canManage} projects={projects} onChange={load} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canManage && audit.length > 0 && <AuditSection audit={audit} />}

      {canManage && <FeedbackSection />}

      {!created && newTokenSection}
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
 * Scroll to `heading` and keep it at the top while the lists above it load or grow, until the person does something
 * (or 5 s). Returns the way to stop.
 */
function holdAtTop(heading: HTMLElement, page: HTMLElement): () => void {
  const restoration = history.scrollRestoration
  history.scrollRestoration = 'manual' // a reload would put the old position back over this one
  const hold = () => heading.scrollIntoView({ block: 'start' })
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

const boardIds = (text: string) => text.split(/[\s,]+/).filter(Boolean)

/** The ids of the boards an agent is limited to. What the canvas says is wrong with them is said here, and focused. */
function BoardsField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error: Error | null }) {
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()
  useEffect(() => {
    if (error) input.current?.focus()
  }, [error])
  return (
    <label className="access-field">
      <span>{label}</span>
      {error && (
        <span className="access-error" role="alert" id={errorId}>
          {error.message}
        </span>
      )}
      <input className="mono" ref={input} value={value} onChange={(e) => onChange(e.target.value)} placeholder="b_… b_…" aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
    </label>
  )
}

const isAboutBoards = (e: Error | null) => (e as { field?: string } | null)?.field === 'boards'

/** Change an agent's access and its project / board limits in place. */
function AccessEditor({ a, projects, onDone, onCancel }: { a: AgentView; projects: ProjectSummary[]; onDone: () => void; onCancel: () => void }) {
  const [scope, setScope] = useState<'read' | 'write'>(a.scope)
  const [picked, setPicked] = useState<string[]>(a.projects ?? [])
  const [boards, setBoards] = useState((a.boards ?? []).join(' '))
  const [err, setErr] = useState<Error | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await accessApi.updateAccess(a.id, { scope, projects: picked, boards: boardIds(boards) })
      onDone()
    } catch (e) {
      setErr(e as Error)
    } finally {
      setBusy(false)
    }
  }
  const form = useRef<HTMLFormElement>(null)
  // the link that opened it is gone: go on from here (not on the boards field: no keyboard on a phone)
  useEffect(() => form.current?.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true }), [])
  // projects it is limited to that this page does not list (another machine's) stay selectable
  const all = [...projects.map((p) => ({ id: p.id, name: p.name })), ...(a.projects ?? []).filter((id) => !projects.some((p) => p.id === id)).map((id) => ({ id, name: id }))]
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
      {all.length > 0 && (
        <fieldset className="access-fieldset">
          <legend>Projects (none ticked = all)</legend>
          {all.map((p) => (
            <label key={p.id}>
              <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} /> {p.name}
            </label>
          ))}
        </fieldset>
      )}
      <BoardsField label="Only these boards (ids, empty = all)" value={boards} onChange={(v) => (setBoards(v), setErr(null))} error={isAboutBoards(err) ? err : null} />
      {/* Save directly under the field: a phone puts the field in the middle above its keyboard, and Safari takes taps
          just above the keyboard for its address bar. So nothing goes in between, neither the note nor the error. */}
      <div className="access-card-actions">
        <button type="submit" className="primary small" disabled={busy}>
          Save access
        </button>
        <button type="button" className="small" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {err && !isAboutBoards(err) && (
        <p className="access-error" role="alert">
          {err.message}
        </p>
      )}
      <p className="muted">Takes effect on its next request; the change is written to the access log.</p>
    </form>
  )
}

function AgentRow({ a, canManage, projects, onChange }: { a: AgentView; canManage: boolean; projects: ProjectSummary[]; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(a.name)
  const rename = async () => {
    const n = name.trim()
    if (!n || n === a.name) return setRenaming(false)
    try {
      await accessApi.rename(a.id, n)
      setRenaming(false)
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
  const limits = [a.projects?.length ? `projects: ${a.projects.join(', ')}` : '', a.boards?.length ? `boards: ${a.boards.join(', ')}` : ''].filter(Boolean).join('; ')
  const off = !canManage && !a.revokedAt
  return (
    <>
    <tr className={a.revokedAt ? 'revoked' : undefined}>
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
            <input id={`rename-${a.id}`} value={name} autoFocus maxLength={60} placeholder="codex-b" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)} />
            <button type="submit" className="small primary">
              Save
            </button>
          </form>
        ) : (
          <>
            <strong>{a.name}</strong>
            {a.via !== 'browser' && <span className="mention-chip agent-handle" title="Mention it in a comment with this handle">@{a.handle ?? handleOf(a.name)}</span>}
            {canManage && !a.revokedAt && (
              <button type="button" className="link agent-rename-btn" onClick={() => (setName(a.name), setRenaming(true))} aria-label={`Rename ${a.name}`}>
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
        <span className="muted">{limits || 'all projects'}</span>
        {canManage && !a.revokedAt && !editing && (
          <>
            <br />
            <button type="button" className="link" onClick={() => setEditing(true)} aria-label={`Change access of ${a.name}`}>
              Change access
            </button>
          </>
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
          <AccessEditor a={a} projects={projects} onCancel={() => setEditing(false)} onDone={() => (setEditing(false), onChange())} />
        </td>
      </tr>
    )}
    </>
  )
}

function EnterCode({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const [scope, setScope] = useState<'read' | 'write'>('write')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await accessApi.approveCode(code, scope)
      setMsg({ ok: true, text: 'Approved — it is connecting now.' })
      setCode('')
      onDone()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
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
          <input className="code-input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD-EFGH" maxLength={11} autoComplete="off" spellCheck={false} />
        </label>
        <label className="access-field">
          <span>Access</span>
          <select value={scope} onChange={(e) => setScope(e.target.value as 'read' | 'write')}>
            <option value="write">Read and draw</option>
            <option value="read">Read only</option>
          </select>
        </label>
        <button type="submit" className="primary" disabled={busy || code.replace(/[\s-]/g, '').length !== 8}>
          Approve
        </button>
      </div>
      {msg && (
        <p className={msg.ok ? 'access-ok' : 'access-error'} role={msg.ok ? 'status' : 'alert'}>
          {msg.text}
        </p>
      )}
    </form>
  )
}

function NewToken({ projects, publicUrl, onCreated }: { projects: ProjectSummary[]; publicUrl: string; onCreated: (c: { agent: AgentView; token: string; setup: Setup }) => void }) {
  const [name, setName] = useState('')
  const [scope, setScope] = useState<'read' | 'write'>('write')
  const [picked, setPicked] = useState<string[]>([])
  const [boards, setBoards] = useState('')
  const [url, setUrl] = useState(publicUrl)
  const [err, setErr] = useState<Error | null>(null)
  const [busy, setBusy] = useState(false)
  const more = useRef<HTMLDetailsElement>(null)
  // Zhuyin symbols in a name are a word not chosen yet: asked about once. (The order in which a phone ends the typing
  // and presses the button is not to be relied on, so the name itself is looked at.)
  const askedAbout = useRef('')
  const submit = async () => {
    if (/[\u3105-\u312f]/.test(name) && askedAbout.current !== name.trim()) {
      askedAbout.current = name.trim()
      return setErr(new Error(`“${name.trim()}” still has Zhuyin symbols in it. Check the name, then press Make token again.`))
    }
    setBusy(true)
    setErr(null)
    try {
      onCreated(await accessApi.create({ name: name.trim() || 'agent', scope, ...(picked.length ? { projects: picked } : {}), ...(onlyBoards.length ? { boards: onlyBoards } : {}), publicUrl: url.trim() || undefined }))
    } catch (e) {
      // no answer is not "nothing made": the canvas may have stopped after making it
      setErr(e instanceof Unreachable ? new Error(`${e.message} If a new agent shows up in the list above, revoke it: its token was never shown.`) : (e as Error))
      if (isAboutBoards(e as Error) && more.current) more.current.open = true // before the field takes the focus
    } finally {
      setBusy(false)
    }
  }
  const onlyBoards = boardIds(boards)
  const limitedTo = [
    picked.length ? projects.filter((p) => picked.includes(p.id)).map((p) => p.name).join(', ') : '',
    onlyBoards.length ? `only ${onlyBoards.length} ${onlyBoards.length === 1 ? 'board' : 'boards'}` : '',
  ].filter(Boolean)
  return (
    <form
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
        {projects.length > 0 && (
          <fieldset className="access-fieldset">
            <legend>Projects (none ticked = all)</legend>
            {projects.map((p) => (
              <label key={p.id}>
                <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} /> {p.name}{' '}
                <span className="muted">({p.boards})</span>
              </label>
            ))}
          </fieldset>
        )}
        <BoardsField label="Only these boards (ids, optional)" value={boards} onChange={(v) => (setBoards(v), setErr(null))} error={isAboutBoards(err) ? err : null} />
        <label className="access-field">
          <span>Canvas address agents use</span>
          <input className="mono" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://canvas.example.com" />
        </label>
      </details>
      {/* last, right above the button: a phone's keyboard then leaves both in view */}
      <div className="access-field">
        <label className="new-token-name" htmlFor="new-token-name">
          Name
        </label>
        <span id="new-token-name-hint">Shown on every change it makes. Leave it empty and it gets a name like agent-7; you can rename it later.</span>
        <input id="new-token-name" aria-describedby="new-token-name-hint" value={name} onChange={(e) => setName(e.target.value)} placeholder="codex-laptop" maxLength={60} />
      </div>
      {err && !isAboutBoards(err) && (
        <p className="access-error" role="alert">
          {err.message}
        </p>
      )}
      <div>
        <button type="submit" className="primary" disabled={busy}>
          Make token
        </button>
      </div>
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

/** "read only · project shop-floor · board b_1": what the canvas wrote down, not what the form asked for. */
function accessText(a: AgentView, projects: ProjectSummary[]): string {
  const some = (one: string, names?: string[]) => (names?.length ? `${one}${names.length > 1 ? 's' : ''} ${names.join(', ')}` : '')
  const limits = [some('project', a.projects?.map((id) => projects.find((p) => p.id === id)?.name ?? id)), some('board', a.boards)].filter(Boolean)
  return [a.scope === 'read' ? 'read only' : 'read and draw', ...(limits.length ? limits : ['all projects and boards'])].join(' · ')
}

function Created({ c, projects, saved, onClose }: { c: { agent: AgentView; token: string; setup: Setup }; projects: ProjectSummary[]; saved: { current: boolean }; onClose: () => void }) {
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
          <strong>Token for {c.agent.name}</strong> — {accessText(c.agent, projects)}. Copy it now: it is not shown again (only its fingerprint is kept).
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
