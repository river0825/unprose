import {
  Background,
  BackgroundVariant,
  ControlButton,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  applyEdgeChanges,
  applyNodeChanges,
  ConnectionMode,
  SelectionMode,
  useReactFlow,
  useStore,
  useStoreApi,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type OnSelectionChangeParams,
  type Viewport,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './select.css'
import './touch.css'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'
import type { Board, ColorToken, Item, ItemPatch, Op } from '../../src/model'
import { isUnread, markSeen, newId, ownLock, layoutLock, LAYOUT_LOCK } from '../../src/model'
import { ContextMenu, type MenuState } from './components/ContextMenu'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Rail, type Tool } from './components/Rail'
import { ShortcutsSheet } from './components/ShortcutsSheet'
import { SidePanel } from './components/SidePanel'
import { EditContext, type EditApi } from './flow/EditContext'
import { absolutePosition, boardToFlow, containerAt, isContainer, threadOf, threadRoot, type ItemNode } from './flow/boardToFlow'
import { alignKanban, snapColumns } from './flow/kanbanAlign'
import { deletedWith } from './flow/deletedWith'
import { drawnBoard, drawnTargets, hiddenOp, hiddenToast, isHiddenFrame } from './flow/hiddenFrames'
import { bandSelection, rectBetween, type BandNode } from './flow/bandSelect'
import { SCALES_FONT, scaledFont } from './flow/font'
import { edgeTypes } from './flow/ItemEdge'
import { nodeTypes } from './flow/nodes'
import { useStoredSet } from './flow/storedSet'
import { AnnotationsControls, NotesControls, TodosControls, TraceControls, TRACE_MODE_NAMES, WireBadgeContext, WireControls, MODE_NAMES, useAnnotationsMode, useNotesMode, useTodosMode, useTraceView, useWireView } from './flow/WireControls'
import { applyTraceView, traceCounts, TRACE_MODES } from './flow/traceView'
import { calloutCommentOf, hasComments, notesShown, NOTES_MODE_NAMES, type CommentShown, type NotesMode } from './flow/notesView'
import { annotateHint, annotateWhere, ANNOTATIONS_MODE_NAMES, besideItem, boardAnnotation, freeSpotBeside, draftHolder, draftSize, hasAnnotations, isAnnotation, litMarks, marksByTarget, type AnnotationsMode, type ItemMarks } from './flow/annotationsView'
import { checkOffOps, hasTodos, newTodo, reopenOps, todoSize, todoVisible, TODOS_MODE_NAMES, type TodosMode } from './flow/todoView'
import { todoOf } from '../../src/annotations'
import { notResolvable, resolvedMark, resolvedThreads } from '../../src/resolved'
import { draftNow, dropDraft, setDraftText, useDrafted } from './drafts'
import { onControl } from './flow/onControl'
import { notSent, type Sent } from './saveError'
import { couldNot, threadTitle } from './flow/resolvedView'
import { ThreadBar } from './flow/ThreadBar'
import { Toasts } from './components/Toasts'
import { displayName, responderName, responderOf } from '../../src/routing'
import { api } from './api'
import { sha1 } from './inspector/diff'
import { MarkInput, type MarkInputState } from './components/MarkInput'
import { itemLink } from './itemLink'
import { shownText } from '../../src/boardLink'
import { copyText } from './clipboard'
import { sameWorkObject } from './diagrams/sameObject'
import { highlightsOf } from '../../src/diagrams/dsHighlights'
import { highlightMembers, isHighlightLegend } from './diagrams/highlightMembers'
import { aboveClear, abovePanel, allShown, FIT_PADDING, fitPadding, HINT_PADDING } from './flow/fitAround'
import { withNeighbours } from './diagrams/structurePanel'
import { landing, openedOn } from './landing'
import { applyWireMode, catchAllWires, type WireBadge } from './flow/catchAll'
import { useBoard } from './store'
import { RunOverlay } from './run/RunOverlay'
import { PanelResizer, usePanelWidth } from './components/PanelResizer'
import { isUiElement, uiRemoveOps, uiRemovedIds, uiTextOp, uiUndoOps } from './diagrams/uiProposal'
import { deletedOf, diagramRemoveOps, undoDeleteOps } from './diagrams/deleteProposal'
import { addWire, isFlowWire, pendingOf, pickEventOp, relabelOp, removeOps, rewireOp, undoOps } from './inspector/pending'
import { StudioControl } from './components/StudioControl'
import { PhoneHeader } from './components/PhoneHeader'
import { canHover, isPhone, isTouch, useCompactHeader, usePhone } from './usePhone'
import { useRunsOff } from './headerFits'
import { ResponderControl } from './components/BoardAgents'
import { diagramOf, isWorkflowScope } from './diagrams/frame'
import { FrozenHeaders } from './flow/FrozenHeaders'
import { captureIds } from './flow/captureIds'
import { copySelectionAsImage, imageFileName } from './flow/copyImage'
import { GoToPalette } from './components/GoToPalette'
import { FocusBanner, readFollow, writeFollow } from './components/FocusBanner'
import { EmptyBoardHint } from './components/AskHints'
import type { FocusRequest } from './store'
import { ReplayBar } from './components/ReplayBar'
import { StoryCorner } from './components/StoryCorner'
import { StructureHint } from './components/StructureHint'
import { legendAt, storiesOf, type Story } from './flow/boardStories'
import { ignoreSecondTap } from './secondTap'
import { structureOf } from '../../src/structureWires'
import { MeasureAgain } from './flow/unmeasured'
import { holdUnselected } from './flow/phoneDrag'
import { applyReplay, replay, replayFrameOf, useReplay } from './flow/replay'
import { buildReplay } from './diagrams/replay'
import { reuse, sameEdge, sameNode } from './flow/reuse'
import { useViewHistory } from './flow/useViewHistory'
import { useLinkJumps } from './flow/useLinkJumps'
import { BoardLinkContext } from './flow/Linkified'
import { MISSING_MS, missingText } from './flow/linkJump'
import { glide } from './flow/motion'
import { moveIntoView } from './flow/moveIntoView'
import { LinkBack } from './components/LinkBack'
import { PlayBar } from './components/PlayBar'
import { applyPlay, clickTargetOf, play, playFrameOf, playScreenOf, usePlay } from './flow/uiPlay'
import { buildPlay, reconcilePlay } from './diagrams/uiPlay'
import { boardClickTags, clickTags, uiMockFrames, type ClickTag } from './diagrams/uiClickable'
import { applyClickable, clickable, clickHint, clickLooks, useClickable, useClickHint, type ClickOn } from './flow/clickableView'

const GRID: [number, number] = [10, 10]
const MULTI_SELECT_KEYS = ['Meta', 'Control', 'Shift']

const KIND_NAMES: Record<string, string> = {
  'event-storming': 'Event storming',
  'user-story-map': 'User story map',
  'user-journey': 'User journey',
  'ui-mock': 'UI mock',
  wireframe: 'Wireframe',
  workflow: 'Workflow',
  kanban: 'Kanban',
  'domain-story': 'Domain story',
  structure: 'Structure',
  freeform: 'Freeform',
}

const COLOURABLE = new Set<Item['type']>(['sticky', 'card', 'text'])

function makeItem(partial: Partial<Item> & Pick<Item, 'type' | 'x' | 'y' | 'w' | 'h'>): Item {
  const now = new Date().toISOString()
  return { id: newId(partial.type[0]), createdBy: 'user', updatedBy: 'user', updatedAt: now, ...partial }
}

/** Which side of each node a wire is attached to (handle ids are the sides). */
const sides = (c: Connection) => ({ fromSide: c.sourceHandle ?? 'right', toSide: c.targetHandle ?? 'left' })

function isInside(board: Board, id: string, container: string): boolean {
  let cur = board.items[id]
  for (let guard = 0; cur?.parent && guard < 50; guard++) {
    if (cur.parent === container) return true
    cur = board.items[cur.parent]
  }
  return false
}

/** A comment on `t`, beside it, a little lower for each one already there. */
function replyTo(board: Board, t: Item, text: string, data?: Item['data']): Item {
  const siblings = Object.values(board.items).filter((i) => i.type === 'comment' && i.target === t.id).length
  return makeItem({ type: 'comment', x: t.x + t.w + 16 + siblings * 12, y: t.y - 24 + siblings * 26, w: 160, h: 64, text, target: t.id, ...(data ? { data } : {}) })
}

const snap = (n: number) => Math.round(n / 10) * 10
const NO_PULSE: ReadonlySet<string> = new Set()
const NO_COMMENTS: ReadonlyMap<string, CommentShown> = new Map()
const NO_MARKS: ReadonlyMap<string, ItemMarks> = new Map()
const NO_CLICK_TAGS: ReadonlyMap<string, ClickTag> = new Map()
const sameShown = (a: ReadonlyMap<string, CommentShown>, b: ReadonlyMap<string, CommentShown>) => {
  if (a.size !== b.size) return false
  for (const [k, v] of a) if (b.get(k) !== v) return false
  return true
}
const PRO_OPTIONS = { hideAttribution: true }
/** A new comment's card with its buttons, before it is measured (board px; zoomed out it stays 165 px on the screen or more, its buttons do not shrink). */
const DRAFT_H = 125
const CROSSHAIR: CSSProperties = { cursor: 'crosshair' }
const miniMapColor = (n: Node) => `var(--c-${(n.data as { item?: Item })?.item?.color ?? 'grey'})`

export function BoardPage({ id }: { id: string }) {
  return (
    <ReactFlowProvider>
      <BoardInner id={id} />
    </ReactFlowProvider>
  )
}

/** the row of the Back button above a phone's panel (link-back.css), with its margin (px) */
const BACK_ROW = 52
/** below this zoom a finger cannot aim at a link in a text; iOS gives it presses up to 12 px beside it */
const LINK_ZOOM = 0.6
const viewMoved = (a: Viewport, b: Viewport) => Math.hypot(a.x - b.x, a.y - b.y) > 2 || Math.abs(a.zoom - b.zoom) > 0.001

function BoardInner({ id }: { id: string }) {
  const store = useBoard(id)
  const { board, commit, pulse } = store
  const flow = useReactFlow()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const selectWhenDrawn = useRef<string | null>(null)
  // a callout card a pin click asked for (Notes: badges draws it only then): selected, alone, once it is drawn
  const cardWhenDrawn = useRef<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [color, setColor] = useState<ColorToken>('yellow')
  const [tool, setTool] = useState<Tool>('select')
  // open where the board keeps room beside it: not on a tablet or a phone on its side (a header that is compact, a screen that is low)
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 1200 && window.innerHeight > 640)
  const [panelWidth, setPanelWidth] = usePanelWidth()
  // how much of the board a phone's open panel, or else its open run drawer, covers from the bottom (px); on a wider
  // window the panel is beside it and the drawer leaves enough
  const slotRef = useRef<HTMLDivElement>(null)
  const openNow = useRef(panelOpen)
  openNow.current = panelOpen
  const sheet = useCallback(() => {
    if (!isPhone()) return 0
    const over = openNow.current ? slotRef.current : wrapRef.current?.querySelector<HTMLElement>('.run-drawer.open')
    return over?.offsetHeight ?? 0
  }, [])
  // what is shown keeps clear of all that lies over a phone's board: the panel or drawer, the Back button's row on it
  // (link-back.css), and the agent's banner, one line high while the panel is open (goto.css)
  const backShown = useRef(false)
  const covered = useCallback(() => {
    const low = sheet()
    const banner = openNow.current && low ? wrapRef.current?.querySelector<HTMLElement>('.focus-banner') : null
    return { low: low && backShown.current ? low + BACK_ROW : low, head: banner ? banner.offsetTop + banner.offsetHeight : 0 }
  }, [sheet])
  // a tap on a legend's category asks the panel for its Selected tab
  const [showSelected, setShowSelected] = useState(0)
  // connect notifications (AccessCenter) sit in the canvas area: below the header, left of the open panel
  useEffect(() => {
    const root = document.documentElement.style
    const phone = window.matchMedia('(max-width: 720px)').matches
    root.setProperty('--access-top', 'calc(var(--header-h) + 12px)')
    root.setProperty('--access-right', panelOpen && !phone ? `${panelWidth}px` : '0px')
    return () => {
      root.removeProperty('--access-top')
      root.removeProperty('--access-right')
    }
  }, [panelOpen, panelWidth])
  const [nodes, setNodes] = useState<ItemNode[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [openComments, setOpenComment] = useStoredSet(`awd.canvas.open-comments.${id}`)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [gotoOpen, setGotoOpen] = useState(false)
  const [follow, setFollow] = useState(readFollow)
  const [handed, setHanded] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  // which wires this viewer sees (all / selected / none) and whether catch-all listeners are drawn or badges
  const [wireView, setWireView, cycleWires] = useWireView()
  const [expandedWires, setExpandedWires] = useState<Set<string>>(() => new Set())
  // which traces this viewer sees (flow/traceView.ts); a hovered element shows its traces like a selected one
  const [traceView, setTraceView] = useTraceView()
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [openBundles, setOpenBundles] = useState<Set<string>>(() => new Set())
  // which comments this viewer sees (flow/notesView.ts): all / badges / none; `expandedNotes` are the threads opened
  // in this session beyond the stored set — a settled proposal's ✓, a badge in `badges` mode, a card shown from its
  // pin — and empty again on a mode change. Annotations (all / pins / none) and TODOs (open / all / none) have their own.
  const [notesMode, setNotesModeStored, cycleNotesStored] = useNotesMode()
  const [annotationsMode, setAnnotationsModeStored, cycleAnnotationsStored] = useAnnotationsMode()
  const [todosMode, setTodosModeStored, cycleTodosStored] = useTodosMode()
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(() => new Set())
  const foldAll = useCallback(() => setExpandedNotes((prev) => (prev.size ? new Set() : prev)), [])
  const setNotesMode = useCallback(
    (m: NotesMode) => {
      setNotesModeStored(m)
      foldAll()
    },
    [setNotesModeStored, foldAll],
  )
  const cycleNotes = useCallback(() => {
    foldAll()
    return cycleNotesStored()
  }, [cycleNotesStored, foldAll])
  const setAnnotationsMode = useCallback(
    (m: AnnotationsMode) => {
      setAnnotationsModeStored(m)
      foldAll()
    },
    [setAnnotationsModeStored, foldAll],
  )
  const cycleAnnotations = useCallback(() => {
    foldAll()
    return cycleAnnotationsStored()
  }, [cycleAnnotationsStored, foldAll])
  const setTodosMode = useCallback(
    (m: TodosMode) => {
      setTodosModeStored(m)
      foldAll()
    },
    [setTodosModeStored, foldAll],
  )
  const cycleTodos = useCallback(() => {
    foldAll()
    return cycleTodosStored()
  }, [cycleTodosStored, foldAll])
  const toggleBadge = useCallback(
    (b: WireBadge) =>
      setExpandedWires((prev) => {
        const next = new Set(prev)
        for (const w of b.wires) if (b.open) next.delete(w)
        else next.add(w)
        return next
      }),
    [],
  )

  useEffect(() => {
    if (board) document.title = `${board.title} — awd canvas`
  }, [board])

  // Derived flow graph; local `nodes` tracks in-progress drags/selection between board updates.
  // a new comment stays on this page until Comment sends it: left with text, its card stays and its text is the
  // item's comment draft (drafts.ts, shared with the panel); left empty, it goes
  const [draftComments, setDraftComments] = useState<Record<string, Item>>({})
  const discardRef = useRef<(draftId: string) => void>(() => {})
  const sendingComments = useRef(new Set<string>()) // its text is out of the draft while it is on its way
  const editingNow = useRef(editingId)
  editingNow.current = editingId
  // an empty card goes, unless it is being typed in or its text is on its way; a moment later, when focus and text have settled
  const sweepComments = useCallback(() => {
    setTimeout(() => {
      const typing = document.activeElement?.closest('.new-comment')?.closest('.react-flow__node')?.getAttribute('data-id')
      setDraftComments((all) => {
        const kept = Object.fromEntries(Object.entries(all).filter(([did, d]) => did === editingNow.current || did === typing || sendingComments.current.has(did) || draftNow(id, 'comment', d.target ?? '').trim()))
        return Object.keys(kept).length === Object.keys(all).length ? all : kept
      })
    })
  }, [id])
  // which cards have text: one emptied from the panel's field (sent, or cleared) goes as well
  const withText = useDrafted(id, 'comment', Object.values(draftComments).map((d) => d.target ?? ''))
  useEffect(sweepComments, [editingId, withText, sweepComments])
  const newComments = useMemo(() => new Set(Object.keys(draftComments)), [draftComments])
  const shown = useMemo(() => (board && Object.keys(draftComments).length ? { ...board, items: { ...board.items, ...draftComments } } : board), [board, draftComments])
  // kanban columns line up and grow to hold their cards, as shown (flow/kanbanAlign.ts); what a hidden frame holds is not
  // drawn at all, the frame collapsed to its header (flow/hiddenFrames.ts); geometry for drags, drops and resizes is read from this too
  const laid = useMemo(() => (shown ? drawnBoard(alignKanban(shown)) : shown), [shown])
  // the agent-change wash (pulse) is laid over the nodes below (shownNodes), so its coming and going (1.2 s later)
  // does not rebuild the whole flow graph — only the washed nodes change
  // how each thread is drawn, computed once per change (flow/notesView.ts); the same Map while it says the same, so
  // starting or ending an edit that changes nothing here does not rebuild the flow graph
  const shownRef = useRef(NO_COMMENTS)
  // a thread the agent (or someone else) resolves while it is open here stays, in its resolved look, until it is hidden:
  // a reply may be half typed in it. Decided while rendering, before the card could be taken away. One resolved here goes.
  const resolvedIds = useMemo(() => new Set(board ? resolvedThreads(board).map((r) => r.id) : []), [board])
  const [knownResolved, setKnownResolved] = useState<ReadonlySet<string> | null>(null)
  const known = board ? resolvedIds : null
  if (known === null ? knownResolved !== null : !knownResolved || known.size !== knownResolved.size || [...known].some((i) => !knownResolved.has(i))) {
    setKnownResolved(known)
    for (const i of knownResolved ?? []) if (!known?.has(i)) store.resolvedHere.delete(i)
    const kept = known && knownResolved ? [...known].filter((i) => !knownResolved.has(i) && !store.resolvedHere.has(i) && shownRef.current.get(i) === 'open') : []
    const gone = new Set([...(known ?? [])].filter((i) => !knownResolved?.has(i) && store.resolvedHere.has(i)))
    if (kept.length || [...gone].some((i) => expandedNotes.has(i))) setExpandedNotes((prev) => new Set([...[...prev].filter((i) => !gone.has(i)), ...kept]))
  }
  const commentsShown = useMemo(() => {
    const next = laid ? notesShown(laid, { mode: notesMode, annotations: annotationsMode, todos: todosMode, open: openComments, expanded: expandedNotes, editing: editingId }) : NO_COMMENTS
    if (sameShown(shownRef.current, next)) return shownRef.current
    return (shownRef.current = next)
  }, [laid, notesMode, annotationsMode, todosMode, openComments, expandedNotes, editingId])
  // the annotation pins and TODO markers on every item, once per board change (flow/annotationsView.ts): node data, so
  // only the items whose marks changed are drawn again
  const marks = useMemo(() => (laid ? marksByTarget(laid, { annotations: annotationsMode, todos: todosMode }) : NO_MARKS), [laid, annotationsMode, todosMode])
  const derived = useMemo(() => (laid ? boardToFlow(laid, NO_PULSE, commentsShown, { show: wireView.catchAll, expanded: expandedWires }, marks) : { nodes: [], edges: [] as Edge[] }), [laid, commentsShown, wireView.catchAll, expandedWires, marks])
  const hasCatchAll = useMemo(() => (board ? catchAllWires(board).size > 0 : false), [board])
  const anyComments = useMemo(() => (board ? hasComments(board) : false), [board])
  const anyAnnotations = useMemo(() => (board ? hasAnnotations(board) : false), [board])
  const anyTodos = useMemo(() => (board ? hasTodos(board) : false), [board])
  useEffect(() => {
    const card = cardWhenDrawn.current && derived.nodes.some((n) => n.id === cardWhenDrawn.current) ? cardWhenDrawn.current : null
    if (card) cardWhenDrawn.current = null
    // a node or wire that says the same as before stays the same object (flow/reuse.ts), so React Flow re-measures
    // and re-renders only what the change touched
    setNodes((prev) => {
      const sel = card ? new Set([card]) : new Set(prev.filter((n) => n.selected).map((n) => n.id))
      const next = reuse(prev, derived.nodes.map((n) => ({ ...n, selected: sel.has(n.id) })), sameNode)
      // reuse keeps an earlier node whatever its `selected`: the card is selected alone
      return card ? next.map((n) => (Boolean(n.selected) === sel.has(n.id) ? n : { ...n, selected: sel.has(n.id) })) : next
    })
    setEdges((prev) => {
      const sel = card ? new Set<string>() : new Set(prev.filter((e) => e.selected).map((e) => e.id))
      const next = reuse(prev, derived.edges.map((e) => ({ ...e, selected: sel.has(e.id) || e.id === selectWhenDrawn.current })), sameEdge)
      return card ? next.map((e) => (e.selected ? { ...e, selected: false } : e)) : next
    })
    if (card) setSelectedIds([card])
    // a wire just drawn is selected once it exists, so the panel can ask which event it is
    const drawn = selectWhenDrawn.current
    if (drawn && derived.edges.some((e) => e.id === drawn)) {
      selectWhenDrawn.current = null
      setSelectedIds([drawn])
    }
  }, [derived])

  // a link under the pointer in the side panel lights up the item(s) it points at on the board
  const [panelHover, setPanelHover] = useState<string[]>([])
  const onHoverItems = useCallback((ids: string[]) => setPanelHover((prev) => (prev.length === ids.length && prev.every((x, i) => x === ids[i]) ? prev : ids)), [])
  // annotations, drafts and TODOs (flow/annotationsView.ts; a UI mock's callouts, docs/diagrams.md §6c): a marker under
  // the pointer lights its card through panelHover, a card under the pointer outlines its marker; only the item holding
  // that marker gets a new node (`markLit`, and `calloutLit` for a UI mock element's numbered pin)
  const [cardHover, setCardHover] = useState<string | null>(null)
  const litPins = useMemo(() => litMarks(board ?? undefined, cardHover ? [...panelHover, cardHover] : panelHover), [board, panelHover, cardHover])
  // a marker or card that goes away under the pointer (Shift+N / A / T) never says it was left: nothing stays lit
  useEffect(() => {
    setCardHover(null)
    onHoverItems([])
  }, [notesMode, annotationsMode, todosMode, onHoverItems])
  // "show it on the board" from a panel link: the view moves there and the item flashes for a moment
  const [flashIds, setFlashIds] = useState<string[]>([])
  const hasTraces = useMemo(() => (board ? Object.values(board.items).some((it) => it.type === 'arrow' && it.role === 'trace') : false), [board])
  const traceBadges = useMemo(() => (laid && hasTraces && traceView.badges ? traceCounts(laid, traceView) : undefined), [laid, hasTraces, traceView])
  // the elements pointing at which changes what is drawn: an end of a trace while the trace view follows the
  // selection (faded / selected / bundled), and a domain story's work objects; a hover anywhere else is not tracked,
  // so it does not re-render the board (the view would come out the same)
  const hoverable = useMemo(() => {
    const out = new Set<string>()
    if (!board) return out
    const traces = hasTraces && traceView.mode !== 'all' && traceView.mode !== 'none'
    for (const it of Object.values(board.items)) {
      if (it.data?.ds === 'object') out.add(it.id)
      else if (traces && it.type === 'arrow' && it.role === 'trace') {
        if (it.from) out.add(it.from)
        if (it.to) out.add(it.to)
      }
    }
    return out
  }, [board, hasTraces, traceView.mode])
  // a domain story draws one work object once per sentence: selecting or pointing at one lights up the others
  const sameObject = useMemo(() => {
    const out = new Set<string>()
    if (board) for (const id of hoverId ? [...selectedIds, hoverId] : selectedIds) for (const o of sameWorkObject(board, board.items[id])) out.add(o.id)
    // a legend's category: everything it marks
    for (const id of selectedIds) {
      const it = board?.items[id]
      if (board && it && isHighlightLegend(it)) for (const h of highlightsOf(it.data)) for (const m of highlightMembers(board, it, h.id)) for (const i of m.ids) out.add(i)
    }
    return out
  }, [board, selectedIds, hoverId])
  // nodes the agent touched a moment ago get the wash: an item itself, or a thread's root for any message in it
  const pulsed = useMemo(() => {
    const out = new Set<string>()
    if (board) for (const id of pulse) out.add(board.items[id]?.type === 'comment' ? (threadRoot(board, id)?.id ?? id) : id)
    return out
  }, [board, pulse])
  const shownNodes = useMemo(() => {
    const unsaved = store.unsaved
    if (!panelHover.length && !flashIds.length && !traceBadges?.size && !sameObject.size && !pulsed.size && !litPins.size && !unsaved.size) return nodes
    const on = new Set([...panelHover, ...flashIds])
    return nodes.map((n) => {
      const count = traceBadges?.get(n.id)
      // an edit the canvas has not got yet (offline): marked until it is saved
      if (unsaved.has(n.id)) n = { ...n, className: `${n.className ?? ''} unsaved`, domAttributes: { ...n.domAttributes, title: 'Not saved yet' } }
      if (pulsed.has(n.id)) n = { ...n, data: { ...n.data, pulse: true } }
      const lit = litPins.get(n.id)
      if (lit !== undefined) n = { ...n, data: { ...n.data, markLit: lit.card, ...(lit.n !== undefined ? { calloutLit: lit.n } : {}) } }
      if (sameObject.has(n.id)) n = { ...n, className: `${n.className ?? ''} same-object` }
      if (!on.has(n.id) && !count) return n
      // the badge is drawn by CSS from the count (styles.css .has-traces), so every kind of node gets it
      return { ...n, className: `${n.className ?? ''}${on.has(n.id) ? ' panel-hover' : ''}${count ? ' has-traces' : ''}`, ...(count ? { style: { ...n.style, '--trace-badge': `"↗ ${count}"` } as CSSProperties } : {}) }
    })
  }, [nodes, panelHover, flashIds, traceBadges, sameObject, pulsed, litPins, store.unsaved])

  // owns / delegates wires are agent relations, not events: faint unless one of their ends is selected (docs/studio.md §7)
  const shownEdges = useMemo(() => {
    // only workflow diagrams draw owns / delegates wires, on a workflow board or in a workflow frame
    if (!board) return edges
    const sel = new Set(selectedIds)
    const hover = new Set([...panelHover, ...flashIds])
    // the viewer's wire mode (flow/catchAll.ts applyWireMode): hidden wires are not drawn, so a copied image follows too
    const traced = hasTraces ? applyTraceView(edges, traceView, hoverId ? [...selectedIds, hoverId] : selectedIds, board, openBundles) : edges
    return applyWireMode(traced, wireView.mode, selectedIds, board).map((e) => {
      const role = board.items[e.id]?.role
      const lit = (hover.has(e.id) ? ' panel-hover' : '') + (store.unsaved.has(e.id) ? ' unsaved' : '')
      if (role !== 'owns' && role !== 'delegates') return lit ? { ...e, className: `${e.className ?? ''}${lit}` } : e
      const on = e.selected || sel.has(e.source) || sel.has(e.target)
      return { ...e, className: (on ? 'wire-agent on' : 'wire-agent') + lit }
    })
  }, [board, edges, selectedIds, panelHover, flashIds, wireView.mode, hasTraces, traceView, hoverId, openBundles, store.unsaved])

  // a domain story being replayed (flow/replay.ts): only this viewer's view changes, nothing is stored
  const replayView = useReplay()
  const replayModel = useMemo(() => (replayView && laid ? buildReplay(laid, replayView.frameId) : undefined), [laid, replayView?.frameId])
  const played = useMemo(() => applyReplay(shownNodes, shownEdges, replayModel, replayView), [shownNodes, shownEdges, replayModel, replayView])
  const replayOn = useRef(false)
  replayOn.current = Boolean(replayView && replayModel?.steps.length)
  useEffect(() => {
    // a story that lost its sentences (or its frame) stops; a shorter one keeps its step inside the story
    if (replayView && replayModel && !replayModel.steps.length) replay.stop()
    else if (replayView && replayModel && replayView.step > replayModel.steps.length) replay.update({ step: replayModel.steps.length })
  }, [replayView, replayModel])
  useEffect(() => () => replay.stop(), [id])

  // a UI mock being played (flow/uiPlay.ts): the same — this viewer's view only; a replay and a play never run together
  const playState = usePlay()
  const playModel = useMemo(() => (playState && laid ? buildPlay(laid, playState.frameId) : undefined), [laid, playState?.frameId])
  const playedUi = useMemo(() => applyPlay(played.nodes, played.edges, playModel, playState), [played, playModel, playState])
  const playOn = useRef(false)
  playOn.current = Boolean(playState && playModel?.screens.length)
  useEffect(() => {
    // the first screen when play starts; a redraw that lost the screen on view goes back to one that exists, or stops
    if (!playState || !playModel) return
    const next = reconcilePlay(playModel, playState)
    if (!next) play.stop()
    else if (next !== playState) play.set(next)
  }, [playState, playModel])
  useEffect(() => {
    if (playState) replay.stop()
  }, [playState?.frameId])
  useEffect(() => {
    if (replayView) play.stop()
  }, [replayView?.frameId])
  useEffect(() => () => play.stop(), [id])
  // the screen on view while a mock plays: a click on the paper inside it led nowhere (Play's hint, below)
  const playScreen = useRef<Item | undefined>(undefined)
  playScreen.current = playOn.current && playState ? laid?.items[playState.screen] : undefined

  // Clickable (flow/clickableView.ts): every UI mock element a click leads from, outlined and tagged with its screen,
  // for this viewer only; in the frame being played Play's own look wins — its hint flashes the screen's hotspots
  // for a moment after a click that led nowhere, whether the switch is on or not
  const clickOn = useClickable()
  const hinting = useClickHint()
  const allClickTags = useMemo(() => (clickOn && laid ? boardClickTags(laid) : NO_CLICK_TAGS), [clickOn, laid])
  const hintIds = useMemo(() => {
    if (!hinting || !laid || !playModel || !playState) return undefined
    return [...clickTags(laid, playModel).keys()].filter((i) => playModel.screenOf.get(i) === playState.screen)
  }, [hinting, laid, playModel, playState?.screen])
  const playedFrame = playState && playModel?.screens.length ? playModel.screenOf : undefined
  const clickLook = useMemo(() => clickLooks(allClickTags, { on: clickOn, played: playedFrame, hint: hintIds }), [allClickTags, clickOn, playedFrame, hintIds])
  const clickCache = useRef(new WeakMap<ItemNode, { look: ClickOn; out: ItemNode }>())
  const phone = usePhone()
  const heldCache = useRef(new WeakMap<ItemNode, ItemNode>())
  const viewNodes = useMemo(() => holdUnselected(applyClickable(playedUi.nodes, clickLook, clickCache.current), phone || isTouch(), heldCache.current, phone && !panelOpen), [playedUi.nodes, clickLook, phone, panelOpen])

  // ---- rubber band (flow/bandSelect.ts): a band drawn inside a frame selects the items in it, not the frame; Shift adds
  const rf = useStoreApi()
  // too small to press a link in a text: a finger means the card (inspector.css .far-out)
  const farOut = useStore((s) => s.transform[2] < LINK_ZOOM)
  const band = useRef<{ before: string[]; additive: boolean } | null>(null)
  const pointerAt = useRef<{ x: number; y: number } | null>(null)
  const pressed = useRef<{ before: string[]; additive: boolean; touch?: boolean }>({ before: [], additive: false })
  const onNodesChange = useCallback(
    (changes: NodeChange<ItemNode>[]) => {
      const b = band.current
      const start = rf.getState().userSelectionRect
      if (!b || !pointerAt.current || !start || !laid || !changes.some((c) => c.type === 'select')) {
        setNodes((ns) => applyNodeChanges(changes, ns))
        return
      }
      // the band in board coordinates: from where the drag began (startX/Y are flow coordinates) to the pointer
      const rect = rectBetween({ x: start.startX, y: start.startY }, flow.screenToFlowPosition(pointerAt.current))
      setNodes((ns) => {
        const next = applyNodeChanges(changes, ns)
        const info = new Map<string, BandNode>()
        for (const n of next) {
          const it = laid.items[n.id]
          if (it) info.set(n.id, { id: n.id, container: isContainer(it), rect: { x: it.x, y: it.y, w: it.w, h: it.h } })
        }
        const keep = bandSelection(next.filter((n) => n.selected).map((n) => n.id), info, rect, b.before, b.additive)
        return next.map((n) => (Boolean(n.selected) === keep.has(n.id) ? n : { ...n, selected: keep.has(n.id) }))
      })
    },
    [rf, laid, flow],
  )
  const onSelectionStart = useCallback(() => {
    band.current = pressed.current
    if (!band.current.additive) return
    // React Flow clears the selection when a band starts; with Shift the earlier selection stays
    const before = new Set(band.current.before)
    setNodes((ns) => ns.map((n) => (before.has(n.id) && !n.selected ? { ...n, selected: true } : n)))
  }, [])
  const onSelectionEnd = useCallback(() => {
    band.current = null
  }, [])
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((es) => applyEdgeChanges(changes, es))
  }, [])

  const onSelectionChange = useCallback(({ nodes: sel, edges: selE }: OnSelectionChangeParams) => {
    setSelectedIds([...sel.map((n) => n.id), ...selE.map((e) => e.id)])
  }, [])

  const select = useCallback(
    (ids: string[]) => {
      setSelectedIds(ids)
      const set = new Set(ids)
      setNodes((ns) => ns.map((n) => ({ ...n, selected: set.has(n.id) })))
      setEdges((es) => es.map((e) => ({ ...e, selected: set.has(e.id) })))
    },
    [],
  )

  // the margin for showing these items (none: the whole board) above a phone's panel, clear of the corner buttons too
  const aroundCovers = useCallback(
    (ids?: string[], max?: number) => {
      const { low, head } = covered()
      if (!low) return undefined
      const { width, height, minZoom, maxZoom } = rf.getState()
      const shown = flow.getNodes().filter((n) => !n.hidden && (!ids || ids.includes(n.id)))
      const box = (ns: Node[]) => {
        const b = flow.getNodesBounds(ns)
        return { x: b.x, y: b.y, w: b.width, h: b.height }
      }
      const pane = wrapRef.current?.querySelector('.react-flow')?.getBoundingClientRect()
      const buttons = [...(wrapRef.current?.querySelectorAll('.react-flow__controls-fitview, .view-toggle') ?? [])].map((e) => e.getBoundingClientRect()).filter((r) => r.width)
      const [left, top] = [Math.min(...buttons.map((r) => r.left)), Math.min(...buttons.map((r) => r.top))]
      const cover = pane && buttons.length ? { x: left - pane.left, y: top - pane.top, w: Math.max(...buttons.map((r) => r.right)) - left, h: Math.max(...buttons.map((r) => r.bottom)) - top } : undefined
      const inside = shown.filter((n) => shown.length === 1 || !isContainer((n as ItemNode).data.item))
      return aboveClear(box(shown), inside.map((n) => box([n])), { w: width, h: height }, abovePanel(low, head), cover, { min: minZoom, max: max ?? maxZoom })
    },
    [flow, rf, covered],
  )
  // every jump below marks where the view was, so ⌥← can bring it back (flow/viewHistory.ts)
  const views = useViewHistory()
  const locate = useCallback(
    (ids: string[]) => {
      if (!ids.length) return
      views.mark()
      flow.fitView({ nodes: ids.map((i) => ({ id: i })), padding: aroundCovers(ids, 1.2) ?? 0.4, duration: glide(300), maxZoom: 1.2 })
    },
    [flow, aroundCovers, views],
  )
  // A phone's view of a structure before the panel opened on it, to go back to when it closes; `movedOn`: the structure whose
  // view was moved by hand since, which is left as the person has it. After a jump to another, that one is shown whole.
  const movedFrom = useRef<Viewport>({ x: 0, y: 0, zoom: 1 })
  const movedOn = useRef<string>(undefined)
  const viewBefore = useRef<{ frame: string; view: Viewport } | null>(null)
  const [showWhole, setShowWhole] = useState<{ id: string; n: number }>()
  /** the frame of the structure that is selected, or has the one selected card */
  const structureSelected = useCallback(
    (ids: string[]) => {
      const d = board && ids.length === 1 ? diagramOf(board, board.items[ids[0]]) : undefined
      return d?.kind === 'structure' ? d.frame?.id : undefined
    },
    [board],
  )
  // the diagram a phone was taken to, which is not selected (landing.ts): the panel is about it while nothing is selected
  const [shownFrame, setShownFrame] = useState<string>()
  const aboutIds = useMemo(() => (selectedIds.length || !phone || !shownFrame || !board?.items[shownFrame] ? selectedIds : [shownFrame]), [selectedIds, phone, shownFrame, board])
  /** the view has gone to these items by itself */
  const landOn = useCallback(
    (ids: string[]) => {
      const to = board ? landing(board, ids, isPhone()) : { select: ids }
      if (to.about) setShownFrame(to.about)
      select(to.select)
    },
    [board, select],
  )
  // A structure's card on a phone, with the cards it is connected to: above the panel, large enough to read where there is
  // room. All of them in sight already: nothing moves, unless the panel has only just opened over them.
  const [around, setAround] = useState<{ id: string; opened: boolean; n: number }>()
  const showAround = useCallback((id: string, opened: boolean) => setAround((a) => ({ id, opened, n: (a?.n ?? 0) + 1 })), [])
  // once the panel is open, and the corner buttons are gone for it
  useEffect(() => {
    if (!around || !board || replay.get()) return
    const ids = withNeighbours(board, around.id)
    const nodes = flow.getNodes().filter((n) => ids.includes(n.id) && !n.hidden)
    if (!nodes.length) return
    const { width, height, transform } = rf.getState()
    const [x, y, zoom] = transform
    const { low, head } = covered()
    const boxes = nodes.map((n) => {
      const b = flow.getNodesBounds([n])
      return { x: b.x, y: b.y, w: b.width, h: b.height }
    })
    if (!around.opened) {
      if (allShown(boxes, { x, y, zoom }, { w: width, h: height }, abovePanel(low, head))) return
      ignoreSecondTap() // another card is under the finger by then
      views.mark()
    }
    const max = Math.max(zoom, 0.8)
    void flow.fitView({ nodes: nodes.map((n) => ({ id: n.id })), padding: aroundCovers(ids, max) ?? 0.2, duration: glide(300), maxZoom: max })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [around])
  // the panel opened on a phone: what is selected (or `about`) is moved out from under it, at the zoom it had
  const openPanel = useCallback(
    (open: boolean, about?: string) => {
      setPanelOpen(open)
      const ids = about ? [about] : aboutIds
      const on = isPhone() ? structureSelected(ids) : undefined
      const frame = open || !isPhone() ? on : openedOn(ids, on, viewBefore.current?.frame)
      if (open) {
        viewBefore.current = frame ? { frame, view: flow.getViewport() } : null
        movedOn.current = undefined
      } else if (frame) {
        // a card left selected would keep the others dim; Panel is then about its structure
        select([])
        setShownFrame(on)
        if (movedOn.current !== frame) {
          if (viewBefore.current?.frame === frame) void flow.setViewport(viewBefore.current.view, { duration: glide(300) })
          else setShowWhole((s) => ({ id: frame, n: (s?.n ?? 0) + 1 }))
        }
        viewBefore.current = null
      }
      if (open && frame && !replay.get() && structureOf(board?.items[ids[0]])?.part === 'node') return showAround(ids[0], true)
      const high = slotRef.current?.offsetHeight ?? 0
      const chosen = flow.getNodes().filter((n) => ids.includes(n.id) && !n.hidden)
      // a story being told moves the view itself (ReplayBar)
      if (!open || !isPhone() || !high || !chosen.length || replay.get()) return
      const { height, transform } = rf.getState()
      const [, y, zoom] = transform
      const box = flow.getNodesBounds(chosen)
      if ((box.y + box.height) * zoom + y > height - high) flow.setCenter(box.x + box.width / 2, box.y + box.height / 2 + high / 2 / zoom, { zoom, duration: 300 })
    },
    [board, flow, rf, structureSelected, aboutIds, select, showAround],
  )
  // the whole board in view, nothing of it under the minimap (a frame's empty corner may be): flow/fitAround.ts
  /** the minimap's place on the board; undefined on a phone, which does not show it (no size) */
  const mapBox = useCallback(() => {
    const pane = wrapRef.current?.querySelector('.react-flow')?.getBoundingClientRect()
    const map = wrapRef.current?.querySelector('.react-flow__minimap')?.getBoundingClientRect()
    return pane && map?.width ? { x: map.left - pane.left, y: map.top - pane.top, w: map.width, h: map.height } : undefined
  }, [])
  const clearOfMap = useCallback(
    (ids?: string[], max?: number) => {
      const { width, height, minZoom, maxZoom } = rf.getState()
      const map = mapBox()
      // after a jump the Back button stands on the minimap, up to 260 px wide (link-back.css)
      const cover = map && ids && backShown.current ? { ...map, y: map.y - BACK_ROW, w: Math.max(map.w, 262), h: map.h + BACK_ROW } : map
      const all = flow.getNodes().filter((n) => !n.hidden)
      const shown = ids ? all.filter((n) => ids.includes(n.id) || (n.parentId && ids.includes(n.parentId))) : all
      const box = (ns: Node[]) => {
        const b = flow.getNodesBounds(ns)
        return { x: b.x, y: b.y, w: b.width, h: b.height }
      }
      return cover ? fitPadding(box(shown), shown.filter((n) => !isContainer((n as ItemNode).data.item)).map((n) => box([n])), { w: width, h: height }, cover, { min: minZoom, max: max ?? maxZoom }) : FIT_PADDING
    },
    [flow, rf, mapBox],
  )
  /** On a phone with the panel closed, a whole structure goes below what is said over it (components/StructureHint.tsx) and
   *  clear of the corner buttons. */
  const belowHint = useCallback(
    (frame: string) => {
      if (!board || !isPhone()) return undefined
      const { width, height, minZoom, maxZoom } = rf.getState()
      const box = (ns: Node[]) => {
        const b = flow.getNodesBounds(ns)
        return { x: b.x, y: b.y, w: b.width, h: b.height }
      }
      const pane = wrapRef.current?.querySelector('.react-flow')?.getBoundingClientRect()
      const corner = [...(wrapRef.current?.querySelectorAll('.react-flow__controls, .view-toggle, .link-back') ?? [])].map((e) => e.getBoundingClientRect()).filter((r) => r.width)
      const [left, top] = [Math.min(...corner.map((r) => r.left)), Math.min(...corner.map((r) => r.top))]
      const cover = pane && corner.length ? { x: left - pane.left, y: top - pane.top, w: pane.right - left, h: pane.bottom - top } : undefined
      const inside = flow.getNodes().filter((n) => !n.hidden && !isContainer((n as ItemNode).data.item) && diagramOf(board, board.items[n.id])?.frame?.id === frame)
      return aboveClear(box(flow.getNodes().filter((n) => n.id === frame)), inside.map((n) => box([n])), { w: width, h: height }, HINT_PADDING, cover, { min: minZoom, max: Math.min(maxZoom, 1.2) })
    },
    [board, flow, rf],
  )
  // once the panel is gone and the corner buttons have come down from above it, so the whole screen is there for it
  useEffect(() => {
    if (!showWhole) return
    let gone = false
    const corner = [...(wrapRef.current?.querySelectorAll('.react-flow__panel') ?? [])].flatMap((e) => e.getAnimations())
    void Promise.allSettled(corner.map((a) => a.finished)).then(() => {
      if (!gone && !openNow.current) void flow.fitView({ nodes: [{ id: showWhole.id }], padding: belowHint(showWhole.id), duration: glide(300), maxZoom: 1.2 })
    })
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showWhole])
  const fitAll = useCallback(
    (duration?: number) => void flow.fitView({ padding: aroundCovers() ?? clearOfMap(), duration }),
    [flow, aroundCovers, clearOfMap],
  )
  // a jump to something a hidden frame holds lands on that frame, collapsed, and says so (flow/hiddenFrames.ts)
  const throughHidden = useCallback(
    (ids: string[]) => {
      if (!board) return ids
      const t = drawnTargets(board, ids)
      if (t.hiddenIn.length) store.toast(hiddenToast(t.hiddenIn), 'info', { ms: MISSING_MS })
      return t.ids
    },
    [board, store],
  )
  /** the whole item is on screen, in the part of the board nothing lies over */
  const inView = (iid: string) => {
    const n = flow.getNodes().filter((x) => x.id === iid && !x.hidden)
    if (!n.length) return false
    const { width, height, transform } = rf.getState()
    const [x, y, zoom] = transform
    const b = flow.getNodesBounds(n)
    const [left, top, right, bottom] = [b.x * zoom + x, b.y * zoom + y, (b.x + b.width) * zoom + x, (b.y + b.height) * zoom + y]
    const map = mapBox()
    if (map && left < map.x + map.w && right > map.x && top < map.y + map.h && bottom > map.y) return false
    return left >= 0 && top >= 0 && right <= width && bottom <= height
  }
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flash = useCallback((ids: string[]) => {
    setFlashIds(ids)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlashIds([]), 1600)
  }, [])
  const reveal = useCallback(
    (asked: string[]) => {
      if (!board) return
      const ids = throughHidden(asked)
      // a wire is shown by its two ends; a block by itself
      const nodesOf = ids.flatMap((i) => (board.items[i]?.type === 'arrow' ? [board.items[i].from, board.items[i].to].filter((x): x is string => !!x) : [i]))
      locate(nodesOf)
      flash(ids)
    },
    [board, flash, locate, throughHidden],
  )

  // Option+click (or the menu's "Click → …") on a UI mock element a click leads from, outside Play: do that click — the view
  // goes to the screen it leads to and flashes it; ⌥ ← comes back (the jump is a view of the history, like a panel link)
  const clickThrough = useCallback(
    (to: { id: string; name: string }) => {
      reveal([to.id])
      store.toast(`→ ${to.name} (⌥ ← back)`)
    },
    [reveal, store],
  )
  // Zoomed out on a phone a legend is too small to hit: a tap on it or just beside it opens the panel at the story's
  // highlights, all of them (docs/canvas.md "On a phone"). Read when tapped: the view has moved since it was drawn.
  const [showHighlights, setShowHighlights] = useState<{ id: string; n: number; checks?: boolean }>()
  const openHighlights = useCallback(
    (frame: string, checks?: boolean) => {
      ignoreSecondTap()
      landOn([frame])
      setPanelOpen(true)
      setShowSelected((n) => n + 1)
      setShowHighlights((s) => ({ id: frame, n: (s?.n ?? 0) + 1, checks }))
    },
    [landOn],
  )
  const openChecks = useCallback((frame: string) => openHighlights(frame, true), [openHighlights])
  const legendTapped = (e: ReactMouseEvent): string | undefined => {
    const pane = wrapRef.current?.querySelector('.react-flow')?.getBoundingClientRect()
    const [x, y, zoom] = rf.getState().transform
    if (!board || !pane || !isPhone() || zoom >= LINK_ZOOM || replay.get() || play.get()) return undefined
    const byFrame = new Map<string, Node[]>()
    for (const n of flow.getNodes()) {
      const it = board.items[n.id]
      if (!n.hidden && it?.parent && isHighlightLegend(it)) byFrame.set(it.parent, [...(byFrame.get(it.parent) ?? []), n])
    }
    const legends = [...byFrame].map(([id, ns]) => {
      const b = flow.getNodesBounds(ns)
      const [left, top] = [pane.left + x + b.x * zoom, pane.top + y + b.y * zoom]
      return { id, rect: { left, top, right: left + b.width * zoom, bottom: top + b.height * zoom } }
    })
    return legendAt(legends, e.clientX, e.clientY)
  }
  const onNodeClick = useCallback(
    (e: ReactMouseEvent, node: Node) => {
      const it = board?.items[node.id]
      // an element beside a legend is meant itself; a frame's paper is not
      const story = it && (isHighlightLegend(it) || isContainer(it)) && tool === 'select' ? legendTapped(e) : undefined
      if (story) return openHighlights(story)
      // what a legend's category marks is listed in the panel, which a phone keeps closed
      if (isPhone() && !e.metaKey && !e.ctrlKey && !e.shiftKey && isHighlightLegend(board?.items[node.id])) {
        setPanelOpen(true)
        setShowSelected((n) => n + 1)
      }
      // a structure's cards are too small to read on a phone: a tap on one opens the panel on it. With the panel open the
      // tap changes what it shows, and the view only when a card it is connected to is out of sight.
      if (isPhone() && tool === 'select' && !play.get() && !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && structureOf(it)?.part === 'node') {
        if (openNow.current) showAround(node.id, false)
        else {
          ignoreSecondTap()
          openPanel(true, node.id)
          setShowSelected((n) => n + 1)
        }
      }
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || !board || play.get()) return
      const to = clickTargetOf(board, board.items[node.id])
      if (to) clickThrough(to)
    },
    [board, clickThrough, openHighlights, openPanel, showAround, tool],
  )

  // "Take me there": fit the view to these items and select them (the palette, ?frame= links, canvas_focus); on a phone a
  // whole diagram is shown without selecting it (landing.ts).
  // No ids = a legacy board's whole diagram → fit everything.
  const goTo = useCallback(
    (ids: string[]) => {
      const known = throughHidden(ids.filter((i) => board?.items[i]))
      views.mark()
      if (!known.length) {
        fitAll(300)
        return
      }
      landOn(known)
      // a structure's legend is at the foot of its frame, where the minimap would lie over it
      const structure = known.length === 1 && diagramOf(board!, board!.items[known[0]])?.kind === 'structure' && board!.items[known[0]].type === 'frame'
      flow.fitView({ nodes: known.map((i) => ({ id: i })), padding: aroundCovers(known, 1.2) ?? (structure ? (belowHint(known[0]) ?? clearOfMap(known, 1.2)) : 0.2), duration: glide(350), maxZoom: 1.2 })
    },
    [board, fitAll, flow, landOn, aroundCovers, belowHint, clearOfMap, views, throughHidden],
  )
  // once the panel is open, so the story is shown above it
  useEffect(() => {
    if (showHighlights) goTo([showHighlights.id])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showHighlights])
  const goToRequest = useCallback(
    (r: FocusRequest) => {
      goTo(r.ids)
      store.clearFocus()
    },
    [goTo, store],
  )

  // ---- gestures → ops
  const onNodeDragStop = useCallback(
    (_: unknown, node: Node, dragged: Node[]) => {
      if (!board) return
      const patches = new Map<string, ItemPatch>()
      const moved = dragged.length ? dragged : [node]
      for (const n of moved) {
        const it = board.items[n.id]
        if (!it) continue
        // n.position is relative to its React Flow parent (which mirrors it.parent)
        const abs = absolutePosition(laid ?? board, n.id, n.position)
        const patch: ItemPatch = {}
        if (Math.round(abs.x) !== Math.round(it.x) || Math.round(abs.y) !== Math.round(it.y)) {
          patch.x = Math.round(abs.x)
          patch.y = Math.round(abs.y)
        }
        // comments never join a frame or lane: they belong to their target (an old `parent` on one is ignored)
        if (it.type !== 'comment' && it.type !== 'frame' && it.type !== 'lane') {
          // re-parent when the item's centre lands in a different container
          const cx = abs.x + it.w / 2
          const cy = abs.y + it.h / 2
          const container = containerAt(laid ?? board, cx, cy, n.id)
          const nextParent = container?.id
          if ((it.parent ?? undefined) !== nextParent) patch.parent = nextParent ?? null
        }
        if (Object.keys(patch).length) patches.set(n.id, patch)
      }
      // a container carries everything inside it; the model's coordinates are absolute
      for (const [cid, p] of [...patches]) {
        const c = board.items[cid]
        if (!c || !isContainer(c) || p.x === undefined || p.y === undefined) continue
        const dx = p.x - c.x
        const dy = p.y - c.y
        for (const it of Object.values(board.items)) {
          if (it.type === 'comment' || !isInside(board, it.id, cid) || patches.get(it.id)?.x !== undefined) continue
          patches.set(it.id, { ...patches.get(it.id), x: it.x + dx, y: it.y + dy })
        }
      }
      // a dropped kanban column snaps into its place in the row (and the others make room)
      if (moved.some((m) => board.items[m.id]?.type === 'lane' && board.items[m.id]?.role === 'column')) {
        const after: Board = { ...board, items: { ...board.items } }
        for (const [id, { parent, ...p }] of patches) after.items[id] = { ...after.items[id], ...p, ...(parent !== undefined ? { parent: parent ?? undefined } : {}) }
        for (const { id, patch } of snapColumns(board, after, moved.map((m) => m.id))) patches.set(id, { ...patches.get(id), ...patch })
      }
      const ops: Op[] = [...patches].map(([id, patch]) => ({ kind: 'update', id, patch }))
      const names = moved.map((m) => board.items[m.id]?.text?.trim()).filter(Boolean)
      void commit(ops, moved.length === 1 ? `moved ${names[0] ? `'${names[0].slice(0, 40)}'` : 'an item'}` : `moved ${moved.length} items`)
    },
    [board, laid, commit],
  )

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return
      // on a workflow board a wire between two steps is a proposed subscription (docs/studio.md §7)
      const flow = board && isWorkflowScope(board, board.items[c.source]) && isWorkflowScope(board, board.items[c.target]) ? addWire(board, c.source, c.target, new Date().toISOString()) : undefined
      const item = makeItem({ type: 'arrow', x: 0, y: 0, w: 0, h: 0, from: c.source, to: c.target, data: { ...sides(c), ...flow?.data }, ...(flow ? { role: flow.role } : {}) })
      if (flow) selectWhenDrawn.current = item.id
      void commit([{ kind: 'add', item }], flow ? 'proposed a new wire' : 'connected two items')
    },
    [board, commit],
  )

  const onReconnect = useCallback(
    (old: Edge, c: Connection) => {
      const it = board?.items[old.id]
      if (!it || !c.source || !c.target || c.source === c.target) return
      const data = { ...it.data, ...sides(c) }
      if (c.source === it.from && c.target === it.to && JSON.stringify(data) === JSON.stringify(it.data ?? {})) return
      if (isFlowWire(board, it) && (c.source !== it.from || c.target !== it.to)) {
        const op = rewireOp(board, it, c.source, c.target, sides(c), new Date().toISOString())
        if (op) return void commit([op], 'proposed a rewire')
      }
      void commit([{ kind: 'update', id: it.id, patch: { from: c.source, to: c.target, data } }], 'reconnected an arrow')
    },
    [board, commit],
  )

  const centre = useCallback(() => {
    const el = wrapRef.current
    const w = el?.clientWidth ?? 800
    const h = el?.clientHeight ?? 600
    const p = flow.screenToFlowPosition({
      x: (el?.getBoundingClientRect().left ?? 0) + w / 2,
      y: (el?.getBoundingClientRect().top ?? 0) + h / 2,
    })
    return { x: snap(p.x), y: snap(p.y) }
  }, [flow])

  /** Add a sticky / text / frame, centred at `at` (flow coords) or the viewport centre, and start editing it. */
  const addItem = useCallback(
    (kind: 'sticky' | 'text' | 'frame', at?: { x: number; y: number }) => {
      if (!board) return
      const c = at ?? centre()
      const jitter = at ? 0 : (Object.keys(board.items).length % 5) * 12
      let item: Item
      if (kind === 'sticky') item = makeItem({ type: 'sticky', x: snap(c.x - 60 + jitter), y: snap(c.y - 60 + jitter), w: 120, h: 120, color, text: '' })
      else if (kind === 'text') item = makeItem({ type: 'text', x: snap(c.x - 80 + jitter), y: snap(c.y - 14 + jitter), w: 200, h: 32, text: '' })
      else item = makeItem({ type: 'frame', x: snap(c.x - 200 + jitter), y: snap(c.y - 140 + jitter), w: 400, h: 280, text: 'Frame' })
      // the board as drawn: the empty paper a collapsed frame used to cover is not inside it
      const parent = kind !== 'frame' ? containerAt(laid ?? board, item.x + item.w / 2, item.y + item.h / 2, item.id) : undefined
      if (parent) item.parent = parent.id
      void commit([{ kind: 'add', item }], `added a ${kind}`)
      select([item.id])
      setEditingId(item.id)
    },
    [board, laid, centre, color, commit, select],
  )

  /**
   * A comment on an item, or a reply in a thread. Said to the agent, so it is drawn only once the canvas has it: offline
   * nothing is drawn, and the text is not lost. Empty text: a new comment's card, sent by its Comment button.
   * `quiet`: the caller says what went wrong where the text was typed; else a toast does, with Retry.
   */
  const addComment = useCallback(
    (targetId: string, text: string, data?: Item['data'], quiet = false): { id: string; saved?: Promise<Sent> } | undefined => {
      if (!board) return
      const t = board.items[targetId]
      if (!t) return
      if (!text.trim()) {
        const had = Object.values(draftComments).find((d) => d.target === targetId && !d.data)
        if (had) return { id: had.id }
        const item = replyTo(board, t, '', data)
        setOpenComment(item.id, true)
        setDraftComments((all) => ({ ...all, [item.id]: item }))
        return { id: item.id }
      }
      const item = replyTo(board, t, text, data)
      // a reply in a resolved thread reopens it: its card stays, like any open one
      const root = threadRoot(board, targetId)
      const reopens = root && !notResolvable(root) && resolvedMark(root)
      // the panel's field and the card on the board share one text: the card stays until the canvas has it, then goes
      const cards = Object.values(draftComments).filter((d) => d.target === targetId).map((d) => d.id)
      const send = (): Promise<Sent> => {
        for (const c of cards) sendingComments.current.add(c)
        return store.settle([{ kind: 'add', item }], `commented on '${(t.text ?? t.label ?? t.type).slice(0, 40)}'`).then((r): Sent => {
          if (r.change) {
            setOpenComment(item.id, true)
            if (reopens) {
              setOpenComment(root.id, true)
              store.toast(`Reopened “${threadTitle(root)}”`, 'user')
            }
            return { ok: true }
          }
          const why = r.why ?? { message: 'the canvas did not take it' }
          if (!quiet)
            store.toast(notSent(why).replace(' Your text is kept here.', ''), 'error', {
              hint: `“${text.trim().slice(0, 80)}”`,
              ms: 20_000,
              action: { label: 'Retry', name: 'Send it again', run: () => void send() },
            })
          return { ok: false, why }
        }).finally(() => {
          for (const c of cards) sendingComments.current.delete(c)
          sweepComments()
        })
      }
      return { id: item.id, saved: send() }
    },
    [board, draftComments, setOpenComment, store, sweepComments],
  )

  // A new comment opens at its item's right edge: beside a frame as wide as a phone that is off the screen, with its
  // field and its Comment button. The board moves just enough to show the card, before the field takes the focus: iOS
  // Safari scrolls the board's boxes for a moment to reach a field off the screen, and the card's place on the screen
  // says nothing then. So it is worked out from the board, not measured.
  const draftOpen = editingId && draftComments[editingId] ? editingId : null
  const laidNow = useRef(laid)
  laidNow.current = laid
  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const it = draftOpen ? laidNow.current?.items[draftOpen] : undefined
    if (!wrap || !it) return
    const { x, y, zoom } = flow.getViewport()
    const left = it.x * zoom + x
    const top = it.y * zoom + y
    const card = { left, top, right: left + it.w * zoom, bottom: top + Math.max(DRAFT_H * zoom, 165) }
    const [dx, dy] = moveIntoView(card, { left: 0, top: 0, right: wrap.clientWidth, bottom: wrap.clientHeight }, covered())
    if (dx || dy) void flow.setViewport({ x: x + dx, y: y + dy, zoom })
  }, [draftOpen, flow, covered])

  /** A loose comment about the whole board (no target), placed near the top-left of the current view. */
  const addBoardComment = useCallback(
    (text: string, data?: Item['data']) => {
      if (!board || !text.trim()) return
      const rect = wrapRef.current?.getBoundingClientRect()
      const at = rect ? flow.screenToFlowPosition({ x: rect.left + 48, y: rect.top + 48 }) : { x: 0, y: 0 }
      const item = makeItem({ type: 'comment', x: at.x, y: at.y, w: 200, h: 64, text, ...(data ? { data } : {}) })
      // said to the agent: drawn once the canvas has it; the panel puts the text back when it does not
      const saved = store.settle([{ kind: 'add', item }], 'commented on the board').then((r): Sent => {
        if (r.change) {
          setOpenComment(item.id, true)
          return { ok: true }
        }
        const why = r.why ?? { message: 'the canvas did not take it' }
        store.toast(notSent(why).replace(' Your text is kept here.', ''), 'error', { hint: `“${text.trim().slice(0, 80)}”`, ms: 20_000 })
        return { ok: false, why }
      })
      return { id: item.id, saved }
    },
    [board, flow, setOpenComment, store],
  )

  // ---- annotations and TODOs (docs/canvas.md → "Notes"; flow/annotationsView.ts, flow/todoView.ts)

  /**
   * The person's annotation on an item: drawn from a file → a draft for the holder of the files, carrying the edit to
   * the file when the board has the whole file (else without it: the holder writes it in by hand); no file behind it →
   * a numbered card on the board itself.
   */
  const addAnnotation = useCallback(
    async (targetId: string, text: string) => {
      const t = board?.items[targetId]
      if (!board || !t || !text.trim()) return
      const name = (t.text ?? t.label ?? t.type).split('\n')[0].slice(0, 40)
      const now = new Date().toISOString()
      if (annotateWhere(board, t).kind === 'board') {
        void commit([{ kind: 'add', item: boardAnnotation(board, t, text.trim(), { id: newId('c'), now }) }], `annotated '${name}'`)
        return
      }
      // the file as the board has it now: meta does not travel over the websocket (inspector/useFreshMeta.ts); the
      // draft is built with the yaml parser, loaded now
      const [fresh, { annotationDraft, withBase }] = await Promise.all([
        api.getBoard(board.id).then(
          (b) => ({ ...board, meta: b.meta }),
          () => board,
        ),
        import('./flow/annotationDraft'),
      ])
      const plan = annotationDraft(fresh, t, text.trim())
      if (!plan) return
      const data = plan.baseText !== undefined ? withBase(plan, await sha1(plan.baseText)) : plan.data
      const size = draftSize(text.trim())
      const item = makeItem({ type: 'comment', ...besideItem(board, t, size, true), ...size, text: text.trim(), target: targetId, data })
      void commit([{ kind: 'add', item }], `proposed an annotation on '${name}'`)
      const who = plan.holder ? displayName(plan.holder) : 'the holder of the files'
      store.toast(plan.why ? `Draft for ${who}, without a diff (${plan.why}): they write it into the file by hand` : `Draft for ${who}: they add it to ${plan.file}`)
    },
    [board, commit, store],
  )

  /** A TODO on an item (beside it, on free paper) or about the whole board (near the top-left of the view). Wakes no agent. */
  const addTodo = useCallback(
    (targetId: string | undefined, text: string, ask?: string) => {
      if (!board || !text.trim()) return
      const t = targetId ? board.items[targetId] : undefined
      const rect = wrapRef.current?.getBoundingClientRect()
      const at = t ? freeSpotBeside(board, t, todoSize(text)) : rect ? flow.screenToFlowPosition({ x: rect.left + 48, y: rect.top + 48 }) : { x: 0, y: 0 }
      const item = newTodo(t, text, ask, { id: newId('c'), now: new Date().toISOString(), at })
      void commit([{ kind: 'add', item }], t ? `added a TODO on '${(t.text ?? t.label ?? t.type).split('\n')[0].slice(0, 40)}'` : 'added a TODO about the board')
    },
    [board, commit, flow],
  )

  /** Check a TODO off; with an answer, the answer is posted in its thread (and goes to the Answered by agent). */
  const checkTodo = useCallback(
    (iid: string, answer?: string) => {
      if (!board) return
      const ops = checkOffOps(board, iid, answer, { now: new Date().toISOString(), replyId: newId('c') })
      if (ops.length) void commit(ops, answer?.trim() ? `checked off a TODO: '${answer.trim().slice(0, 40)}'` : 'checked off a TODO')
    },
    [board, commit],
  )
  const reopenTodo = useCallback(
    (iid: string) => {
      const ops = board ? reopenOps(board, iid) : []
      if (ops.length) void commit(ops, 'reopened a TODO')
    },
    [board, commit],
  )

  /**
   * Show the card of an annotation, draft or TODO: select it and bring it into view when it is off screen (`center`:
   * always). A card the switches do not draw (Annotations: pins, a done TODO under TODOs: open) is drawn for this
   * viewer first; with `toggle`, a second click on its marker puts it away again.
   */
  const revealCard = useCallback(
    (cardId: string, o: { toggle?: boolean; center?: boolean } = {}) => {
      const c = board?.items[cardId]
      if (!board || !c) return
      // a card about something a hidden frame holds is not drawn: go to the frame
      if (drawnTargets(board, [cardId]).hiddenIn.length) return goTo([cardId])
      const todo = todoOf(c)
      const onDemand = isAnnotation(c) ? annotationsMode !== 'all' : todo ? !todoVisible(todo, todosMode) : false
      if (onDemand && o.toggle && expandedNotes.has(cardId)) {
        setExpandedNotes((prev) => {
          const next = new Set(prev)
          next.delete(cardId)
          return next
        })
        if (selectedRef.current.includes(cardId)) select([])
        return
      }
      if (onDemand && !expandedNotes.has(cardId)) {
        setExpandedNotes((prev) => new Set(prev).add(cardId))
        cardWhenDrawn.current = cardId
      } else select([cardId])
      const r = wrapRef.current?.getBoundingClientRect()
      if (!r) return
      const [a, b] = [flow.flowToScreenPosition({ x: c.x, y: c.y }), flow.flowToScreenPosition({ x: c.x + c.w, y: c.y + c.h })]
      if (!o.center && a.x >= r.left && a.y >= r.top + covered().head && b.x <= r.right && b.y <= r.bottom - covered().low) return
      views.mark()
      const zoom = o.center ? Math.max(flow.getZoom(), 0.8) : flow.getZoom()
      flow.setCenter(c.x + c.w / 2, c.y + c.h / 2 + (covered().low - covered().head) / 2 / zoom, { zoom, duration: glide(300) })
      if (o.center) flash([cardId])
    },
    [board, annotationsMode, todosMode, expandedNotes, select, flash, flow, covered, views, goTo],
  )
  // opens a resolved thread where it was (showThread, below)
  const showThreadRef = useRef<(rootId: string) => void>(() => {})
  // a link in a text (flow/useLinkJumps.ts): bring its target into view and select it, whatever it is
  const showItem = useCallback(
    (it: Item) => {
      if (!board) return
      // a story playing on would pull the view away at its next sentence
      replay.update({ playing: false })
      backShown.current = true // drawn a moment later
      const root = it.type === 'comment' ? (threadRoot(board, it.id) ?? it) : it
      const drawn = drawnTargets(board, [root.id])
      if (drawn.hiddenIn.length) {
        goTo([root.id])
        flash(drawn.ids)
      } else if (isAnnotation(root) || todoOf(root)) revealCard(root.id, { center: true })
      else if (resolvedIds.has(root.id)) showThreadRef.current(root.id)
      else if (root.type === 'comment') {
        // its thread opens for this viewer, whatever the Comments switch says
        setExpandedNotes((prev) => new Set(prev).add(root.id))
        cardWhenDrawn.current = root.id
        select([root.id])
        const at = laid?.items[root.id] ?? root
        const zoom = Math.max(flow.getZoom(), 0.8)
        flow.setCenter(at.x + at.w / 2, at.y + at.h / 2 + (covered().low - covered().head) / 2 / zoom, { zoom, duration: glide(300) })
        flash([root.id])
      } else if (root.type === 'arrow') {
        locate([root.from, root.to].filter((x): x is string => !!x))
        select([root.id])
        flash([root.id])
      } else {
        goTo([root.id])
        flash([root.id])
      }
    },
    [board, laid, flow, covered, select, flash, locate, goTo, revealCard, resolvedIds],
  )
  // back on a phone with the panel closed: the structure whole and nothing selected, as closing the panel leaves it
  const backTo = useCallback(
    (ids: string[]) => {
      const frame = isPhone() && !openNow.current ? structureSelected(ids) : undefined
      select(frame ? [] : ids)
      // not the one the link led to any more
      setShownFrame(structureSelected(ids))
      if (frame) setShowWhole((s) => ({ id: frame, n: (s?.n ?? 0) + 1 }))
    },
    [select, structureSelected],
  )
  const links = useLinkJumps({ board, selectedIds, select: backTo, show: showItem, flash, views, toast: store.toast })
  backShown.current = !!links.back
  const [markInput, setMarkInput] = useState<MarkInputState | null>(null)
  const closeMarkInput = useCallback(() => setMarkInput(null), [])

  const setCommentOpen = useCallback(
    (iid: string, open: boolean) => {
      // a resolved thread is opened for now only
      if (!open || !resolvedIds.has(iid)) setOpenComment(iid, open)
      // a settled proposal's ✓, or a badge while every comment is folded, opens for this viewer only (not stored)
      setExpandedNotes((prev) => {
        if (prev.has(iid) === open) return prev
        const next = new Set(prev)
        if (open) next.add(iid)
        else next.delete(iid)
        return next
      })
      const read = open && board ? threadOf(board, iid).flatMap((m) => (isUnread(m, 'user') ? [markSeen(m, 'user')!] : [])) : []
      if (read.length) void commit(read, 'read a comment', { undoable: false })
    },
    [board, commit, setOpenComment, resolvedIds],
  )

  // ---- resolved threads (docs/canvas.md "Resolved threads")
  const openThread = useCallback(
    (rootId: string) => {
      setCommentOpen(rootId, true)
      if (isPhone()) cardWhenDrawn.current = rootId
    },
    [setCommentOpen],
  )
  /** Open a thread and bring it into view with the item it is about, which flashes. */
  const showThread = useCallback(
    (rootId: string) => {
      const root = board?.items[rootId]
      if (!board || !root) return
      if (isPhone()) setPanelOpen(false)
      // about something a hidden frame holds: not drawn, the way there ends at the frame
      if (drawnTargets(board, [rootId]).hiddenIn.length) return goTo([rootId])
      setCommentOpen(rootId, true)
      if (flow.getNode(rootId) && shownRef.current.get(rootId) === 'open') select([rootId])
      else cardWhenDrawn.current = rootId
      views.mark()
      if (root.target && board.items[root.target]) {
        setFlashIds([root.target])
        if (flashTimer.current) clearTimeout(flashTimer.current)
        flashTimer.current = setTimeout(() => setFlashIds([]), 1600)
      }
      // once the card is drawn and measured, and a phone's panel is away
      setTimeout(() => {
        const drawn = [rootId, root.target ?? ''].filter((i) => flow.getNode(i))
        if (!drawn.length) return
        const { width, height } = rf.getState()
        const high = sheet()
        let box = flow.getNodesBounds(drawn)
        let zoom = Math.min(1.2, (width * 0.8) / box.width, ((height - high) * 0.8) / box.height)
        if (zoom < 0.6 && drawn.includes(rootId)) {
          box = flow.getNodesBounds([rootId])
          zoom = 0.8
        }
        flow.setCenter(box.x + box.width / 2, box.y + box.height / 2 + high / 2 / zoom, { zoom, duration: 300 })
      }, 80)
    },
    [board, flow, rf, goTo, select, setCommentOpen, sheet, views],
  )
  showThreadRef.current = showThread
  const reopenThread = useCallback(
    async (rootId: string) => {
      const root = board?.items[rootId]
      if (!root) return false
      const r = await store.settle([{ kind: 'update', id: rootId, patch: { data: { resolved: null } } }], `reopened '${threadTitle(root).slice(0, 40)}'`)
      if (!r.change) {
        store.toast(couldNot('reopen', r.readOnly, r.why), 'error')
        return false
      }
      // a card open for now stays open, like any other
      if (shownRef.current.get(rootId) === 'open') setOpenComment(rootId, true)
      store.toast(`Reopened “${threadTitle(root)}”`, 'user')
      return true
    },
    [board, store, setOpenComment],
  )
  const resolveThread = useCallback(
    async (rootId: string, byKey: boolean) => {
      const root = board?.items[rootId]
      if (!root || notResolvable(root)) return false
      const name = threadTitle(root)
      const text = draftNow(id, 'reply', rootId).trim()
      // a reply on its own would reopen the thread: both in one change
      const ops: Op[] = text ? [{ kind: 'add', item: replyTo(board!, root, text, { resolve: true }) }] : [{ kind: 'update', id: rootId, patch: { data: { resolved: true } } }]
      store.resolvedHere.add(rootId)
      const r = await store.settle(ops, text ? `replied to and resolved '${name.slice(0, 40)}'` : `resolved '${name.slice(0, 40)}'`)
      if (!r.change) {
        store.resolvedHere.delete(rootId)
        store.toast(couldNot('resolve', r.readOnly, r.why), 'error')
        return false
      }
      if (text) dropDraft(id, 'reply', rootId, text)
      setOpenComment(rootId, false)
      setExpandedNotes((prev) => (prev.has(rootId) ? new Set([...prev].filter((i) => i !== rootId)) : prev))
      setSelectedIds((ids) => (ids.includes(rootId) ? ids.filter((i) => i !== rootId) : ids))
      const { seq } = r.change
      store.toast(`Resolved “${name}”`, 'user', {
        hint: 'Find it in the panel under Chats',
        thread: rootId,
        focus: byKey,
        action: {
          label: 'Undo',
          name: `Undo: reopen “${name}”`,
          run: () =>
            void store.settle([{ kind: 'update', id: rootId, patch: { data: { resolved: null } } }], `reopened '${name.slice(0, 40)}'`, { undoable: false }).then((u) => {
              if (!u.change) return store.toast(couldNot('reopen', u.readOnly, u.why), 'error')
              store.forget(seq)
              cardWhenDrawn.current = rootId
              setOpenComment(rootId, true)
              setExpandedNotes((prev) => new Set(prev).add(rootId))
            }),
        },
      })
      return true
    },
    [board, store, setOpenComment],
  )
  // reopened some other way: what its toast offers is done
  useEffect(() => {
    for (const t of store.toasts) if (t.thread && !resolvedIds.has(t.thread)) store.dropToast(t.id)
  }, [store, resolvedIds])

  // a script block's "open the source": select it, and the Inspector opens the large view (docs/studio.md §9)
  const [sourceRequest, setSourceRequest] = useState<{ id: string; mode: 'view' | 'edit'; n: number } | null>(null)

  const startEdit = useCallback(
    (iid: string) => {
      if (board?.items[iid]?.type === 'comment') setCommentOpen(iid, true)
      setEditingId(iid)
    },
    [board, setCommentOpen],
  )

  const commitLabel = useCallback(
    (iid: string, label: string) => {
      setEditingId(null)
      const it = board?.items[iid]
      if (!it || (it.label ?? it.text ?? '') === label) return
      if (board && isFlowWire(board, it)) return void commit([relabelOp(board, it, label, new Date().toISOString())], `proposed '${label.slice(0, 40)}'`)
      void commit([{ kind: 'update', id: iid, patch: { label } }], `labelled an arrow '${label.slice(0, 40)}'`)
    },
    [board, commit],
  )

  // a wire's folds (data.bend: the points it runs through, flow/folds.ts); none left: the key goes
  const bend = useCallback(
    (iid: string, points: Array<{ x: number; y: number }>) => {
      const it = board?.items[iid]
      if (!it) return
      const { bend: had, ...rest } = it.data ?? {}
      const next = points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
      if (JSON.stringify(next) === JSON.stringify(Array.isArray(had) ? had : had ? [had] : [])) return
      const before = Array.isArray(had) ? had.length : had ? 1 : 0
      const note = next.length > before ? 'folded an arrow' : next.length === before ? 'moved a fold' : next.length ? 'removed a fold' : 'straightened an arrow'
      void commit([{ kind: 'update', id: iid, patch: { data: next.length ? { ...rest, bend: next } : rest } }], note)
    },
    [board, commit],
  )

  const resize = useCallback(
    (iid: string, rect: { x: number; y: number; width: number; height: number }) => {
      const it = board?.items[iid]
      if (!board || !it) return
      const abs = absolutePosition(laid ?? board, iid, rect)
      const next = { x: Math.round(abs.x), y: Math.round(abs.y), w: Math.round(rect.width), h: Math.round(rect.height) }
      const patch: Partial<Item> = {}
      for (const k of ['x', 'y', 'w', 'h'] as const) if (next[k] !== Math.round(it[k])) patch[k] = next[k]
      if (patch.h !== undefined && SCALES_FONT.has(it.type)) patch.fontSize = scaledFont(it, next.h)
      if (!Object.keys(patch).length) return
      void commit([{ kind: 'update', id: iid, patch }], `resized '${(it.text ?? it.type).slice(0, 40)}'`)
    },
    [board, laid, commit],
  )

  const deleteItems = useCallback(
    (targets: string[]) => {
      if (!board || !targets.length) return
      // a flow wire picked on its own is not removed: its removal is proposed (docs/studio.md §7);
      // one already proposed for removal stays as it is (Undo in the panel takes it back)
      const now = new Date().toISOString()
      // a UI mock element is not removed either: its removal from the file is proposed (docs/diagrams.md §6c)
      const ui = uiRemoveOps(board, targets, now)
      targets = targets.filter((t) => !ui.handled.includes(t))
      // an item or wire a diagram file drew is not removed either: it is marked deleted (struck) — the person's
      // deletion beats the file on a redraw, and the file holder is asked to remove it (docs/diagrams.md "What a redraw keeps")
      const drawn = diagramRemoveOps(board, targets, now)
      targets = targets.filter((t) => !drawn.handled.includes(t))
      const flowWires = targets.filter((t) => isFlowWire(board, board.items[t]))
      const proposed = flowWires.filter((t) => pendingOf(board.items[t])?.kind !== 'remove')
      const ids = deletedWith(board.items, targets.filter((t) => !flowWires.includes(t)))
      for (const it of Object.values(board.items)) if (it.type === 'comment' && ids.has(threadRoot(board, it.id)?.id ?? '')) ids.add(it.id)
      const ops: Op[] = [...ui.ops, ...drawn.ops, ...proposed.flatMap((t) => removeOps(board, board.items[t], now))]
      for (const i of ids) if (!ops.some((o) => o.kind === 'update' && o.id === i)) ops.push({ kind: 'remove', id: i })
      if (!ops.length) return
      const diagram = targets.map((t) => board.items[t]).find((it) => it?.type === 'frame' && it.role === 'diagram')
      const sent = commit(
        ops,
        drawn.ops.length && ids.size === 0 && !proposed.length && !ui.ops.length
          ? `deleted ${drawn.ops.length} item${drawn.ops.length === 1 ? '' : 's'} the file still has (proposed removing ${drawn.ops.length === 1 ? 'it' : 'them'} from the file)`
          : ui.ops.length && ids.size === 0 && !proposed.length
          ? `proposed removing ${ui.ops.length} element${ui.ops.length === 1 ? '' : 's'}`
          : proposed.length && ids.size === 0 ? `proposed removing ${proposed.length} wire${proposed.length === 1 ? '' : 's'}` : `deleted ${ids.size} item${ids.size === 1 ? '' : 's'}`,
      )
      // a whole diagram gone at one press of the bin: said, with the way back
      if (diagram)
        void sent.then((change) => {
          const name = diagram.text || 'diagram'
          if (change) store.toast(`Deleted “${name}”`, 'user', { action: { label: 'Undo', name: `Undo: put “${name}” back`, run: () => store.undoChange(change.seq) } })
        })
      // keep a wire (or UI element) whose removal was just proposed selected, so the panel shows the proposal
      select(ids.size === 0 ? [...ui.handled, ...drawn.handled, ...flowWires] : [])
    },
    [board, commit, select, store],
  )
  const deleteSelection = useCallback(() => {
    // a new comment not sent yet is on this page only: deleting it is its Discard
    for (const did of selectedIds) if (draftComments[did]) discardRef.current(did)
    deleteItems(selectedIds.filter((did) => !draftComments[did]))
  }, [deleteItems, selectedIds, draftComments])

  // "Copy as image": the given items (a frame with its contents, the wires between them) as a PNG on the clipboard
  const copyAsImage = useCallback(
    async (ids: string[]) => {
      const root = wrapRef.current?.querySelector<HTMLElement>('.react-flow')
      if (!board || !root || !ids.length) return
      const { nodes, edges } = captureIds(laid ?? board, ids)
      if (!nodes.size) return
      const bounds = flow.getNodesBounds([...nodes])
      try {
        const how = await copySelectionAsImage({ root, nodes, edges, bounds, fileName: imageFileName(board.title) })
        store.toast(how === 'copied' ? 'Copied as image' : 'Downloaded as image (the clipboard is not available here)')
      } catch (err) {
        store.toast(`Could not make an image: ${err instanceof Error ? err.message : String(err)}`, 'error')
      }
    },
    [board, laid, flow, store],
  )

  const undoWire = useCallback(
    (iid: string) => {
      const it = board?.items[iid]
      if (!board || !it) return
      const ops = deletedOf(it) ? undoDeleteOps(it) : undoOps(board, it)
      if (ops.length) void commit(ops, deletedOf(it) ? 'took back a deletion' : 'undid a wire proposal')
    },
    [board, commit],
  )
  const pickWireEvent = useCallback(
    (iid: string, event: string) => {
      const it = board?.items[iid]
      const op = board && it ? pickEventOp(board, it, event, new Date().toISOString()) : undefined
      if (op) void commit([op], `picked '${event.slice(0, 40)}' for a wire`)
    },
    [board, commit],
  )

  /** Copy items with new ids, offset +20/+20, keeping colour and parent. Arrows between copied items are copied too. */
  const duplicate = useCallback(
    (targets: string[]) => {
      if (!board) return
      const map = new Map<string, string>()
      const ops: Op[] = []
      const now = new Date().toISOString()
      const src = targets.map((t) => board.items[t]).filter((it): it is Item => Boolean(it) && it.type !== 'arrow' && it.type !== 'comment')
      for (const it of src) map.set(it.id, newId(it.type[0]))
      for (const it of src) {
        const parent = it.parent && map.has(it.parent) ? map.get(it.parent) : it.parent
        ops.push({ kind: 'add', item: { ...it, id: map.get(it.id)!, x: it.x + 20, y: it.y + 20, parent, createdBy: 'user', updatedBy: 'user', updatedAt: now } })
      }
      for (const it of Object.values(board.items)) {
        if (it.type === 'arrow' && it.from && it.to && map.has(it.from) && map.has(it.to)) {
          ops.push({ kind: 'add', item: { ...it, id: newId('a'), from: map.get(it.from), to: map.get(it.to), createdBy: 'user', updatedBy: 'user', updatedAt: now } })
        }
      }
      if (!ops.length) return
      void commit(ops, `duplicated ${src.length} item${src.length === 1 ? '' : 's'}`)
      select([...map.values()])
    },
    [board, commit, select],
  )

  // keyboard alternative to dragging: nudge the selection
  const nudge = useCallback(
    (dx: number, dy: number) => {
      if (!board) return
      const ops: Op[] = []
      for (const sid of selectedIds) {
        const it = board.items[sid]
        if (!it || it.type === 'arrow') continue
        ops.push({ kind: 'update', id: sid, patch: { x: it.x + dx, y: it.y + dy } })
      }
      if (ops.length) void commit(ops, `nudged ${ops.length} item${ops.length === 1 ? '' : 's'}`)
    },
    [board, selectedIds, commit],
  )

  const moveToContainer = useCallback(
    (iid: string, containerId: string | null) => {
      if (!board) return
      const it = board.items[iid]
      if (!it) return
      const patch: ItemPatch = { parent: containerId ?? null }
      const c = containerId ? board.items[containerId] : undefined
      if (c && isContainer(c)) {
        const inside = it.x >= c.x && it.y >= c.y && it.x + it.w <= c.x + c.w && it.y + it.h <= c.y + c.h
        if (!inside) {
          patch.x = c.x + 16
          patch.y = c.y + 40
        }
      }
      void commit([{ kind: 'update', id: iid, patch }], c ? `moved '${(it.text ?? it.type).slice(0, 40)}' into '${c.text ?? c.type}'` : `took '${(it.text ?? it.type).slice(0, 40)}' out of its lane`)
    },
    [board, commit],
  )

  // hide a frame's contents or show them again (docs/canvas.md "Hiding a frame"): an ordinary, undoable change everyone sees
  const setHidden = useCallback(
    (iid: string, hide: boolean) => {
      const it = board?.items[iid]
      if (!it || it.type !== 'frame' || isHiddenFrame(it) === hide) return
      void commit([hiddenOp(it, hide)], `${hide ? 'hid' : 'showed'} the contents of '${(it.text ?? 'a frame').slice(0, 40)}'`)
      // what was selected inside it is not drawn any more
      if (hide) select([iid])
    },
    [board, commit, select],
  )

  const recolor = useCallback(
    (iid: string, c: ColorToken) => {
      const it = board?.items[iid]
      if (!it || it.color === c) return
      void commit([{ kind: 'update', id: iid, patch: { color: c } }], `recoloured '${(it.text ?? it.type).slice(0, 40)}' ${c}`)
    },
    [board, commit],
  )

  // depends on the two fields it reads, not on the store object: it feeds the edit context every node and wire reads
  const { agentWatching, handoff: sendHandoff } = store
  const handoff = useCallback(async () => {
    if (!agentWatching) return
    await sendHandoff()
    setHanded(true)
    setTimeout(() => setHanded(false), 2000)
  }, [agentWatching, sendHandoff])

  /** "Ask agent": comment on the item, then hand the board over so the agent wakes now. */
  const askAgent = useCallback(
    (iid: string) => {
      const r = addComment(iid, '')
      if (!r) return
      setTool('select')
      select([iid])
      setEditingId(r.id)
      pendingAsk.current = r.id
    },
    [addComment, select],
  )
  // the comment created by "Ask agent" hands off once its text is saved
  const pendingAsk = useRef<string | null>(null)

  /** A new comment's Comment button: the card's text goes out as the first message of a thread. */
  const sendComment = useCallback(
    async (draftId: string, text: string): Promise<Sent> => {
      const d = draftComments[draftId]
      if (!d) return { ok: false, why: { message: 'the comment is gone' } }
      if (!text.trim()) return { ok: true }
      sendingComments.current.add(draftId)
      const r = await store.settle([{ kind: 'add', item: { ...d, text: text.trim(), updatedAt: new Date().toISOString() } }], `commented '${text.trim().slice(0, 40)}'`).finally(() => sendingComments.current.delete(draftId))
      if (!r.change) return { ok: false, why: r.why ?? { message: 'the canvas did not take it' } }
      setDraftComments(({ [draftId]: _sent, ...rest }) => rest)
      setOpenComment(draftId, true)
      if (editingId === draftId) setEditingId(null)
      if (pendingAsk.current === draftId) {
        pendingAsk.current = null
        void handoff()
      }
      return { ok: true }
    },
    [draftComments, store, setOpenComment, editingId, handoff],
  )

  /** A new comment's Discard: the card and its text go; Undo puts both back. */
  const discardComment = useCallback(
    (draftId: string) => {
      const d = draftComments[draftId]
      if (!d) return
      const target = d.target ?? ''
      const text = draftNow(id, 'comment', target)
      dropDraft(id, 'comment', target, text)
      setDraftComments(({ [draftId]: _gone, ...rest }) => rest)
      if (editingId === draftId) setEditingId(null)
      if (pendingAsk.current === draftId) pendingAsk.current = null
      if (text.trim())
        store.toast('Comment discarded', 'user', {
          action: {
            label: 'Undo',
            name: 'Undo: bring the comment back',
            run: () => {
              if (!draftNow(id, 'comment', target).trim()) setDraftText(id, 'comment', target, text)
              setDraftComments((all) => ({ ...all, [draftId]: d }))
              setOpenComment(draftId, true)
            },
          },
        })
    },
    [draftComments, id, editingId, store, setOpenComment],
  )
  discardRef.current = discardComment


  // the current selection, read by openMenu without re-creating the edit API on every selection change
  const selectedRef = useRef<string[]>([])
  selectedRef.current = selectedIds
  const draftIds = useRef(newComments)
  draftIds.current = newComments
  const openMenu = useCallback(
    (iid: string, x: number, y: number) => {
      // a new comment not sent yet is no item: a menu kept for it would come up once it is sent
      if (draftIds.current.has(iid)) return
      // right-clicking inside a multi-selection keeps it, so the menu (e.g. "Copy 3 items as image") acts on all of it
      if (!selectedRef.current.includes(iid)) select([iid])
      setMenu({ itemId: iid, x, y, returnTo: document.activeElement as HTMLElement | null })
    },
    [select],
  )

  // the same Set while the same ids are in it, so the edit context below holds across board changes
  const uiRemovedRef = useRef(new Set<string>())
  const uiRemoved = useMemo(() => {
    const next = board ? uiRemovedIds(board) : new Set<string>()
    const prev = uiRemovedRef.current
    if (prev.size === next.size && [...next].every((id) => prev.has(id))) return prev
    return (uiRemovedRef.current = next)
  }, [board])
  // The edit API every node and wire reads. Its actions close over the current board, so they are rebuilt on every
  // change — but the context value hands out stable wrappers that call the latest ones, and changes only with its
  // state (what is being edited, the comment tool, the struck UI elements): a board change alone re-renders no node.
  const actions = {
    startEdit,
    commitLabel,
    resize,
    bend,
    setCommentOpen,
    openThread,
    resolveThread,
    reopenThread,
    isGone: (iid: string) => !board?.items[iid],
    nameOf: (iid: string) => board?.items[iid]?.text?.trim().split('\n')[0].slice(0, 60) || undefined,
    cancelEdit: () => {
      // a new comment left with text stays, and "Ask agent" still hands over once it is sent
      const kept = editingId && draftComments[editingId] && draftNow(id, 'comment', draftComments[editingId].target ?? '').trim()
      if (!kept) pendingAsk.current = null
      setEditingId(null)
    },
    commitText: (iid: string, text: string, andContinue?: boolean) => {
      setEditingId(null)
      const it = board?.items[iid]
      if (!it) return
      const changed = (it.text ?? '') !== text
      const patch: Partial<Item> = it.type === 'comment' && it.createdBy === 'user' ? { text, data: { ...it.data, seenBy: [] } } : { text }
      const saved = !changed
        ? Promise.resolve(undefined)
        : isUiElement(it)
            ? // a UI mock element's words: a proposal until the AI applies it to the file (docs/diagrams.md §6c)
              commit([uiTextOp(it, text, new Date().toISOString())], `proposed '${text.slice(0, 40)}'`)
            : commit([{ kind: 'update', id: iid, patch }], `edited '${text.slice(0, 40)}'`)
      if (pendingAsk.current === iid) {
        pendingAsk.current = null
        if (text.trim()) void saved.then(() => handoff())
      }
      if (andContinue && (it.type === 'sticky' || it.type === 'card')) {
        const sib = makeItem({ ...it, id: newId(it.type[0]), y: it.y + it.h + 12, text: '', createdBy: 'user', updatedBy: 'user' })
        void commit([{ kind: 'add', item: sib }], 'added a sticky below')
        select([sib.id])
        setEditingId(sib.id)
      }
    },
    attachTarget:
      tool === 'comment'
        ? (iid: string) => {
            const r = addComment(iid, '')
            setTool('select')
            if (r) setEditingId(r.id)
          }
        : null,
    openMenu,
    reply: async (rootId: string, text: string): Promise<Sent> => (text.trim() ? ((await addComment(rootId, text.trim(), undefined, true)?.saved) ?? { ok: false, why: { message: 'the thread is gone' } }) : { ok: true }),
    sendComment,
    discardComment,
    leaveComment: sweepComments,
    // a message of a thread, edited in place: said to the agent, so drawn once the canvas has it
    saveMessage: async (iid: string, text: string): Promise<Sent> => {
      const it = board?.items[iid]
      if (!it) return { ok: false, why: { message: 'the message is gone' } }
      if ((it.text ?? '') === text) return { ok: true }
      const patch: Partial<Item> = it.createdBy === 'user' ? { text, data: { ...it.data, seenBy: [] } } : { text }
      const r = await store.settle([{ kind: 'update', id: iid, patch }], `edited '${text.slice(0, 40)}'`)
      return r.change ? { ok: true } : { ok: false, why: r.why ?? { message: 'the canvas did not take it' } }
    },
    openSource: (iid: string, mode: 'view' | 'edit') => {
      select([iid])
      setSourceRequest({ id: iid, mode, n: Date.now() })
    },
    commitOps: (ops: Op[], label: string) => void commit(ops, label),
    // a marker under the pointer lights up its card, like a panel link does; its card under the pointer outlines the marker
    hoverMark: (cardId: string, on: boolean, from: 'pin' | 'card') => {
      if (from === 'pin') onHoverItems(on ? [cardId] : [])
      else setCardHover(on ? cardId : null)
    },
    // a click on a marker selects its card — nothing else — and brings it into view when it is off screen; in
    // Annotations: pins the card is drawn for this viewer only after that click, and a second click puts it away
    showMark: (cardId: string) => revealCard(cardId, { toggle: true }),
    // a UI mock element's numbered pins name their card by element and number
    hoverCallout: (elementId: string, n: number, on: boolean, from: 'pin' | 'card') => {
      const c = on && board ? calloutCommentOf(board, elementId, n) : undefined
      if (from === 'pin') onHoverItems(c ? [c.id] : [])
      else setCardHover(c ? c.id : null)
    },
    showCallout: (elementId: string, n: number) => {
      const c = board ? calloutCommentOf(board, elementId, n) : undefined
      if (c) revealCard(c.id, { toggle: true })
    },
    checkTodo,
    reopenTodo,
    holderOf: (draftId: string) => {
      const d = board?.items[draftId]
      const h = board && d ? draftHolder(board, d) : undefined
      return h ? displayName(h) : undefined
    },
    answeredBy: () => {
      const r = responderName(responderOf(board?.meta))
      return r ? displayName(r) : undefined
    },
    setHidden,
  }
  const latest = useRef(actions)
  latest.current = actions
  const editApi = useMemo<EditApi>(
    () => ({
      boardId: id,
      editingId,
      startEdit: (id) => latest.current.startEdit(id),
      commitLabel: (id, label) => latest.current.commitLabel(id, label),
      resize: (id, rect) => latest.current.resize(id, rect),
      bend: (id, points) => latest.current.bend(id, points),
      setCommentOpen: (id, open) => latest.current.setCommentOpen(id, open),
      openThread: (id) => latest.current.openThread(id),
      resolveThread: (id, byKey) => latest.current.resolveThread(id, byKey),
      reopenThread: (id) => latest.current.reopenThread(id),
      isGone: (id) => latest.current.isGone(id),
      nameOf: (id) => latest.current.nameOf(id),
      cancelEdit: () => latest.current.cancelEdit(),
      commitText: (id, text, andContinue) => latest.current.commitText(id, text, andContinue),
      attachTarget: tool === 'comment' ? (id) => latest.current.attachTarget?.(id) : null,
      openMenu: (id, x, y) => latest.current.openMenu(id, x, y),
      reply: (rootId, text) => latest.current.reply(rootId, text),
      sendComment: (draftId, text) => latest.current.sendComment(draftId, text),
      leaveComment: sweepComments,
      discardComment: (draftId) => latest.current.discardComment(draftId),
      saveMessage: (iid, text) => latest.current.saveMessage(iid, text),
      newComments,
      online: store.online,
      openSource: (id, mode) => latest.current.openSource(id, mode),
      commitOps: (ops, label) => latest.current.commitOps(ops, label),
      hoverCallout: (elementId, n, on, from) => latest.current.hoverCallout(elementId, n, on, from),
      showCallout: (elementId, n) => latest.current.showCallout(elementId, n),
      hoverMark: (cardId, on, from) => latest.current.hoverMark(cardId, on, from),
      showMark: (cardId) => latest.current.showMark(cardId),
      checkTodo: (iid, answer) => latest.current.checkTodo(iid, answer),
      reopenTodo: (iid) => latest.current.reopenTodo(iid),
      holderOf: (draftId) => latest.current.holderOf(draftId),
      answeredBy: () => latest.current.answeredBy(),
      setHidden: (iid, hide) => latest.current.setHidden(iid, hide),
      uiRemoved,
    }),
    [id, editingId, tool, uiRemoved, newComments, store.online],
  )

  // ---- keyboard (capture phase so arrow keys reach us before React Flow's own handler)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.isContentEditable)
      if (menu || helpOpen || markInput) return
      // a replay has its own keys (components/ReplayBar.tsx); the board's edit keys wait until it stops
      if ((replayOn.current || playOn.current) && !(e.metaKey || e.ctrlKey)) return
      // A text view or the source dialog handles its own keys (arrows move lines, not items; ⌘Z is the editor's).
      if (target?.closest?.('[data-no-board-keys]')) return
      // Enter on a button of the panel presses it; it does not edit the selected item
      if (e.key === 'Enter' && target?.closest?.('.panel :is(button, a, summary)')) return
      if (e.key === 'Escape') {
        setEditingId(null)
        setTool('select')
        // From the side panel too, a structure comes back whole. React Flow hears Escape on the item the keyboard is on
        // and selects it when it is not selected, so on a structure's item it never hears it.
        if (!typing && !editingId) {
          const on = target?.closest?.<HTMLElement>('.react-flow__node, .react-flow__edge')?.dataset.id
          const onStructure = !!on && !!structureOf(board?.items[on])
          if (onStructure) e.stopPropagation()
          if (tool === 'select' && selectedIds.length && (onStructure || selectedIds.every((i) => structureOf(board?.items[i])))) select([])
        }
        return
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setGotoOpen(true)
        return
      }
      if (typing || editingId) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c' && selectedIds.length) {
        e.preventDefault()
        void copyAsImage(selectedIds)
        return
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        duplicate(selectedIds)
        return
      }
      if (e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault()
        e.stopPropagation()
        if (links.step(e.key === 'ArrowLeft' ? 'back' : 'forward')) return
        if (!(e.key === 'ArrowLeft' ? views.back() : views.forward())) store.toast(e.key === 'ArrowLeft' ? 'No earlier view' : 'No later view')
        return
      }
      if (e.key.startsWith('Arrow') && selectedIds.length) {
        e.preventDefault()
        e.stopPropagation()
        const step = e.shiftKey ? 50 : 10
        if (e.key === 'ArrowLeft') nudge(-step, 0)
        else if (e.key === 'ArrowRight') nudge(step, 0)
        else if (e.key === 'ArrowUp') nudge(0, -step)
        else if (e.key === 'ArrowDown') nudge(0, step)
        return
      }
      // Enter is for the item the keyboard is on: when another one is selected (a link selects the frame it opens), React
      // Flow selects the focused one
      const focused = target?.closest?.<HTMLElement>('.react-flow__node, .react-flow__edge')?.dataset.id
      if (e.key === 'Enter' && focused && !selectedIds.includes(focused)) return
      if (e.key === 'Enter' && !mod && !e.repeat && !target?.closest?.('a.item-link, .link-back') && selectedIds.length === 1 && board?.items[selectedIds[0]]) {
        e.preventDefault()
        e.stopPropagation()
        startEdit(selectedIds[0])
        return
      }
      if (e.key === 'F10' && e.shiftKey && selectedIds.length === 1 && board) {
        const it = board.items[selectedIds[0]]
        if (it) {
          e.preventDefault()
          const p = flow.flowToScreenPosition({ x: it.x + it.w / 2, y: it.y + it.h / 2 })
          openMenu(it.id, p.x, p.y)
        }
        return
      }
      if (mod || e.altKey) return
      if (e.key === '?') {
        e.preventDefault()
        setHelpOpen(true)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        deleteSelection()
      } else if (e.key === 's') addItem('sticky')
      else if (e.key === 't') addItem('text')
      else if (e.key === 'f') addItem('frame')
      else if (e.key === 'c') setTool((t) => (t === 'comment' ? 'select' : 'comment'))
      else if (e.key === '1') fitAll(300)
      else if (e.key === '2') {
        if (selectedIds.length) locate(selectedIds)
        else store.toast('Nothing selected')
      }
      else if (e.key === 'w') store.toast(`Lines: ${MODE_NAMES[cycleWires()].toLowerCase()}`)
      else if (e.key === 'W') {
        const next = TRACE_MODES[(TRACE_MODES.indexOf(traceView.mode) + 1) % TRACE_MODES.length]
        setTraceView({ mode: next })
        store.toast(`Traces: ${TRACE_MODE_NAMES[next].toLowerCase()}`)
      } else if (e.key === 'N') store.toast(`Comments: ${NOTES_MODE_NAMES[cycleNotes()].toLowerCase()}`)
      else if (e.key === 'A') store.toast(`Annotations: ${ANNOTATIONS_MODE_NAMES[cycleAnnotations()].toLowerCase()}`)
      else if (e.key === 'T') store.toast(`TODOs: ${TODOS_MODE_NAMES[cycleTodos()].toLowerCase()}`)
      else if (e.key === 'G') store.toast(`Clickable: ${clickable.toggle() ? 'on' : 'off'}${board && !uiMockFrames(board).length ? ' (this board has no UI mock)' : ''}`)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [editingId, deleteSelection, addItem, flow, fitAll, nudge, selectedIds, store, duplicate, menu, helpOpen, markInput, board, openMenu, startEdit, copyAsImage, cycleWires, traceView.mode, setTraceView, cycleNotes, cycleAnnotations, cycleTodos, views, links, locate, select, tool])

  // React Flow hands these to every node and wire (and writes the tracked ones into its store, waking every
  // subscriber), so a new function on each render re-rendered the whole board: the same functions are given every
  // time and read what they need from `live`, which holds this render's values.
  const live = useRef({ hoverable, hoverId, tool, startEdit, openMenu, onNodesChange, onNodeDragStop, onConnect, onReconnect })
  live.current = { hoverable, hoverId, tool, startEdit, openMenu, onNodesChange, onNodeDragStop, onConnect, onReconnect }
  const handlers = useMemo(
    () => ({
      onNodesChange: (changes: NodeChange<ItemNode>[]) => live.current.onNodesChange(changes),
      onNodeDragStop: (e: unknown, node: Node, dragged: Node[]) => live.current.onNodeDragStop(e, node, dragged),
      onConnect: (c: Connection) => live.current.onConnect(c),
      onReconnect: (old: Edge, c: Connection) => live.current.onReconnect(old, c),
      onEdgeDoubleClick: (e: React.MouseEvent, edge: Edge) => {
        e.stopPropagation()
        live.current.startEdit(edge.id)
      },
      onNodeMouseEnter: (_: React.MouseEvent, n: Node) => canHover() && live.current.hoverable.has(n.id) && setHoverId(n.id),
      onNodeMouseLeave: () => live.current.hoverId !== null && setHoverId(null),
      onEdgeClick: (_: React.MouseEvent, edge: Edge) => {
        // a bundle stands for all the traces between two diagrams: a click draws them, another folds them back
        const key = (edge.data as { bundle?: { key: string } } | undefined)?.bundle?.key
        if (key) setOpenBundles((prev) => { const next = new Set(prev); if (!next.delete(key)) next.add(key); return next })
      },
      onNodeContextMenu: (e: React.MouseEvent, n: Node) => {
        // a finger held on a field selects its text (Android sends this for a long press)
        if (isTouch() && onControl(e.target)) return
        e.preventDefault()
        // a mock being played is operated, not edited: no menu on its screens
        if ((n.data as { play?: unknown }).play) return
        live.current.openMenu(n.id, e.clientX, e.clientY)
      },
      onSelectionContextMenu: (e: React.MouseEvent, sel: Node[]) => {
        e.preventDefault()
        if (sel[0]) live.current.openMenu(sel[0].id, e.clientX, e.clientY)
      },
      onPaneClick: (e: React.MouseEvent) => {
        setEditingId(null)
        setShownFrame(undefined) // the panel is about the whole board again
        if (live.current.tool === 'comment') setTool('select')
        // while a mock plays, the paper of the screen on view (its empty area lets the click through) leads nowhere
        const s = playScreen.current
        if (s) {
          const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false })
          if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) clickHint.show()
        }
      },
    }),
    [],
  )

  // on a phone, the one open thread that is selected has its actions in the board's corner (flow/ThreadBar.tsx)
  // what a folded comment's touch area and the reply box are measured by (styles.css .comment-badge::before, .reply-box)
  useEffect(() => {
    if (!phone) return
    const set = () => wrapRef.current?.style.setProperty('--zoom', rf.getState().transform[2].toFixed(2))
    set()
    return rf.subscribe((s, prev) => s.transform[2] !== prev.transform[2] && set())
  }, [phone, rf, Boolean(board)])
  const stories = useMemo(() => (board ? storiesOf(board) : []), [board])
  const barThread = ((it) => (phone && it?.type === 'comment' && selectedIds.length === 1 && !notResolvable(it) && threadRoot(board!, it.id)?.id === it.id && commentsShown.get(it.id) === 'open' ? it : undefined))(board?.items[selectedIds[0]])

  // first load → fit, or centre the deep-linked item (?focus=<id>)
  const fitted = useRef(false)
  useEffect(() => {
    if (!board || fitted.current) return
    const params = new URLSearchParams(location.search)
    const focus = params.get('focus')
    // a board whose only things are resolved threads draws nothing until the link opens one
    if (!derived.nodes.length && !(focus && board.items[focus]?.type === 'comment')) return
    fitted.current = true
    const frameKey = params.get('frame')
    const it = focus ? board.items[focus] : undefined
    const frame = frameKey ? board.items[`diagram.${frameKey}`] : undefined
    const missing = it || frame ? undefined : focus || frameKey
    const arrive = () => {
      // Safari may not have measured the canvas yet: a view centred in no space puts the item in the corner, off screen
      if (!rf.getState().width) return void (wrapRef.current && setTimeout(arrive, 30)) // gone: the person left the board
      if (missing)
        void store.deletedHere(focus ? focus : `diagram.${missing}`).then((gone) => {
          const name = gone?.name || missing
          if (gone) store.toast(`You deleted “${name}”`, 'user', { action: { label: 'Undo', name: `Undo: put “${name}” back`, run: () => store.undoChange(gone.seq) } })
          else store.toast(missingText(missing), 'error', { ms: MISSING_MS })
        })
      if (frame && !it) {
        goTo([frame.id])
      } else if (it) {
        // a comment or a card opens for this viewer, whatever the switches say (a reply's link opens its thread)
        const root = it.type === 'comment' ? (threadRoot(board, it.id) ?? it) : it
        if (root.type === 'comment' && resolvedIds.has(root.id)) return showThread(root.id)
        // something a hidden frame holds is not drawn: the link goes to the frame
        if (drawnTargets(board, [root.id]).hiddenIn.length) return goTo([root.id])
        if (root.type === 'comment') {
          setExpandedNotes((prev) => new Set(prev).add(root.id))
          cardWhenDrawn.current = root.id
        }
        select([root.id])
        // where it is drawn (a hidden frame: its strip)
        const at = laid?.items[root.id] ?? root
        flow.setCenter(at.x + at.w / 2, at.y + at.h / 2, { zoom: 1 })
      } else {
        fitAll()
      }
    }
    setTimeout(arrive, 30)
  }, [board, laid, derived.nodes.length, flow, rf, fitAll, select, goTo, resolvedIds, showThread])

  // double-click on empty paper → sticky at the cursor, in edit mode
  const onWrapDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      const t = e.target as HTMLElement
      if (!t.classList.contains('react-flow__pane')) return
      const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      addItem('sticky', p)
    },
    [flow, addItem],
  )

  if (store.error) {
    return (
      <div className="app">
        <Header store={store} title="Board" kind="" panelOpen={false} setPanelOpen={() => undefined} onHandoff={handoff} handed={false} />
        <div className="list-page" style={{ gridColumn: '1 / -1' }}>
          <div className="empty">Could not load this board: {store.error}</div>
        </div>
      </div>
    )
  }
  if (!board) {
    return (
      <div className="app">
        <Header store={store} title="Loading board" kind="" panelOpen={false} setPanelOpen={() => undefined} onHandoff={handoff} handed={false} />
      </div>
    )
  }

  const selectedId = selectedIds.length === 1 && board.items[selectedIds[0]] ? selectedIds[0] : null
  const menuItem = menu ? board.items[menu.itemId] : undefined

  return (
    <div className={`app ${panelOpen ? 'panel-open' : ''}`} style={{ '--panel-w': `${panelWidth}px` } as CSSProperties}>
      <Header store={store} title={board.title} kind={KIND_NAMES[board.kind] ?? board.kind} panelOpen={panelOpen} setPanelOpen={openPanel} onHandoff={handoff} handed={handed} onGoTo={() => setGotoOpen(true)} highlights={stories.filter((s) => s.highlights)} onHighlights={(id) => openHighlights(id)} />
      <Rail
        color={color}
        setColor={setColor}
        tool={tool}
        setTool={setTool}
        onToast={(t) => store.toast(t)}
        onAdd={(k) => addItem(k)}
        onDelete={deleteSelection}
        selectedCount={selectedIds.length}
        onFit={() => fitAll(300)}
        onUndo={store.undo}
        onRedo={store.redo}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onHelp={() => setHelpOpen(true)}
      />
      <div
        // Annotations: none hides the callout pins of UI mocks too (ui-mock.css), so Copy as image leaves them out as well
        className={`canvas-wrap notes-${notesMode} annotations-${annotationsMode} todos-${todosMode}${replayView && replayModel?.steps.length ? ' replaying' : ''}${farOut ? ' far-out' : ''}`}
        ref={wrapRef}
        onDoubleClick={onWrapDoubleClick}
        // with `selectionOnDrag` React Flow (12.12) answers a click on empty paper for a mouse only: a finger's is answered here
        onClick={(e) => {
          if (!pressed.current.touch || !(e.target as HTMLElement).classList.contains('react-flow__pane')) return
          const story = tool === 'select' ? legendTapped(e) : undefined
          if (story) return openHighlights(story)
          handlers.onPaneClick(e)
          rf.getState().resetSelectedElements()
        }}
        // what a rubber band needs (flow/bandSelect.ts): the selection when the drag began, Shift, and where the pointer is
        onPointerDownCapture={(e) => {
          pressed.current = { before: selectedRef.current, additive: e.shiftKey || e.metaKey || e.ctrlKey, touch: e.pointerType === 'touch' }
          pointerAt.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMoveCapture={(e) => {
          pointerAt.current = { x: e.clientX, y: e.clientY }
        }}
      >
        <EditContext.Provider value={editApi}>
        <BoardLinkContext.Provider value={links.api}>
        <WireBadgeContext.Provider value={toggleBadge}>
          <ReactFlow
            nodes={viewNodes}
            edges={playedUi.edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handlers.onNodesChange}
            onEdgesChange={onEdgesChange}
            onReconnect={handlers.onReconnect}
            connectionMode={ConnectionMode.Loose}
            onEdgeDoubleClick={handlers.onEdgeDoubleClick}
            onSelectionChange={onSelectionChange}
            onNodeClick={onNodeClick}
            onMove={(e, v) => {
              // a tap comes as a move of nothing
              if (e && viewMoved(movedFrom.current, v)) movedOn.current = openedOn(aboutIds, structureSelected(aboutIds), viewBefore.current?.frame)
            }}
            onMoveStart={(_, v) => {
              movedFrom.current = v
            }}
            onNodeMouseEnter={handlers.onNodeMouseEnter}
            onNodeMouseLeave={handlers.onNodeMouseLeave}
            onEdgeClick={handlers.onEdgeClick}
            onSelectionStart={onSelectionStart}
            onSelectionEnd={onSelectionEnd}
            onNodeDragStop={handlers.onNodeDragStop}
            onConnect={handlers.onConnect}
            onNodeContextMenu={handlers.onNodeContextMenu}
            onSelectionContextMenu={handlers.onSelectionContextMenu}
            onPaneClick={handlers.onPaneClick}
            elevateEdgesOnSelect
            snapToGrid
            snapGrid={GRID}
            minZoom={0.05}
            maxZoom={3}
            deleteKeyCode={null}
            selectionOnDrag
            selectionMode={SelectionMode.Partial}
            panOnDrag={[1]}
            multiSelectionKeyCode={MULTI_SELECT_KEYS}
            panOnScroll
            zoomOnDoubleClick={false}
            proOptions={PRO_OPTIONS}
            style={tool === 'comment' ? CROSSHAIR : undefined}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--paper-dot)" />
            <Controls showInteractive={false} showFitView={false} position="bottom-right">
              {/* React Flow's own button fits under the minimap */}
              <ControlButton className="react-flow__controls-fitview" onClick={() => fitAll(300)} title="Fit View" aria-label="Fit View">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 30">
                  <path d="M3.692 4.63c0-.53.4-.938.939-.938h5.215V0H4.708C2.13 0 0 2.054 0 4.63v5.216h3.692V4.631zM27.354 0h-5.2v3.692h5.17c.53 0 .984.4.984.939v5.215H32V4.631A4.624 4.624 0 0027.354 0zm.954 24.83c0 .532-.4.94-.939.94h-5.215v3.768h5.215c2.577 0 4.631-2.13 4.631-4.707v-5.139h-3.692v5.139zm-23.677.94c-.531 0-.939-.4-.939-.94v-5.138H0v5.139c0 2.577 2.13 4.707 4.708 4.707h5.138V25.77H4.631z" />
                </svg>
              </ControlButton>
            </Controls>
            <WireControls
              view={wireView}
              onChange={setWireView}
              hasCatchAll={hasCatchAll}
              traces={hasTraces ? TRACE_MODE_NAMES[traceView.mode].toLowerCase() : undefined}
              notes={[
                ...(anyComments ? [['Comments', NOTES_MODE_NAMES[notesMode].toLowerCase()] as [string, string]] : []),
                ...(anyAnnotations ? [['Annotations', ANNOTATIONS_MODE_NAMES[annotationsMode].toLowerCase()] as [string, string]] : []),
                ...(anyTodos ? [['TODOs', TODOS_MODE_NAMES[todosMode].toLowerCase()] as [string, string]] : []),
              ]}
              after={
                <>
                  {anyComments ? <NotesControls mode={notesMode} onChange={setNotesMode} /> : null}
                  {anyAnnotations ? <AnnotationsControls mode={annotationsMode} onChange={setAnnotationsMode} /> : null}
                  {anyTodos ? <TodosControls mode={todosMode} onChange={setTodosMode} /> : null}
                </>
              }
            >
              {hasTraces ? <TraceControls view={traceView} onChange={setTraceView} /> : null}
            </WireControls>
            <FrozenHeaders board={laid ?? board} />
            {barThread ? <ThreadBar rootId={barThread.id} resolved={resolvedIds.has(barThread.id)} /> : null}
            <MiniMap pannable zoomable position="bottom-left" nodeColor={miniMapColor} />
          </ReactFlow>
        </WireBadgeContext.Provider>
        </BoardLinkContext.Provider>
        </EditContext.Provider>
        <MeasureAgain />
        <LinkBack jumps={links} />
        {phone && !panelOpen && !replayView && !playState && !barThread ? <StoryCorner stories={stories} /> : null}
        {phone && !panelOpen && tool === 'select' && !replayView && !playState && !barThread && !store.focusRequest ? <StructureHint board={board} below={LINK_ZOOM} onChecks={openChecks} /> : null}
        {Object.keys(board.items).length === 0 && !newComments.size && <EmptyBoardHint />}
        <RunOverlay board={board} />
        <FocusBanner
          board={board}
          request={store.focusRequest}
          follow={follow}
          onFollow={(on) => {
            setFollow(on)
            writeFollow(on)
          }}
          onGo={goToRequest}
          onDismiss={store.clearFocus}
        />
        {replayView && replayModel?.steps.length ? <ReplayBar model={replayModel} view={replayView} title={board.items[replayView.frameId]?.text ?? 'Domain story'} panelOpen={panelOpen} sheet={sheet} /> : null}
        {playState && playState.screen && playModel?.screens.length ? <PlayBar model={playModel} state={playState} title={board.items[playState.frameId]?.text ?? 'UI mock'} /> : null}
        <GoToPalette board={board} open={gotoOpen} onClose={() => setGotoOpen(false)} onGo={(t) => goTo([t.id])} />
        {tool === 'comment' && <div className="hint">Click an item to comment on it. Esc cancels.</div>}
        {store.storageError && (
          <div className="storage-banner" role="alert">
            Changes are not being saved: {store.storageError}. Keep this tab open and check the canvas server's boards folder.
          </div>
        )}
        <Toasts
          toasts={store.toasts}
          onDrop={store.dropToast}
          onEscape={(t) => {
            const about = t.thread ? board.items[t.thread]?.target : undefined
            const at = about ? wrapRef.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(about)}"]`) : undefined
            ;(at ?? wrapRef.current?.querySelector<HTMLElement>('.react-flow'))?.focus()
          }}
        />
      </div>
      <div className="panel-slot" ref={slotRef}>
        <PanelResizer width={panelWidth} onWidth={setPanelWidth} />
        {/* a panel that fails to draw (a malformed change in the history, river0825/unprose#10) never blanks the board */}
        <ErrorBoundary what="The side panel" resetKey={board.id}>
          <BoardLinkContext.Provider value={links.api}>
          <SidePanel
            board={board}
            changes={store.changes}
            selectedId={selectedId ?? (aboutIds.length === 1 && board.items[aboutIds[0]] ? aboutIds[0] : null)}
            selectedIds={aboutIds}
            notSelected={aboutIds !== selectedIds}
            onClose={() => {
              ignoreSecondTap() // the board is under the finger by then
              openPanel(false)
              document.querySelector<HTMLElement>('.panel-btn')?.focus()
            }}
            sourceRequest={sourceRequest}
            showSelected={showSelected}
            showHighlights={showHighlights}
            onHoverItems={onHoverItems}
            onReveal={reveal}
            onComment={async (tid, text) => Boolean((await addComment(tid, text)?.saved)?.ok)}
            onChat={async (ids, text, model) => Boolean((await (ids.length ? addComment(ids[0], text, { discuss: { model, about: ids } }) : addBoardComment(text, { discuss: { model, about: [] } }))?.saved)?.ok)}
            onWireChat={(ids, text, model, proposal) => void addComment(ids[0], text, { discuss: { model, about: ids, proposal } })}
            onUndoWire={undoWire}
            onEditChat={(ids, text, model, edit) => void addComment(ids[0], text, { discuss: { model, about: ids, edit } })}
            onUndoUiText={(iid) => {
              const it = board.items[iid]
              if (it) void commit(uiUndoOps(it), 'undid a proposal')
            }}
            onUiOps={(ops, label, sel) => {
              // select what was just added once it is on the board
              void commit(ops, label).then(() => {
                if (sel) select([sel])
              })
            }}
            onDismiss={(id) => void commit([{ kind: 'remove', id }], 'dismissed a proposed story')}
            onPickWireEvent={pickWireEvent}
            onReply={async (rootId, text) => (await latest.current.reply(rootId, text)).ok}
            onResolve={resolveThread}
            onReopenThread={reopenThread}
            onShowThread={showThread}
            onAnchoredComment={(target, text, anchor, discuss) => void addComment(target, text, { anchor, ...(discuss ? { discuss: { model: discuss.model, about: [target], ...(discuss.edit ? { edit: discuss.edit } : {}) } } : {}) })}
            onEditText={(iid, text) => (board.items[iid]?.type === 'arrow' ? commitLabel(iid, text) : editApi.commitText(iid, text))}
            onMoveToContainer={moveToContainer}
            onLocate={(asked) => {
              const ids = throughHidden(asked)
              locate(ids)
              landOn(ids)
            }}
            onToast={(t) => store.toast(t)}
            onAnnotate={(iid, text) => void addAnnotation(iid, text)}
            onAddTodo={(iid, text, ask) => addTodo(iid ?? undefined, text, ask)}
            onCheckTodo={checkTodo}
            onReopenTodo={reopenTodo}
            onShowMark={(cid) => revealCard(cid, { center: true })}
            onSelect={(sid) => {
              // something a hidden frame holds is not drawn: go to the frame instead
              if (sid && drawnTargets(board, [sid]).hiddenIn.length) return goTo([sid])
              select(sid ? [sid] : [])
              if (sid) {
                // where it is drawn (a hidden frame: its strip)
                const it = laid?.items[sid] ?? board.items[sid]
                // a wire has no place of its own on the board: show its two ends
                if (it?.type === 'arrow') locate([it.from, it.to].filter((x): x is string => !!x))
                // a structure is read as a whole: with the other card already in view, only what is selected changes
                else if (it && !isPhone() && structureOf(it) && inView(it.id)) return
                else if (it && isPhone() && structureOf(it)?.part === 'node') showAround(sid, false)
                else if (it) {
                  views.mark()
                  const zoom = Math.max(flow.getZoom(), 0.8)
                  flow.setCenter(it.x + it.w / 2, it.y + it.h / 2 + sheet() / 2 / zoom, { zoom, duration: 300 })
                }
              }
            }}
          />
          </BoardLinkContext.Provider>
        </ErrorBoundary>
      </div>
      {menu && menuItem && (
        <ContextMenu
          menu={menu}
          onClose={() => setMenu(null)}
          onComment={(iid) => {
            const r = addComment(iid, '')
            if (r) setEditingId(r.id)
          }}
          onAsk={askAgent}
          onEdit={startEdit}
          onColor={recolor}
          onDuplicate={(iid) => duplicate([iid])}
          onDelete={(iid) => deleteItems([iid])}
          onCopyImage={(iid) => void copyAsImage(selectedIds.includes(iid) ? selectedIds : [iid])}
          onAnnotate={menuItem.type === 'comment' || menuItem.type === 'arrow' ? undefined : (iid) => setMarkInput({ kind: 'annotate', itemId: iid, x: menu.x, y: menu.y })}
          onTodo={menuItem.type === 'comment' || menuItem.type === 'arrow' ? undefined : (iid) => setMarkInput({ kind: 'todo', itemId: iid, x: menu.x, y: menu.y })}
          copyCount={selectedIds.includes(menu.itemId) ? selectedIds.length : 1}
          onCopyLink={(iid) => {
            const url = itemLink(board, board.items[iid], location.origin)
            void copyText(url).then((ok) => store.toast(ok ? 'Link copied' : `Copy this link: ${url}`))
          }}
          canColor={COLOURABLE.has(menuItem.type) || menuItem.data?.ds === 'group'}
          askEnabled={store.agentWatching}
          // a hidden frame's story or screens are not drawn: nothing to play
          onPlayStory={!isHiddenFrame(menuItem) && replayFrameOf(board, menuItem) ? () => replay.start(replayFrameOf(board, menuItem)!) : undefined}
          onPlayMock={!isHiddenFrame(menuItem) && playFrameOf(board, menuItem) ? () => play.start(playFrameOf(board, menuItem)!, playScreenOf(board, menuItem)) : undefined}
          hidden={menuItem.type === 'frame' ? isHiddenFrame(menuItem) : undefined}
          onToggleHidden={(iid) => setHidden(iid, !isHiddenFrame(board.items[iid]))}
          onClickThrough={((to) => (to ? { screen: to.name, run: () => clickThrough(to) } : undefined))(clickTargetOf(board, menuItem))}
          lock={menuItem.type === 'comment' || menuItem.type === 'arrow' ? undefined : { locked: ownLock(menuItem), frame: menuItem.type === 'frame', byFrame: !ownLock(menuItem) && layoutLock(board.items, menuItem.id) === 'frame' }}
          onToggleLock={(iid) => {
            const it = board.items[iid]
            if (!it) return
            const on = !ownLock(it)
            const data = { ...(it.data ?? {}) }
            if (on) Object.assign(data, { lock: LAYOUT_LOCK, lockedBy: 'person' })
            else {
              delete data.lock
              delete data.lockedBy
            }
            const what = it.type === 'frame' ? 'the layout of' : 'the position of'
            void commit([{ kind: 'update', id: iid, patch: { data } }], `${on ? 'locked' : 'unlocked'} ${what} '${(it.text ?? it.type).slice(0, 40)}'`)
          }}
        />
      )}
      {markInput && (markInput.itemId === undefined || board.items[markInput.itemId]) ? (
        <MarkInput
          state={markInput}
          title={`${markInput.kind === 'annotate' ? 'Annotate' : 'TODO on'} ${markInput.itemId ? `‘${shownText(board.items[markInput.itemId].text ?? board.items[markInput.itemId].label ?? board.items[markInput.itemId].type).split('\n')[0].slice(0, 40)}’` : 'the board'}`}
          hint={markInput.kind === 'annotate' && markInput.itemId ? annotateHint(annotateWhere(board, board.items[markInput.itemId])) : 'On the board only; it wakes no agent. Checked off with an answer, the answer goes to the board’s Answered by agent.'}
          onSubmit={(text, ask) => {
            if (markInput.kind === 'annotate' && markInput.itemId) void addAnnotation(markInput.itemId, text)
            else if (markInput.kind === 'todo') addTodo(markInput.itemId, text, ask)
          }}
          onClose={closeMarkInput}
        />
      ) : null}
      {helpOpen && <ShortcutsSheet onClose={() => setHelpOpen(false)} />}
    </div>
  )
}

function Header({
  store,
  title,
  kind,
  panelOpen,
  setPanelOpen,
  onHandoff,
  handed,
  onGoTo,
  highlights,
  onHighlights,
}: {
  store: ReturnType<typeof useBoard>
  title: string
  kind: string
  panelOpen: boolean
  setPanelOpen: (b: boolean) => void
  onHandoff: () => void
  handed: boolean
  onGoTo?: () => void
  highlights?: Story[]
  onHighlights?: (frameId: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const canEdit = Boolean(store.board)
  const phone = usePhone()
  const compact = useCompactHeader()
  const row = useRef<HTMLElement>(null)
  const runsOff = useRunsOff(row, !compact)
  const back = (
      <a
        className="home back"
        href="/"
        aria-label={phone ? 'Boards' : undefined}
        onClick={(e) => {
          e.preventDefault()
          navigate('/')
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        {phone ? null : 'Boards'}
      </a>
  )
  const name = editing ? (
        <input
          className="title-input"
          aria-label="Board title"
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          // leaving the field keeps the new name, as an iPhone keyboard's ✓ does; only Esc drops it
          onBlur={() => {
            if (draft.trim() && draft.trim() !== title) void store.setTitle(draft)
            setEditing(false)
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setEditing(false)
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="title-btn"
          disabled={!canEdit}
          aria-label={`Board title: ${title}. Click to rename`}
          onClick={() => {
            setDraft(title)
            setEditing(true)
          }}
        >
          <span className="title" title={title}>
            {title}
          </span>
        </button>
      )
  const watching = watchingLabel(store.agentWatching, store.agentNames)
  const answeredBy = store.board ? <ResponderControl board={store.board} watching={store.agentNames} seen={store.agentSeen} onToast={store.toast} /> : null
  // edits made offline wait to be sent: the count says so, and a press sends them now
  const unsavedButton = store.pending ? (
    <button type="button" className="status unsaved-count" aria-live="polite" aria-label={`${store.pending} change${store.pending === 1 ? '' : 's'} not saved. Retry now`} onClick={store.retry}>
      <span className={`dot ${store.online ? 'on' : 'off'}`} aria-hidden="true" />
      {store.online ? 'saving…' : phone ? `${store.pending} not saved` : `offline · ${store.pending} not saved`}
    </button>
  ) : null
  if (compact || runsOff)
    return (
      <PhoneHeader
        back={back}
        title={name}
        editing={editing}
        narrow={phone}
        kind={kind}
        answeredBy={answeredBy}
        menu={store.board ? { presence: watching, watching: store.agentWatching, connected: store.online, handed, onHandoff, onGoTo, highlights, onHighlights, boardId: store.board.id, navigate } : undefined}
        panelOpen={panelOpen}
        setPanelOpen={setPanelOpen}
        unsaved={unsavedButton}
      />
    )
  return (
    <header ref={row} className="header">
      {back}
      {name}
      {kind && <span className="kind">{kind}</span>}
      <span className="spacer" />
      <span className="presence" role="status" title={store.agentNames.length > 1 ? `Watching: ${store.agentNames.join(', ')}` : undefined}>
        <span className={`dot ${store.agentWatching ? 'watching' : ''}`} aria-hidden="true" />
        <span className="label">{watching}</span>
      </span>
      {answeredBy}
      {store.board && <StudioControl boardId={store.board.id} />}
      {handed ? (
        <span className="handed" role="status">
          Handed to agent
        </span>
      ) : (
        <button
          type="button"
          className="primary handoff"
          disabled={!store.agentWatching}
          data-tip="Agent is not watching"
          onClick={onHandoff}
        >
          Hand to agent
        </button>
      )}
      {onGoTo && (
        <button type="button" className="ghost goto-btn" onClick={onGoTo} aria-keyshortcuts="Meta+K Control+K" title="Go to a frame or item (⌘K / Ctrl+K)">
          Go to…
        </button>
      )}
      <a
        className="home"
        href="/agents"
        aria-label="Connected agents"
        title="Connected agents: tokens, connect requests"
        onClick={(e) => {
          e.preventDefault()
          navigate('/agents')
        }}
      >
        Agents
      </a>
      <a className="home" href="/docs">
        Docs
      </a>
      <span className="status seq" title="Number of changes so far">
        <span className="mono">seq {store.board?.seq ?? 0}</span>
      </span>
      {unsavedButton ?? (
        <span className="status" role="status">
          <span className={`dot ${store.online ? 'on' : 'off'}`} aria-hidden="true" />
          {store.online ? 'live' : 'offline'}
        </span>
      )}
      <button className="ghost" aria-pressed={panelOpen} aria-controls="board-panel" onClick={() => setPanelOpen(!panelOpen)}>
        {panelOpen ? 'Hide panel' : 'Show panel'}
      </button>
    </header>
  )
}

/** "Agent is watching", "codex-laptop is watching", "2 agents are watching". */
export function watchingLabel(watching: boolean, names: string[]): string {
  if (!watching) return 'Agent is away'
  const named = names.filter((n) => n !== 'agent')
  if (names.length > 1) return `${names.length} agents are watching`
  return named.length === 1 ? `${named[0]} is watching` : 'Agent is watching'
}

export function navigate(path: string) {
  history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
