// Chat with the selection (docs/studio.md §2b): the chats about the selected
// items, a reply box for each, and "New chat" — a comment marked
// `data.discuss = { model, about }` that awd studio turns into a Claude session.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Board, Item } from '../../../src/model'
import { notResolvable } from '../../../src/resolved'
import { ThreadButton } from '../flow/ThreadButton'
import { allChats, boardChats, chatSelection, chatsFor, isResolved, itemName, pickedThread, type Chat } from '../inspector/chat'
import { MODELS, SUGGESTED_ASKS, detailOf, type DiscussModel } from '../inspector/detail'
import { anchorLabel, anchorOf } from '../inspector/anchor'
import { isBusy, signFor } from '../inspector/status'
import { useModelChoice } from '../inspector/useModel'
import { timeAgo } from '../time'
import { sendDraft, useDraft } from '../drafts'
import { AgentStatus, SignLine } from './AgentStatus'
import '../inspector.css'
import { StudioHint } from './StudioControl'
import { EditProposal, editOf, signedBy } from './EditProposal'
import { shownText } from '../../../src/boardLink'
import { MentionText, MentionTextarea, isAgentTalk, routeLabel } from './Mention'

interface Props {
  board: Board
  selectedIds: string[]
  /** start a chat about these items */
  onChat: (ids: string[], text: string, model: DiscussModel) => Promise<boolean> | void
  /** a follow-up in an open chat: a plain comment on its root; false: it did not go through */
  onReply: (rootId: string, text: string) => Promise<boolean> | void
  onSelect: (id: string) => void
  /** select these items and show them on the board */
  onLocate?: (ids: string[]) => void
  /** resolve a chat's thread, with what is typed as a last reply (docs/canvas.md "Resolved threads"); false: it did not go through */
  onResolve?: (rootId: string, byKey: boolean) => Promise<boolean>
  /** to the resolved chats, in the Chats tab */
  onShowResolved?: () => void
}

const MULTI_ASKS = ['How do these fit together?', "What's missing between these?", 'Merge or split these?']
const BOARD_ASKS = ['What is this board about?', 'What is missing or inconsistent across these diagrams?', 'What should we do next?']

export function SelectionChat({ board, selectedIds, onChat, onReply, onSelect, onLocate, onResolve, onShowResolved }: Props) {
  const items = chatSelection(board, selectedIds)
  const ids = items.map((i) => i.id)
  const key = ids.join(',')
  // nothing selected: the chat is about the whole board
  const every = useMemo(() => (ids.length ? chatsFor(board, ids) : boardChats(board)), [board, key]) // eslint-disable-line react-hooks/exhaustive-deps
  // a selected comment's own thread comes first, and open
  const picked = pickedThread(board, selectedIds)
  const pickedChat = picked ? (every.find((c) => c.root.id === picked) ?? allChats(board).find((c) => c.root.id === picked)) : undefined
  const chats = [...(pickedChat ? [pickedChat] : []), ...every.filter((c) => c !== pickedChat)].filter((c) => !isResolved(c))
  const resolved = <ResolvedLink n={every.filter(isResolved).length} onShow={onShowResolved} />
  // Which chats are unfolded; the newest one starts open.
  const [open, setOpen] = useState<Set<string>>(new Set())
  const newest = chats[0]?.root.id
  useEffect(() => {
    setOpen(new Set(newest ? [newest] : []))
  }, [key, newest, picked])
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  if (!items.length)
    return (
      <div className="chat">
        <p className="muted">{picked ? 'This comment is not on an item: here is the chat about the whole board.' : 'Nothing selected: this chat is about the whole board. Select items to chat about them instead.'}</p>
        {chats.length === 0 ? (
          <p className="muted">No chats about this board yet.</p>
        ) : (
          <ul className="chat-list">
            {chats.map((c) => (
              <ChatThread key={c.root.id} board={board} chat={c} open={open.has(c.root.id)} onToggle={() => toggle(c.root.id)} onReply={onReply} onLocate={onLocate} onResolve={onResolve} />
            ))}
          </ul>
        )}
        {resolved}
        <NewChat boardId={board.id} key="board" asks={BOARD_ASKS} about={ids} onSend={(text, model) => onChat([], text, model)} />
      </div>
    )

  const single = items.length === 1 ? detailOf(items[0]) : undefined
  const asks = items.length > 1 ? MULTI_ASKS : single ? SUGGESTED_ASKS[single.kind] : ['Explain this.', 'What would you change here?']

  return (
    <div className="chat">
      <div className="chat-chips" role="group" aria-label="Chatting about">
        {items.map((it) => (
          <button key={it.id} type="button" className="chat-chip" data-item-link={it.id} title={`Select only ${itemName(board, it, 80)}`} onClick={() => onSelect(it.id)}>
            {itemName(board, it)}
          </button>
        ))}
      </div>

      {chats.length === 0 ? (
        <p className="muted">No chats about {items.length === 1 ? 'this item' : 'these items'} yet.</p>
      ) : (
        <ul className="chat-list">
          {chats.map((c) => (
            <ChatThread key={c.root.id} board={board} chat={c} open={open.has(c.root.id)} onToggle={() => toggle(c.root.id)} onReply={onReply} onLocate={onLocate} onResolve={onResolve} />
          ))}
        </ul>
      )}
      {resolved}

      <NewChat boardId={board.id} key={key} asks={asks} about={ids} onSend={(text, model) => onChat(ids, text, model)} />
    </div>
  )
}

/** "2 resolved": what the list above leaves out, and the way to it. Nothing when there are none. */
export function ResolvedLink({ n, onShow }: { n: number; onShow?: () => void }): ReactNode {
  return n && onShow ? (
    <p className="resolved-link">
      <button type="button" className="link" onClick={onShow}>
        {n} resolved
      </button>
    </p>
  ) : null
}

export function ChatThread({ board, chat, open, onToggle, onReply, onLocate, onResolve }: { board: Board; chat: Chat; open: boolean; onToggle: () => void; onReply: Props['onReply']; onLocate?: (ids: string[]) => void; onResolve?: Props['onResolve'] }) {
  const [draft, setDraft] = useDraft(board.id, 'reply', chat.root.id)
  const form = useRef<HTMLFormElement>(null)
  const [resolving, setResolving] = useState(false)
  const first = chat.messages[0]
  const aboutNames = chat.about.flatMap((a) => (board.items[a] ? [itemName(board, board.items[a], 18)] : []))
  const aboutIds = chat.about.filter((a) => board.items[a])
  const replies = chat.messages.length - 1
  const send = () => {
    if (!resolving) sendDraft(board.id, 'reply', chat.root.id, (text) => onReply(chat.root.id, text))
  }
  const resolve = async (byKey: boolean) => {
    if (!onResolve) return false
    if (draft.trim()) form.current?.querySelector('textarea')?.blur() // ends a composition: the whole word goes with it
    setResolving(true)
    try {
      return await onResolve(chat.root.id, byKey)
    } finally {
      setResolving(false)
    }
  }
  const bodyId = `chat-body-${chat.root.id}`
  // the loop guard tripped: the last message says agents paused here (docs/canvas.md "Several agents on one board")
  const paused = Boolean(chat.messages[chat.messages.length - 1]?.data?.paused)
  const sign = signFor(chat.root, chat.messages)
  return (
    <li className={`chat-item${open ? ' open' : ''}`}>
      <button type="button" className="chat-head" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span className="chat-caret" aria-hidden="true">
          {open ? '▾' : '▸'}
        </span>
        <span className="chat-summary">{oneLine(first?.text) || '(empty)'}</span>
        {!open && sign && isBusy(sign) && <SignLine sign={sign} compact />}
        <span className="chat-meta">
          {replies ? `${replies} repl${replies === 1 ? 'y' : 'ies'} · ` : ''}
          {timeAgo(chat.lastAt)}
        </span>
      </button>
      {open && (
        <div id={bodyId} className="chat-body">
          <p className="chat-about muted">
            {chat.about.length === 0 ? 'About this board' : aboutNames.length ? `About ${aboutNames.join(', ')}` : 'About an item no longer on the board'}
            {onLocate && aboutIds.length > 0 && (
              <>
                {' · '}
                <button type="button" className="link" data-item-link={aboutIds.join(' ')} onClick={() => onLocate(aboutIds)} title="Select these items and show them on the board">
                  show on board
                </button>
              </>
            )}
          </p>
          <EditProposal root={chat.root} answered={chat.messages.some((m) => m.id !== chat.root.id && m.createdBy === 'user')} onReply={onReply} />
          <ol className="chat-msgs">
            {chat.messages.map((m) => (
              <Bubble key={m.id} m={m} tag={m.id === chat.root.id && chat.ai ? rootTag(chat) : undefined} />
            ))}
          </ol>
          <AgentStatus root={chat.root} messages={chat.messages} />
          {paused && (
            <p className="agents-paused" role="status">
              Agents paused — {chat.messages.filter(isAgentTalk).length} agent messages in a row. Reply to let them continue.
            </p>
          )}
          <form
            ref={form}
            className="chat-reply"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <label className="visually-hidden" htmlFor={`reply-${chat.root.id}`}>
              Reply in this chat
            </label>
            <MentionTextarea
              boardId={board.id}
              id={`reply-${chat.root.id}`}
              rows={2}
              value={draft}
              readOnly={resolving}
              placeholder={paused ? 'Reply to let the agents continue…' : 'Reply… (@ to bring in another agent)'}
              onValue={setDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            <button className="primary small" type="submit" disabled={!draft.trim() || resolving}>
              Reply
            </button>
            {onResolve && !notResolvable(chat.root) && <ThreadButton className="small chat-resolve" resolved={false} withReply={Boolean(draft.trim())} run={resolve} />}
          </form>
        </div>
      )}
    </li>
  )
}

/** The root's tag: what kind of request it is. An agent's proposal did not "ask AI" — it is the AI's. */
function rootTag(chat: Chat): string {
  if (chat.root.createdBy === 'agent' && editOf(chat.root)) return 'proposal'
  return `${(chat.root.data?.discuss as { proposal?: unknown } | undefined)?.proposal ? 'wire change · ' : editOf(chat.root) ? 'edit · ' : ''}asked AI${chat.model ? ` · ${chat.model}` : ''}`
}

function Bubble({ m, tag }: { m: Item; tag?: string }) {
  const mine = m.createdBy === 'user'
  const anchor = anchorOf(m)
  // agents are named when the canvas knows the name (a token, UNPROSE_AGENT_NAME): "codex-laptop", else "Agent"
  const who = mine ? 'You' : (signedBy(m) ?? 'Agent')
  // a message routed by an @mention says who talks to whom: "codex-b → claude-a"
  const route = routeLabel(m)
  return (
    <li className={`chat-msg ${mine ? 'mine' : 'theirs'}${isAgentTalk(m) ? ' agent-talk' : ''}`}>
      <div className="chat-who">
        {route ? (
          <span className="chat-route">
            {route.from} → {route.to.join(', ') || 'you'}
          </span>
        ) : (
          who
        )}{' '}
        · {timeAgo(m.updatedAt)}
        {tag && <span className="insp-tag">{tag}</span>}
        {m.data?.paused ? <span className="insp-tag">paused</span> : null}
      </div>
      {anchor && (
        <div className="chat-anchor mono" title={anchor.quote}>
          {anchorLabel(anchor)}
        </div>
      )}
      <div className="chat-bubble">
        <MentionText text={m.text ?? ''} mention={typeof m.data?.mention === 'string' ? m.data.mention : undefined} />
      </div>
    </li>
  )
}

function NewChat({ boardId, asks, about, onSend }: { boardId: string; asks: string[]; about: string[]; onSend: (text: string, model: DiscussModel) => Promise<boolean> | void }) {
  const count = about.length
  const [draft, setDraft] = useDraft(boardId, 'chat', about)
  const [model, pickModel] = useModelChoice()
  // text that did not go through is put back (drafts.ts); a toast says why (BoardPage addComment)
  const send = () => sendDraft(boardId, 'chat', about, (t) => onSend(t, model))
  return (
    <section className="chat-new" aria-labelledby="chat-new-title">
      <h3 id="chat-new-title">New chat{count === 0 ? ' about this board' : count > 1 ? ` about ${count} items` : ''}</h3>
      <div className="insp-asks" role="group" aria-label="Suggested questions">
        {asks.map((a) => (
          <button key={a} type="button" className="small" onClick={() => setDraft(a)}>
            {a}
          </button>
        ))}
      </div>
      <form
        className="comment-form"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <label htmlFor="chat-new-draft">What do you want changed or explained?</label>
        <MentionTextarea
          boardId={boardId}
          id="chat-new-draft"
          value={draft}
          placeholder="Say what should change, or ask why it is this way. @ asks one agent."
          onValue={setDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              send()
            }
          }}
        />
        <div className="insp-send">
          <label className="insp-model">
            <span>Model</span>
            <select value={model} onChange={(e) => pickModel(e.target.value as DiscussModel)}>
              {MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <button className="primary small" type="submit" disabled={!draft.trim()}>
            Ask AI
          </button>
        </div>
        <StudioHint boardId={boardId} />
        <p className="muted insp-hint">
          ⌘ Enter asks. Replies come from the Claude session <span className="mono">awd studio</span> opens in herdr for {count === 0 ? 'this board' : count > 1 ? 'this selection' : 'this item'}; while studio is on, plain comments reach it too.
        </p>
      </form>
    </section>
  )
}

const oneLine = (s: string | undefined) => shownText(s ?? '').replace(/\s+/g, ' ').trim()
