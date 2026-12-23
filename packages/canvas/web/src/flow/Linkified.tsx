// Text with clickable links (src/boardLink.ts says what is one): a web address opens a new tab, a link to something on
// this board moves the view there on this page. A click does not select, drag or start editing the item it sits on.
import { createContext, useContext, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { linkParts, type TextLink } from '../../../src/boardLink'

export { linkParts } from '../../../src/boardLink'

/** A link to something on this board, as the page knows it. */
export interface BoardLinkView {
  /** its full address, for a new tab */
  href: string
  title: string
  /** the name of what it leads to; undefined: nothing on this board has that name */
  name?: string
}

export interface BoardLinkApi {
  /** undefined: the link leads elsewhere */
  look: (href: string) => BoardLinkView | undefined
  go: (link: TextLink, from: HTMLElement, keyboard: boolean) => void
  /** a link just moved the view: a press now is the second half of a double click, on whatever came under it */
  settling: () => boolean
}

/** Set by the board page (flow/useLinkJumps.ts); without it a short link is only its label. */
export const BoardLinkContext = createContext<BoardLinkApi | null>(null)

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
/** ⌘, Ctrl, Shift or the middle button: the browser's own new tab or window */
const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

function ItemLink({ link }: { link: TextLink }) {
  const api = useContext(BoardLinkContext)
  const at = api?.look(link.href)
  if (!at && link.href.startsWith('#')) return <>{link.label}</>
  const common = { onPointerDown: stop, onMouseDown: stop, onDoubleClick: stop }
  if (!api || !at)
    return (
      <a className="item-link nodrag nopan" href={link.href} target="_blank" rel="noopener noreferrer" title={link.href} {...common} onClick={(e) => {
        e.stopPropagation()
        if (plain(e) && e.detail > 0 && api?.settling()) e.preventDefault()
      }}>
        {link.label}
      </a>
    )
  return (
    <a
      className={`item-link nodrag nopan ${at.name === undefined ? 'missing' : 'on-board'}`}
      href={at.href}
      title={at.title}
      draggable={false}
      {...common}
      onClick={(e) => {
        e.stopPropagation()
        if (!plain(e)) return
        e.preventDefault()
        api.go(link, e.currentTarget, e.detail === 0)
      }}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Enter') return
        e.stopPropagation() // React Flow would select the item it sits on
        if (e.repeat) e.preventDefault()
      }}
    >
      {link.label}
    </a>
  )
}

/** `parts`: the text already split, when it is laid out in lines (boardLink.ts linkLines). */
export function Linkified({ text, parts = linkParts(text) }: { text: string; parts?: Array<string | TextLink> }): ReactNode {
  if (parts.every((p) => typeof p === 'string')) return parts.join('')
  return parts.map((p, i) => (typeof p === 'string' ? p : <ItemLink key={i} link={p} />))
}

/** The links to places on this board in a text, one a row: for a text too small or too cut off to press on the board. */
export function LinksInText({ text }: { text: string }) {
  const api = useContext(BoardLinkContext)
  if (!api) return null
  const links = linkParts(text).flatMap((p) => {
    const at = typeof p === 'string' ? undefined : api.look(p.href)
    return at ? [{ ...(p as TextLink), at }] : []
  })
  if (!links.length) return null
  return (
    <section className="insp-sec text-links" aria-label="Links in the text">
      <h3>Links in the text</h3>
      <ul>
        {links.map((l, i) => (
          <li key={i}>
            <a
              className="text-link-row"
              href={l.at.href}
              title={l.at.title}
              onClick={(e) => {
                if (!plain(e)) return
                e.preventDefault()
                api.go(l, e.currentTarget, e.detail === 0)
              }}
            >
              <span className="text-link-label">{l.label}</span>
              <span className="muted">{l.at.name ?? 'not on this board'}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
