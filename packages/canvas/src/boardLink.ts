// Links in an item's text (docs/canvas.md "Links in text"): what becomes a link, the words the page shows for it, and
// where one that points at this board leads. Bare http(s) / mailto addresses and Markdown `[label](address)` are links;
// so is `[label](#ref)`, a place on the same board without a host: an item id, a frame's diagram key, or
// `<diagram key>/<element id>` (the form `traces` use, which survives a redraw). Nothing else is — never javascript: or
// data:. Pure and shared: the page draws the links, and box sizes, the layout check and the snapshot measure the label
// the page shows (shownText), not the Markdown.
import { diagramFrameId, type Board, type Item } from './model.js'

export interface TextLink {
  label: string
  /** the address as written: a URL, or `#ref` for a place on this board */
  href: string
}

// ASCII only in a bare address, so a following 「，」 is not swallowed
const LINK = /\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+|#[\p{L}\p{N}_][^\s()]*)\)|((?:https?:\/\/|mailto:)[^\s<>"'`\u0080-\uffff]+[^\s<>"'`.,;:!?)\]}\u0080-\uffff])/gu

/** Split text into plain strings and links. */
export function linkParts(text: string): Array<string | TextLink> {
  const out: Array<string | TextLink> = []
  let last = 0
  for (const m of text.matchAll(LINK)) {
    const at = m.index ?? 0
    // code, not a link: `list[0](#1)` — an ASCII word or a bracket right before a short link
    if (m[2]?.startsWith('#') && /[A-Za-z0-9_\])]/.test(text[at - 1] ?? '')) continue
    if (at > last) out.push(text.slice(last, at))
    out.push(m[2] ? { label: m[1], href: m[2] } : { label: m[3], href: m[3] })
    last = at + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** The text as the page shows it: each link as its label. */
export function shownText(text: string): string {
  if (!text.includes('](')) return text
  return linkParts(text).map((p) => (typeof p === 'string' ? p : p.label)).join('')
}

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

// not URL.canParse: older Safari (before 17) lacks it
const parse = (s: string): URL | undefined => {
  try {
    return new URL(s)
  } catch {
    return undefined
  }
}

const isLoopback = (host: string) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]'

/** Is `url` on the canvas this board is open on: the same origin, or this machine under its other name. */
function sameCanvas(url: URL, origins: string[]): boolean {
  return origins.some((origin) => {
    if (url.origin === origin) return true
    const here = parse(origin)
    return !!here && isLoopback(url.hostname) && isLoopback(here.hostname) && url.port === here.port
  })
}

/**
 * The place on this board a link names: the ref of `#ref`, or the item / frame of a full `/b/<this board>?focus=…` or
 * `?frame=…` address on this canvas (`origins`: the addresses it is known by; none = short links only). Undefined for every other link: another
 * site, another board, the board itself.
 */
export function boardRef(href: string, board: { id: string }, origins: string[] = []): { ref: string } | { focus: string } | { frame: string } | undefined {
  if (href.startsWith('#')) return { ref: decoded(href.slice(1)) }
  if (!/^https?:/i.test(href)) return undefined
  const url = parse(href)
  if (!url || !sameCanvas(url, origins)) return undefined
  const m = /^\/b\/([^/]+)\/?$/.exec(url.pathname)
  if (!m || decoded(m[1]) !== board.id) return undefined
  const focus = url.searchParams.get('focus')
  if (focus) return { focus }
  const frame = url.searchParams.get('frame')
  return frame ? { frame } : undefined
}

/** The item a place on this board (boardRef) is, or undefined when the board has none. An item's own id comes first. */
export function boardRefTarget(board: Pick<Board, 'items'>, at: NonNullable<ReturnType<typeof boardRef>>): Item | undefined {
  // own keys only: a link to #constructor names no item
  const item = (id: string) => (Object.hasOwn(board.items, id) ? board.items[id] : undefined)
  if ('focus' in at) return item(at.focus)
  if ('frame' in at) return item(diagramFrameId(at.frame))
  const own = item(at.ref) ?? item(diagramFrameId(at.ref))
  if (own) return own
  const slash = at.ref.indexOf('/')
  if (slash <= 0 || slash === at.ref.length - 1) return undefined
  const ref = { key: at.ref.slice(0, slash), element: at.ref.slice(slash + 1) }
  const all = Object.values(board.items)
  // what is drawn as a box first; then an element drawn as a line (an activity without a work object), then a card
  return (
    traceTarget(all.filter((i) => i.type !== 'arrow' && i.type !== 'comment'), ref) ??
    traceTarget(all.filter((i) => i.type === 'arrow'), ref) ??
    traceTarget(all.filter((i) => i.type === 'comment'), ref)
  )
}

/** The links in `text` that point at a place this board does not have. */
export function deadLinks(board: Pick<Board, 'id' | 'items'>, text: string, origins?: string[]): TextLink[] {
  return linkParts(text).filter((p): p is TextLink => {
    if (typeof p === 'string') return false
    const at = boardRef(p.href, board, origins)
    return !!at && !boardRefTarget(board, at)
  })
}

/** Kanban's legacy card id suffix: the id (or title) with runs of other characters turned into '-'. */
const legacyCardSuffix = (element: string) => element.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')

/**
 * The item a trace points at. By `data.element` first (the main sticky rather than a repeated
 * person/system occurrence); a domain story's declared work object (drawn once per sentence, each card
 * carrying its sentence's element) is its first card, as for a note or a group on it; for items drawn
 * before a template set `data.element`, by the id convention `<key>.<role>.<element>` (kanban:
 * `<key>.card.<sanitised id or title>`). A ref without an element (`'<key>'`) is the diagram's frame.
 */
export function traceTarget(pool: Item[], ref: { key: string; element?: string }): Item | undefined {
  if (!ref.element) return pool.find((i) => i.id === diagramFrameId(ref.key))
  const inDiagram = pool.filter((i) => i.id.startsWith(`${ref.key}.`))
  const byElement = inDiagram.filter((i) => i.data?.element === ref.element)
  const pick = (hits: Item[]) => hits.find((i) => !i.data?.occurrence) ?? hits[0]
  if (byElement.length) return pick(byElement)
  const seq = (i: Item) => (typeof i.data?.seq === 'number' ? i.data.seq : Infinity)
  const byWorkObject = inDiagram.filter((i) => i.data?.workObject === ref.element).sort((a, b) => seq(a) - seq(b))
  if (byWorkObject.length) return byWorkObject[0]
  const suffixes = new Set([ref.element, legacyCardSuffix(ref.element)].filter(Boolean))
  // `<key>.<role>.<element>`: exactly one segment (the role) between the key and the element
  const byId = inDiagram.filter((i) => {
    const rest = i.id.slice(ref.key.length + 1)
    const dot = rest.indexOf('.')
    return dot > 0 && suffixes.has(rest.slice(dot + 1))
  })
  return pick(byId)
}

/**
 * A text with links as laid out in `lines` (wrapped, perhaps cut with …, from shownText): the same lines joined by \n,
 * with each link where its label is, in pieces when it wraps.
 */
export function linkLines(text: string, lines: string[]): Array<string | TextLink> {
  const joined = lines.join('\n')
  const parts = linkParts(text)
  if (parts.every((p) => typeof p === 'string')) return [joined]
  const chars = parts.flatMap((p): Array<{ c: string; link?: TextLink }> => (typeof p === 'string' ? [...p].map((c) => ({ c })) : [...p.label].map((c) => ({ c, link: p }))))
  const out: Array<{ text: string; link?: TextLink }> = []
  let i = 0
  for (const c of joined) {
    // wrapping drops or adds only white space; a cut adds …
    const blank = /\s/.test(c)
    if (!blank) while (i < chars.length && /\s/.test(chars[i].c)) i++
    const hit = chars[i]?.c === c ? chars[i++] : undefined
    const last = out[out.length - 1]
    const link = hit ? hit.link : blank && c !== '\n' ? last?.link : undefined
    if (last && last.link === link) last.text += c
    else out.push({ text: c, link })
  }
  return out.map((o) => (o.link ? { label: o.text, href: o.link.href } : o.text))
}
