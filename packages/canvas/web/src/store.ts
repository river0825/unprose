import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Board, BriefChange, Change, Item, Op, WsMessage } from '../../src/model'
import { applyOps, isBookkeeping } from '../../src/model'
import { api, connectBoard } from './api'
import { drawnOps, invert } from './invert'
import { resolvedMark } from '../../src/resolved'
import { applyOptimistic, overlay, readOutbox, takeBack, unsavedIds, writeOutbox, type Applied, type Pending } from './unsaved'
import { because, isOffline, whyNot, type Why } from './saveError'
import { deletionOf, entryOf, putBack, readUndo, writeUndo, type Stacks } from './undoKept'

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
export type Settled = { change: Change } | { change?: undefined; readOnly: boolean; why?: Why }

export type FocusRequest = Extract<WsMessage, { type: 'focus' }>

export interface BoardStore {
  board: Board | null
  error: string | null
  connected: boolean
  /** the page can reach the canvas: connected, and the device says it is online */
  online: boolean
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
  /** Undo this change, whatever was done after it; nothing when it is undone already. */
  undoChange: (seq: number) => void
  /** the change that deleted this item, when it was made in this tab and can still be undone */
  deletedHere: (itemId: string) => Promise<{ seq: number; name?: string } | undefined>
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
  /** Items with an edit the canvas has not got yet (offline): drawn marked, sent once the page is back online. */
  unsaved: Set<string>
  /** How many edits wait to be sent. */
  pending: number
  /** Send the edits that wait, now. */
  retry: () => void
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
  const [stacks, setStacksState] = useState<Stacks>({ undo: [], redo: [] })
  // seq of the latest change we have folded in; refs so ws handlers see fresh values
  const seqRef = useRef(0)
  const boardRef = useRef<Board | null>(null)
  boardRef.current = board
  const stacksRef = useRef(stacks)
  /** the ref at once, so a second press before the next render takes the next entry */
  const setStacks = useCallback(
    (change: (s: Stacks) => Partial<Stacks>) => {
      const next = { ...stacksRef.current, ...change(stacksRef.current) }
      stacksRef.current = next
      setStacksState(next)
      writeUndo(id, next)
    },
    [id],
  )
  /** A new edit: it can be undone, and what was undone before it can no longer be redone. */
  const undoable = useCallback((change: Change, label: string) => setStacks((s) => ({ undo: putBack(s.undo, entryOf(change, label)), redo: [] })), [setStacks])

  const resolvedHere = useRef(new Set<string>()).current
  // an edit the canvas did not take was taken off the page: the next snapshot is the truth, even at the same seq
  const staleRef = useRef(false)
  // edits made while the canvas could not be reached, oldest first (unsaved.ts)
  const [outbox, setOutboxState] = useState<Pending[]>([])
  const outboxRef = useRef<Pending[]>([])
  const setOutbox = useCallback(
    (next: Pending[]) => {
      outboxRef.current = next
      setOutboxState(next)
      writeOutbox(id, next)
    },
    [id],
  )
  const sending = useRef(false)
  const offlineToast = useRef<number | null>(null)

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
      return t.id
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
    setStacksState((stacksRef.current = { undo: [], redo: [] }))
    // the Changes tab lists the latest 300, trimmed (the server drops bookkeeping); live ones arrive whole
    Promise.all([api.getBoard(id), api.recentChanges(id).catch(() => [] as BriefChange[])])
      .then(([b, cs]) => {
        if (cancelled) return
        seqRef.current = b.seq
        // edits this tab made offline before a reload are still to be sent
        const kept = readOutbox(id)
        outboxRef.current = kept
        setOutboxState(kept)
        // and what it did before can still be undone
        setStacksState((stacksRef.current = readUndo(id, b.seq)))
        setBoard(overlay(b, kept))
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
          if (outboxRef.current.length) setTimeout(() => retryRef.current())
          // reconnect: adopt the server snapshot if it is ahead of us
          if (m.board.seq > seqRef.current || staleRef.current) {
            staleRef.current = false
            seqRef.current = m.board.seq
            setBoard(overlay(m.board, outboxRef.current))
            setTimeout(() => retryRef.current())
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

  /** Offline: the edit waits, drawn and marked; one toast says so and offers to try again. */
  const sayOffline = useCallback(() => {
    if (offlineToast.current !== null) dropToast(offlineToast.current)
    offlineToast.current = toast("Not saved — you're offline", 'error', {
      hint: "Your changes stay on this page and are saved when you're back online.",
      ms: 24 * 3600_000,
      action: { label: 'Retry', name: 'Retry saving', run: () => retryRef.current() },
    })
  }, [toast, dropToast])
  const hold = useCallback(
    (p: Pending) => {
      setOutbox([...outboxRef.current, p])
      sayOffline()
    },
    [setOutbox, sayOffline],
  )

  const post = useCallback(
    async (ops: Op[], note: string, undoable = true): Promise<Change | undefined> => {
      const cur = boardRef.current
      if (!cur) return undefined
      for (const op of drawnOps(cur, ops)) if (op.kind === 'update' && resolvedMark({ type: 'comment', data: op.patch.data })) resolvedHere.add(op.id)
      // optimistic apply; seq stays put until the server echoes
      let applied: Applied = {}
      if (ops.length)
        setBoard((b) => {
          if (!b) return b
          const shown = applyOptimistic(b, drawnOps(b, ops))
          applied = shown.applied
          return shown.board
        })
      // edits wait their turn behind those still to be sent: the canvas gets them in the order they were made
      if (ops.length && outboxRef.current.length) {
        setOutbox([...outboxRef.current, { ops, note, undoable }])
        void retryRef.current()
        return undefined
      }
      try {
        const res = await api.postOps(id, ops, note)
        if (res.change) foldChange(res.change)
        return res.change
      } catch (e) {
        if (ops.length && isOffline(e)) {
          // not reached: kept on the page, marked, and sent when the page is back online
          hold({ ops, note, undoable })
          return undefined
        }
        // refused: not saved, so not shown (offline the resync below fails as well)
        setBoard((b) => (b ? takeBack(b, applied) : b))
        staleRef.current = true
        toast(`Not saved: ${because(whyNot(e))}`, 'error')
        // resync from the server rather than guess
        api.getBoard(id).then((b) => {
          staleRef.current = false
          seqRef.current = b.seq
          setBoard(overlay(b, outboxRef.current))
        }).catch(() => undefined)
        return undefined
      }
    },
    [id, foldChange, toast, resolvedHere, hold, setOutbox],
  )

  /** Sends what waits, oldest first; stops at the first that still cannot reach the canvas. */
  const retry = useCallback(async () => {
    if (sending.current || !outboxRef.current.length) return
    sending.current = true
    let saved = 0
    try {
      while (outboxRef.current.length) {
        const [p, ...rest] = outboxRef.current
        try {
          const res = await api.postOps(id, p.ops, p.note)
          setOutbox(outboxRef.current.filter((x) => x !== p))
          saved++
          if (res.change) {
            foldChange(res.change)
            if (p.undoable) undoable(res.change, p.note)
          }
        } catch (e) {
          if (isOffline(e)) {
            if (saved) toast(`Saved ${saved} change${saved === 1 ? '' : 's'} made offline`)
            sayOffline()
            return
          }
          // refused now that it arrived: undone on the page, the words kept in the toast
          setOutbox(rest)
          const words = p.ops.map((op) => (op.kind === 'add' ? op.item.text : op.kind === 'update' ? op.patch.text : undefined)).find((t) => typeof t === 'string' && t.trim())
          toast(`1 change could not be saved and was undone: ${because(whyNot(e))}`, 'error', words ? { hint: `Your text: “${words.slice(0, 80)}”`, ms: 20_000 } : {})
          staleRef.current = true
          api.getBoard(id).then((b) => {
            staleRef.current = false
            seqRef.current = b.seq
            setBoard(overlay(b, outboxRef.current))
          }).catch(() => undefined)
        }
      }
      if (offlineToast.current !== null) dropToast(offlineToast.current)
      offlineToast.current = null
      if (saved) toast(`Saved ${saved} change${saved === 1 ? '' : 's'} made offline`)
    } finally {
      sending.current = false
    }
  }, [id, foldChange, toast, dropToast, sayOffline, setOutbox, undoable])
  const retryRef = useRef<() => void>(() => {})
  retryRef.current = () => void retry()

  // the device back online: what waits goes now (a websocket may have stayed open through the gap, so no hello comes)
  const [netOnline, setNetOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false)
  useEffect(() => {
    const on = () => {
      setNetOnline(true)
      if (outboxRef.current.length) retryRef.current()
    }
    const off = () => setNetOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  const online = connected && netOnline

  const commit = useCallback(
    async (ops: Op[], note: string, opts?: { undoable?: boolean }) => {
      if (!ops.length) return undefined
      const change = await post(ops, note, opts?.undoable !== false)
      if (change && opts?.undoable !== false) undoable(change, note)
      return change
    },
    [post, undoable],
  )

  const settle = useCallback(
    async (ops: Op[], note: string, opts?: { undoable?: boolean }): Promise<Settled> => {
      try {
        const { change } = await api.postOps(id, ops, note)
        if (!change) return { readOnly: false }
        foldChange(change)
        if (opts?.undoable !== false) undoable(change, note)
        return { change }
      } catch (e) {
        const why = whyNot(e)
        return { readOnly: why === 'readOnly', why }
      }
    },
    [id, foldChange, undoable],
  )
  const forget = useCallback((seq: number) => setStacks((s) => ({ undo: s.undo.filter((e) => e.seq !== seq) })), [setStacks])

  // changes from before a reload are asked for one after the other, so quick presses undo in order
  const asking = useRef<Promise<unknown>>(Promise.resolve())
  const reverse = useCallback(
    async (from: 'undo' | 'redo', seq?: number) => {
      const stack = stacksRef.current[from]
      const entry = seq === undefined ? stack[stack.length - 1] : stack.find((e) => e.seq === seq)
      if (!entry || !boardRef.current) return
      const to = from === 'undo' ? 'redo' : 'undo'
      setStacks((s) => ({ [from]: s[from].filter((e) => e !== entry) }))
      let whole = entry.change
      if (!whole) {
        const asked = asking.current.then(() => api.change(id, entry.seq))
        asking.current = asked.catch(() => undefined)
        try {
          whole = await asked
        } catch (e) {
          setStacks((s) => ({ [from]: putBack(s[from], entry) }))
          toast(`Not ${from === 'undo' ? 'undone' : 'redone'}: ${because(whyNot(e))}`, 'error')
          return
        }
        if (!whole) return void toast(`That change can no longer be ${from === 'undo' ? 'undone' : 'redone'}`, 'error')
      }
      const cur = boardRef.current
      if (!cur) return
      const { ops, skipped } = invert(whole, cur)
      if (skipped.length) toast(`Skipped ${skipped.length} item${skipped.length === 1 ? '' : 's'}: the agent changed ${skipped.length === 1 ? 'it' : 'them'} since`)
      if (!ops.length) return
      const change = await post(ops, `${from}: ${entry.label}`, false)
      if (change) setStacks((s) => ({ [to]: putBack(s[to], entryOf(change, entry.label)) }))
    },
    [id, post, toast, setStacks],
  )

  const undo = useCallback(() => void reverse('undo'), [reverse])
  const undoChange = useCallback((seq: number) => void reverse('undo', seq), [reverse])
  const redo = useCallback(() => void reverse('redo'), [reverse])
  const deletedHere = useCallback((itemId: string) => deletionOf(stacksRef.current.undo, itemId, (seq) => api.change(id, seq)).catch(() => undefined), [id])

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
        // offline: the name typed is kept in the toast, with Retry
        if (isOffline(e)) toast("Not renamed — you're offline.", 'error', { hint: `“${t.slice(0, 80)}”`, ms: 20_000, action: { label: 'Retry', name: 'Rename again', run: () => void setTitleRef.current(t) } })
        else toast(`Could not rename: ${because(whyNot(e))}`, 'error')
      }
    },
    [id, toast],
  )
  const setTitleRef = useRef(setTitle)
  setTitleRef.current = setTitle

  const clearFocus = useCallback(() => setFocusRequest(null), [])
  const unsaved = useMemo(() => unsavedIds(outbox), [outbox])
  const retryNow = useCallback(() => void retry(), [retry])
  const canUndo = stacks.undo.length > 0
  const canRedo = stacks.redo.length > 0
  // the same object until something in it changes, so callbacks (and the edit context every node and wire reads) that depend on it stay put
  return useMemo(
    () => ({ unsaved, pending: outbox.length, retry: retryNow, board, error, connected, online, agentWatching, agentNames, agentSeen, storageError, focusRequest, clearFocus, changes, toasts, pulse, commit, undo, undoChange, deletedHere, redo, canUndo, canRedo, handoff, setTitle, toast, dropToast, settle, forget, resolvedHere }),
    [unsaved, outbox.length, retryNow, board, error, connected, online, agentWatching, agentNames, agentSeen, storageError, focusRequest, clearFocus, changes, toasts, pulse, commit, undo, undoChange, deletedHere, redo, canUndo, canRedo, handoff, setTitle, toast, dropToast, settle, forget, resolvedHere],
  )
}

export function itemsOf(board: Board | null): Item[] {
  return board ? Object.values(board.items) : []
}
