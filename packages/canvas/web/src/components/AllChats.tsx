// Every chat on the board in one list, whatever is selected: filter by what needs you,
// see what each chat is about, jump to those items, and reply in place.
import { useEffect, useMemo, useRef, useState } from 'react'
import { isUnread, type Board } from '../../../src/model'
import { resolvedMark } from '../../../src/resolved'
import { aboutLine, resolverName, threadTitle } from '../flow/resolvedView'
import { ThreadButton } from '../flow/ThreadButton'
import { timeAgo } from '../time'
import { allChats, isResolved, itemName, type Chat } from '../inspector/chat'
import { isBusy, signFor } from '../inspector/status'
import { ChatThread } from './SelectionChat'
import { isAgentTalk } from './Mention'
import '../inspector.css'

type Filter = 'all' | 'ai' | 'waiting' | 'unread' | 'agents'
const FILTERS: Array<[Filter, string]> = [
  ['all', 'All'],
  ['ai', 'Asked AI'],
  ['waiting', 'Agent busy'],
  ['unread', 'Unread'],
  ['agents', 'Agents talking'],
]

/** Agents asking each other (docs/canvas.md "Several agents on one board"): an agent-to-agent @mention in the thread. */
const agentsTalking = (c: Chat) => c.messages.some(isAgentTalk)
const pass = (f: Filter, c: Chat) => (f === 'ai' ? c.ai : f === 'waiting' ? agentBusy(c) : f === 'unread' ? hasUnread(c) : f === 'agents' ? agentsTalking(c) : true)

/** An agent reply the person has not opened yet. */
const hasUnread = (c: Chat) => c.messages.some((m) => isUnread(m, 'user'))
/** The agent is working on it, queued, or waiting for the person in herdr. */
const agentBusy = (c: Chat) => {
  const s = signFor(c.root, c.messages)
  return Boolean(s && (isBusy(s) || s.kind === 'blocked'))
}

/** How many chats want the person's eye: unread agent replies, in a thread the agent resolved with its reply too. Shown on the tab. */
export function chatsNeedingYou(board: Board): number {
  return allChats(board).filter(hasUnread).length
}

interface Props {
  board: Board
  onLocate: (ids: string[]) => void
  onReply: (rootId: string, text: string) => void
  onResolve?: (rootId: string, byKey: boolean, typed: string) => Promise<boolean>
  onReopen: (rootId: string) => Promise<boolean>
  /** open a resolved thread on the board, for now */
  onShowThread: (rootId: string) => void
  /** counts up when the resolved ones are asked for from elsewhere in the panel */
  showResolved?: number
}

export function AllChats({ board, onLocate, onReply, onResolve, onReopen, onShowThread, showResolved }: Props) {
  const every = useMemo(() => allChats(board), [board])
  const chats = every.filter((c) => !isResolved(c))
  const resolved = every.filter(isResolved).sort((a, b) => resolvedMark(b.root)!.at.localeCompare(resolvedMark(a.root)!.at))
  const [done, setDone] = useState(Boolean(showResolved))
  useEffect(() => {
    if (showResolved) setDone(true)
  }, [showResolved])
  const states = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const shown = chats.filter((c) => pass(filter, c))
  const count = (f: Filter) => chats.filter((c) => pass(f, c)).length
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  if (!every.length) return <p className="muted">No chats on this board yet. Select items and ask something in the Chat tab.</p>

  return (
    <div className="chat all-chats">
      {resolved.length || done ? (
        <div className="filter chats-state" role="group" aria-label="Show threads" ref={states}>
          <button aria-pressed={!done} onClick={() => setDone(false)}>
            Unresolved <span className="muted">{chats.length}</span>
          </button>
          <button aria-pressed={done} onClick={() => setDone(true)}>
            Resolved <span className="muted">{resolved.length}</span>
            {resolved.some(hasUnread) ? (
              <span className="tab-badge" aria-label={`${resolved.filter(hasUnread).length} unread`}>
                {resolved.filter(hasUnread).length}
              </span>
            ) : null}
          </button>
        </div>
      ) : null}
      {done ? (
        <ResolvedChats board={board} chats={resolved} onReopen={onReopen} onShowThread={onShowThread} onEmptied={() => states.current?.querySelector('button')?.focus()} />
      ) : (
        <>
          <div className="filter" role="group" aria-label="Show chats">
            {FILTERS.map(([f, label]) => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {label} <span className="muted">{count(f)}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="muted">Nothing here.</p>
          ) : (
            <ul className="chat-list">
              {shown.map((c) => {
                const about = c.about.filter((a) => board.items[a])
                return (
                  <li key={c.root.id} className="all-chats-row">
                    <div className="all-chats-about">
                      <span className="muted">About</span>
                      {about.length ? (
                        about.slice(0, 4).map((a) => (
                          <button key={a} type="button" className="chat-chip" data-item-link={a} title="Show on the board" onClick={() => onLocate([a])}>
                            {itemName(board, board.items[a], 20)}
                          </button>
                        ))
                      ) : (
                        <span className="muted">{c.about.length === 0 ? 'this board' : 'an item no longer on the board'}</span>
                      )}
                      {about.length > 4 && <span className="muted">+{about.length - 4}</span>}
                      {about.length > 1 && (
                        <button type="button" className="link" data-item-link={about.join(' ')} onClick={() => onLocate(about)}>
                          show all
                        </button>
                      )}
                      {hasUnread(c) && <span className="all-chats-unread">unread</span>}
                    </div>
                    <ul className="chat-list">
                      <ChatThread board={board} chat={c} open={open.has(c.root.id)} onToggle={() => toggle(c.root.id)} onReply={onReply} onLocate={onLocate} onResolve={onResolve} />
                    </ul>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

const PAGE = 20

/** The resolved threads, the latest resolved first. A row opens its thread on the board; Reopen leaves the view where it is. */
function ResolvedChats({ board, chats, onReopen, onShowThread, onEmptied }: { board: Board; chats: Chat[]; onReopen: Props['onReopen']; onShowThread: Props['onShowThread']; onEmptied: () => void }) {
  const [n, setN] = useState(PAGE)
  const list = useRef<HTMLUListElement>(null)
  if (!chats.length) return <p className="muted">No resolved threads. Resolve one from its card on the board, or here under Unresolved.</p>
  const reopen = async (c: Chat, byKey: boolean) => {
    const i = chats.indexOf(c)
    const next = chats[i + 1]?.root.id
    const ok = await onReopen(c.root.id)
    // the row goes, and the focus with it: on to the next one
    if (ok && byKey) {
      const to = next ? list.current?.querySelector<HTMLElement>(`[data-thread="${CSS.escape(next)}"] button:last-child`) : undefined
      if (to) to.focus()
      else onEmptied()
    }
    return ok
  }
  return (
    <>
      <ul className="resolved-list" ref={list}>
        {chats.slice(0, n).map((c) => {
          const mark = resolvedMark(c.root)!
          const title = threadTitle(c.root)
          return (
            <li key={c.root.id} className="resolved-row" data-thread={c.root.id}>
              <button type="button" className="resolved-open" data-item-link={c.about.join(' ')} onClick={() => onShowThread(c.root.id)}>
                <span className="resolved-title">{title}</span>
                <span className="resolved-meta resolved-when" title={new Date(mark.at).toLocaleString()}>
                  {hasUnread(c) && <span className="all-chats-unread">unread</span>}
                  Resolved by {resolverName(mark)}, {timeAgo(mark.at)}
                </span>
                <span className="resolved-meta">{aboutLine(board, c)}</span>
              </button>
              <ThreadButton className="small" rootId={c.root.id} resolved label={`Reopen “${title}”`} run={(byKey) => reopen(c, byKey)} />
            </li>
          )
        })}
      </ul>
      {chats.length > n && (
        <button type="button" className="small resolved-more" onClick={() => setN(n + PAGE)}>
          Show {Math.min(PAGE, chats.length - n)} more
        </button>
      )}
    </>
  )
}
