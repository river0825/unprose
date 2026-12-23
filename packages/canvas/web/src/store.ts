import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Board, BriefChange, Change, Item, Op, WsMessage } from '../../src/model'
import { applyOps, isBookkeeping } from '../../src/model'
import { api, connectBoard } from './api'
import { drawnOps, invert } from './invert'
import { resolvedMark } from '../../src/resolved'

export interface Toast {
  id: number
  text: string
  kind?: 'error' | 'info' | 'user'
  /** a second line, smaller */
  hint?: string
  /** a button in it; the toast goes when it is pressed */
  action?: { label: string; name: string; run: () => void }
  /** how long it stays, ms; with an action the time stops while the pointer or the focus is on it (components/Toasts.tsx) */
  ms: number
  /** the thread it is about: it goes when that thread is reopened some other way */
  thread?: string
  /** pressed from the keyboard: the focus goes to its button, as what was pressed is gone */
  focus?: boolean
}

export type ToastOptions = Partial<Pick<Toast, 'hint' | 'action' | 'ms' | 'thread' | 'focus'>>

const TOAST_MS = 3200
const ACTION_TOAST_MS = 10_000
/** toasts with a button that stay up at once */
const ACTION_TOASTS = 2

/** What came of a change the page waited for: the change, or why there is none. */
export type Settled = { change: Change } | { change?: undefined; readOnly: boolean }

/** One entry on the undo/redo stack: the echoed change plus the note it was made with. */
interface StackEntry {
  change: Change
  label: string
}

export type FocusRequest = Extract<WsMessage, { type: 'focus' }>

export interface BoardStore {
  board: Board | null
  error: string | null
  connected: boolean
  /** true while an agent is blocked in canvas_wait on this board */
  agentWatching: boolean
  /** The names of the agents waiting on this board (docs/canvas.md "Remote agents"); 'agent' is the default local one. */
  agentNames: string[]
  /** When each agent last started or stopped waiting here (ISO) — "<name> is away" (docs/canvas.md "Several agents on one board"). */
  agentSeen: Record<string, string>
  /** Set while the server cannot save this board (disk gone, permissions…); cleared when saving works again. */
  storageError: string | null
  /** The latest "look here" request (canvas_focus / POST /focus); null once gone to or dismissed. */
  focusRequest: FocusRequest | null
  clearFocus: () => void
  /** newest first: live changes whole, those read on load trimmed for the list (BriefChange — never applied) */
  changes: Array<Change | BriefChange>
  toasts: Toast[]
  /** ids of items the agent touched recently, for the highlight wash */
  pulse: Set<string>
  /** Apply a user gesture: optimistic local update + POST. Undoable unless said otherwise. */
  commit: (ops: Op[], note: string, opts?: { undoable?: boolean }) => Promise<Change | undefined>
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /** Send an empty 'handoff' change so a waiting agent wakes up now. */
  handoff: () => Promise<void>
  setTitle: (title: string) => Promise<void>
  toast: (text: string, kind?: Toast['kind'], opts?: ToastOptions) => void
  dropToast: (id: number) => void
  /**
   * Apply a user gesture only once the canvas has it (nothing is drawn before; a failure draws nothing and says nothing:
   * the caller does). Undoable unless said otherwise.
   */
  settle: (ops: Op[], note: string, opts?: { undoable?: boolean }) => Promise<Settled>
  /** threads this page resolves, by any way (a redo too): their cards go at once, one someone else resolves stays while it is open */
  resolvedHere: Set<string>
  /** Take a change off the undo stack: it was undone some other way. */
  forget: (seq: number) => void
}

let toastSeq = 0

/**
 * Board state: snapshot + change log, kept in sync over the websocket.
 * The user's own edits apply optimistically; the server's echoed change is
 * reconciled by seq so an out-of-order echo never double-applies.
 */
export function useBoard(id: string): BoardStore {
  const [board, setBoard] = useState<Board | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [agentWatching, setAgentWatching] = useState(false)
  const [agentNames, setAgentNames] = useState<string[]>([])
  const [agentSeen, setAgentSeen] = useState<Record<string, string>>({})
  const [storageError, setStorageError] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const [changes, setChanges] = useState<Array<Change | BriefChange>>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const [pulse, setPulse] = useState<Set<string>>(new Set())
  const [undoStack, setUndoStack] = useState<StackEntry[]>([])
  const [redoStack, setRedoStack] = useState<StackEntry[]>([])
  // seq of the latest change we have folded in; refs so ws handlers see fresh values
  const seqRef = useRef(0)
  const boardRef = useRef<Board | null>(null)
  boardRef.current = board
  const undoRef = useRef(undoStack)
  undoRef.current = undoStack
  const redoRef = useRef(redoStack)
  redoRef.current = redoStack

  const resolvedHere = useRef(new Set<string>()).current

  const dropToast = useCallback((tid: number) => setToasts((ts) => ts.filter((x) => x.id !== tid)), [])
  const toast = useCallback(
    (text: string, kind: Toast['kind'] = 'info', opts: ToastOptions = {}) => {
      const t: Toast = { id: ++toastSeq, text, kind, ...opts, ms: opts.ms ?? (opts.action ? ACTION_TOAST_MS : TOAST_MS) }
      setToasts((ts) => {
        const old = t.action ? ts.filter((x) => x.action).slice(0, -(ACTION_TOASTS - 1)) : []
        return [...ts.filter((x) => !old.includes(x)), t]
      })
      // one with a button counts its own time
      if (!t.action) setTimeout(() => dropToast(t.id), t.ms)
    },
    [dropToast],
  )

  const pulseItems = useCallback((ids: string[]) => {
    if (!ids.length) return
    setPulse((p) => new Set([...p, ...ids]))
    setTimeout(() => setPulse((p) => {
      const n = new Set(p)
      ids.forEach((i) => n.delete(i))
      return n
    }), 1200)
  }, [])

  const foldChange = useCallback(
    (change: Change) => {
      if (change.seq <= seqRef.current) return
      seqRef.current = change.seq
      setBoard((b) => {
        if (!b) return b
        const { board: next } = applyOps(b, change.ops, change.author, change.ts)
        // a settings change (Answered by, the context) carries the meta keys it set; null removes one
        const meta = change.meta ? Object.fromEntries(Object.entries({ ...(b.meta ?? {}), ...change.meta }).filter(([, v]) => v !== null && v !== undefined)) : b.meta
        return { ...next, seq: change.seq, meta }
      })
      if (isBookkeeping(change)) return
      setChanges((cs) => [change, ...cs].slice(0, 300))
      if (change.author === 'agent') {
        const ids = change.ops.map((o) => (o.kind === 'add' ? o.item.id : o.id))
        const n = new Set(ids).size
        if (n) toast(`Agent changed ${n} item${n === 1 ? '' : 's'}${change.note ? `: ${change.note}` : ''}`)
        pulseItems(ids)
      }
    },
    [toast, pulseItems],
  )

  useEffect(() => {
    let cancelled = false
    seqRef.current = 0
    setBoard(null)
    setChanges([])
    setError(null)
    setUndoStack([])
    setRedoStack([])
    // the Changes tab lists the latest 300, trimmed (the server drops bookkeeping); live ones arrive whole
    Promise.all([api.getBoard(id), api.recentChanges(id).catch(() => [] as BriefChange[])])
      .then(([b, cs]) => {
        if (cancelled) return
        seqRef.current = b.seq
        setBoard(b)
        setChanges(cs.sort((a, z) => z.seq - a.seq))
      })
      .catch((e: Error) => !cancelled && setError(e.message))

    const stop = connectBoard(id, {
      onStatus: (open) => {
        setConnected(open)
        if (!open) {
          setAgentWatching(false)
          setAgentNames([])
        }
      },
      onMessage: (m: WsMessage) => {
        if (cancelled) return
        if (m.type === 'hello') {
          // reconnect: adopt the server snapshot if it is ahead of us
          if (m.board.seq > seqRef.current) {
            seqRef.current = m.board.seq
            setBoard(m.board)
            api.recentChanges(id).then((cs) => {
              if (cancelled) return
              setChanges(cs.sort((a, z) => z.seq - a.seq))
            }).catch(() => undefined)
          }
        } else if (m.type === 'change') {
          foldChange(m.change)
        } else if (m.type === 'presence') {
          if (m.author === 'agent') {
            setAgentWatching(Boolean(m.watching))
            setAgentNames(m.watching ? (m.agents ?? []) : [])
            if (m.seen) setAgentSeen(m.seen)
          }
        } else if (m.type === 'focus') {
          setFocusRequest(m) // only the latest one is kept
        } else if (m.type === 'update') {
          // the canvas is upgrading itself (docs/canvas.md "Updating"); the page reconnects on its own
          if (m.phase === 'restarting') toast(`The canvas is restarting on ${m.version ? `v${m.version}` : 'a new version'} — it reconnects by itself`)
          else if (m.phase === 'failed') toast(`Upgrade failed: ${m.message}`, 'error')
        } else if (m.type === 'storage') {
          setStorageError(m.ok ? null : m.message)
          toast(m.ok ? m.message : `Changes are not being saved: ${m.message}`, m.ok ? 'info' : 'error')
        }
      },
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [id, foldChange, toast])

  const post = useCallback(
    async (ops: Op[], note: string): Promise<Change | undefined> => {
      const cur = boardRef.current
      if (!cur) return undefined
      for (const op of drawnOps(cur, ops)) if (op.kind === 'update' && resolvedMark({ type: 'comment', data: op.patch.data })) resolvedHere.add(op.id)
      // optimistic apply; seq stays put until the server echoes
      if (ops.length) setBoard((b) => (b ? applyOps(b, drawnOps(b, ops), 'user').board : b))
      try {
        const res = await api.postOps(id, ops, note)
        if (res.change) foldChange(res.change)
        return res.change
      } catch (e) {
        toast(`Could not save: ${(e as Error).message}`, 'error')
        // resync from the server rather than guess
        api.getBoard(id).then((b) => {
          seqRef.current = b.seq
          setBoard(b)
        }).catch(() => undefined)
        return undefined
      }
    },
    [id, foldChange, toast, resolvedHere],
  )

  const commit = useCallback(
    async (ops: Op[], note: string, opts?: { undoable?: boolean }) => {
      if (!ops.length) return undefined
      const change = await post(ops, note)
      if (change && opts?.undoable !== false) {
        setUndoStack((s) => [...s, { change, label: note }].slice(-100))
        setRedoStack([])
      }
      return change
    },
    [post],
  )

  const settle = useCallback(
    async (ops: Op[], note: string, opts?: { undoable?: boolean }): Promise<Settled> => {
      try {
        const { change } = await api.postOps(id, ops, note)
        if (!change) return { readOnly: false }
        foldChange(change)
        if (opts?.undoable !== false) {
          setUndoStack((s) => [...s, { change, label: note }].slice(-100))
          setRedoStack([])
        }
        return { change }
      } catch (e) {
        return { readOnly: (e as Error).message.startsWith('403') }
      }
    },
    [id, foldChange],
  )
  const forget = useCallback((seq: number) => setUndoStack((s) => s.filter((e) => e.change.seq !== seq)), [])

  const reverse = useCallback(
    async (from: 'undo' | 'redo') => {
      const stack = from === 'undo' ? undoRef.current : redoRef.current
      const entry = stack[stack.length - 1]
      const cur = boardRef.current
      if (!entry || !cur) return
      const { ops, skipped } = invert(entry.change, cur)
      if (skipped.length) toast(`Skipped ${skipped.length} item${skipped.length === 1 ? '' : 's'}: the agent changed ${skipped.length === 1 ? 'it' : 'them'} since`)
      const setFrom = from === 'undo' ? setUndoStack : setRedoStack
      const setTo = from === 'undo' ? setRedoStack : setUndoStack
      setFrom((s) => s.slice(0, -1))
      if (!ops.length) return
      const change = await post(ops, `${from}: ${entry.label}`)
      if (change) setTo((s) => [...s, { change, label: entry.label }].slice(-100))
    },
    [post, toast],
  )

  const undo = useCallback(() => void reverse('undo'), [reverse])
  const redo = useCallback(() => void reverse('redo'), [reverse])

  const handoff = useCallback(async () => {
    await post([], 'handoff')
  }, [post])

  const setTitle = useCallback(
    async (title: string) => {
      const t = title.trim()
      if (!t) return
      try {
        const b = await api.updateBoard(id, { title: t })
        setBoard((cur) => (cur ? { ...cur, title: b.title } : cur))
      } catch (e) {
        toast(`Could not rename: ${(e as Error).message}`, 'error')
      }
    },
    [id, toast],
  )

  const clearFocus = useCallback(() => setFocusRequest(null), [])
  const canUndo = undoStack.length > 0
  const canRedo = redoStack.length > 0
  // the same object until something in it changes, so callbacks (and the edit context every node and wire reads) that depend on it stay put
  return useMemo(
    () => ({ board, error, connected, agentWatching, agentNames, agentSeen, storageError, focusRequest, clearFocus, changes, toasts, pulse, commit, undo, redo, canUndo, canRedo, handoff, setTitle, toast, dropToast, settle, forget, resolvedHere }),
    [board, error, connected, agentWatching, agentNames, agentSeen, storageError, focusRequest, clearFocus, changes, toasts, pulse, commit, undo, redo, canUndo, canRedo, handoff, setTitle, toast, dropToast, settle, forget, resolvedHere],
  )
}

export function itemsOf(board: Board | null): Item[] {
  return board ? Object.values(board.items) : []
}
