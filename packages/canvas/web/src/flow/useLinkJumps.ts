// Following a link in a text to something on this board: go there on this page, and come back. The view, the selection
// and the text left behind live in the browser's history (linkJump.ts), so the Back button on the board, ⌥← and the
// browser's own Back are one and the same step.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { boardRef, boardRefTarget, type TextLink } from '../../../src/boardLink'
import type { Board, Item } from '../../../src/model'
import { itemLink } from '../itemLink'
import type { BoardLinkApi } from './Linkified'
import { hiddenOf } from './hiddenFrames'
import { deadLinkText, jumpState, jumpUrl, MISSING_MS, missingText, type JumpFrom, type JumpState, type JumpTo } from './linkJump'
import { glide } from './motion'
import { nameOf } from './todoView'
import type { useViewHistory } from './useViewHistory'

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
const NAME_MAX = 40
/** a second press this soon is a double click, not another jump: on the same link, or on the one that came under it */
const TWICE_MS = 800

interface Args {
  board: Board | null
  selectedIds: string[]
  select: (ids: string[]) => void
  /** bring this item into view and select it, however it is drawn */
  show: (it: Item) => void
  flash: (ids: string[]) => void
  views: ReturnType<typeof useViewHistory>
  toast: (text: string, kind?: 'info' | 'error', opts?: { ms?: number }) => void
}

export interface LinkJumps {
  api: BoardLinkApi
  /** what the Back button returns to; null: no link was followed */
  back: { name?: string } | null
  goBack: () => void
  /** ⌥← / ⌥→: true when that step is a link's, taken through the browser's history */
  step: (dir: 'back' | 'forward') => boolean
  /** what a screen reader is told after a jump */
  said: string
}

const nodeEl = (id: string) => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`)
/** the item whose text a pressed link sits in; undefined in the panel */
const sourceOf = (el: HTMLElement) =>
  el.closest<HTMLElement>('.react-flow__node')?.dataset.id ?? el.closest<HTMLElement>('[data-edge-id]')?.dataset.edgeId

export function useLinkJumps(args: Args): LinkJumps {
  const { board } = args
  const flow = useReactFlow()
  const now = useRef(args)
  now.current = args
  const id = board?.id
  const [to, setTo] = useState<JumpTo | null>(null)
  const depth = useRef(0)
  // history.back() is answered later (popstate): one at a time, or a quick second press would leave the board
  const waiting = useRef(false)
  const pressed = useRef({ href: '', at: 0 })
  const jumpedAt = useRef(0)
  const [said, setSaid] = useState('')
  const path = useRef(location.pathname)

  const at = useCallback((next: JumpTo | undefined) => {
    depth.current = next?.depth ?? 0
    setTo(next ?? null)
  }, [])
  // after a reload the entry still says what Back returns to
  useEffect(() => {
    if (id) at(jumpState(history.state, id).awdTo)
  }, [id, at])

  const find = useCallback((href: string) => {
    const b = now.current.board
    const ref = b ? boardRef(href, b, [location.origin]) : undefined
    return b && ref ? { ref: Object.values(ref)[0] as string, item: boardRefTarget(b, ref) } : undefined
  }, [])

  useEffect(() => {
    const on = () => {
      const { board: b, views, select, flash, show, toast } = now.current
      waiting.current = false
      if (!b || location.pathname !== path.current) return
      const s = jumpState(history.state, b.id)
      const next = s.awdTo?.depth ?? 0
      const was = depth.current
      if (next === was) return
      for (let i = next; i < was; i++) views.unwind()
      for (let i = was; i < next; i++) views.rewind()
      at(s.awdTo)
      const f = s.awdFrom
      if (f) {
        void flow.setViewport(f.view, { duration: glide(300) })
        select(f.selected.filter((i) => b.items[i]))
        if (f.source && b.items[f.source]) flash([f.source])
        setSaid(`Back at ${f.name ? `“${f.name}”` : 'where you were'}.`)
        // only a jump by keyboard remembers its link
        if (f.link)
          setTimeout(() => {
            const el = f.source ? nodeEl(f.source) : null
            const link = [...(el?.querySelectorAll<HTMLElement>('a.item-link') ?? [])].find((a) => a.getAttribute('href') === f.link)
            ;(link ?? el)?.focus({ preventScroll: true })
          }, glide(300) + 50)
      } else if (s.awdTo) {
        const hit = find(s.awdTo.href)
        if (hit?.item) show(hit.item)
        else if (hit) toast(missingText(hit.ref), 'error', { ms: MISSING_MS })
      }
    }
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [flow, at, find])

  const settling = useCallback(() => Date.now() - jumpedAt.current < TWICE_MS, [])
  const go = useCallback(
    ({ href, label }: TextLink, el: HTMLElement, keyboard: boolean) => {
      const { board: b, views, selectedIds, show, toast } = now.current
      const hit = find(href)
      if (!b || !hit) return
      const t = Date.now()
      if (pressed.current.href === href && t - pressed.current.at < TWICE_MS) return
      if (!keyboard && settling()) return
      pressed.current = { href, at: t }
      if (!hit.item) return toast(label === hit.ref ? missingText(label) : deadLinkText(label), 'error', { ms: MISSING_MS })
      jumpedAt.current = t
      const target = hit.item
      const source = sourceOf(el) ?? (selectedIds.length === 1 ? selectedIds[0] : undefined)
      const from = source ? b.items[source] : undefined
      const name = from && nameOf(from, NAME_MAX)
      const left: JumpFrom = {
        board: b.id,
        view: flow.getViewport(),
        selected: selectedIds,
        ...(source ? { source, name } : {}),
        ...(keyboard ? { link: el.getAttribute('href') ?? undefined } : {}),
      }
      const next: JumpTo = { board: b.id, href, depth: depth.current + 1, ...(name ? { back: name } : {}) }
      history.replaceState({ ...(history.state as object | null), awdFrom: left } satisfies JumpState, '')
      history.pushState({ awdTo: next } satisfies JumpState, '', jumpUrl(location.href, itemLink(b, target, location.origin)))
      at(next)
      views.mark(true)
      show(target)
      const hidden = hiddenOf(b)?.frameOf.get(target.id)
      // a hidden frame is announced by its toast
      setSaid(hidden ? '' : `Moved to “${nameOf(target, NAME_MAX)}”. Back returns to ${name ? `“${name}”` : 'where you were'}.`)
      if (keyboard) setTimeout(() => nodeEl(hidden ?? target.id)?.focus({ preventScroll: true }), glide(350) + 50)
    },
    [flow, at, find, settling],
  )

  const goBack = useCallback(() => {
    if (waiting.current || depth.current < 1) return
    waiting.current = true
    history.back()
  }, [])
  const { views } = args
  const step = useCallback(
    (dir: 'back' | 'forward') => {
      if (waiting.current) return true
      if (!views.byLink(dir) || (dir === 'back' && depth.current < 1)) return false
      waiting.current = true
      if (dir === 'back') history.back()
      else history.forward()
      return true
    },
    [views],
  )

  const api = useMemo<BoardLinkApi>(
    () => ({
      look: (href) => {
        const hit = find(href)
        if (!board || !hit) return undefined
        if (!hit.item) return { href: `${itemLink(board, undefined, location.origin)}?focus=${encodeURIComponent(hit.ref)}`, title: `Not on this board: ${hit.ref}` }
        const name = nameOf(hit.item, NAME_MAX)
        const hidden = hiddenOf(board)?.frameOf.get(hit.item.id)
        const frame = hidden ? board.items[hidden] : undefined
        return {
          href: itemLink(board, hit.item, location.origin),
          name,
          title: frame ? `Go to “${name}”, in the hidden frame “${nameOf(frame, NAME_MAX)}”` : `Go to “${name}” (${MOD} click: new tab)`,
        }
      },
      go,
      settling,
    }),
    [board, find, go, settling],
  )

  return { api, back: to ? { name: to.back } : null, goBack, step, said }
}
