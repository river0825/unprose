// The side panel for a structure diagram (docs/diagrams.md "structure"): on a phone the whole diagram is too small to
// read, so this is where a card is read. A row goes to the card at its other end, so a structure can be walked here.
import { Fragment, useContext, type ReactNode } from 'react'
import type { Board, Item } from '../../../src/model'
import { diagramFrameId } from '../../../src/model'
import { titleOf } from '../../../src/structureCard'
import { structureOf } from '../../../src/structureWires'
import { itemLink } from '../itemLink'
import { cardsOf, daysAgo, groupsOf, linesOf, openedFrom, wordOf, type LineRow, type StructurePart } from '../diagrams/structurePanel'
import { BoardLinkContext } from '../flow/Linkified'
import { missingText } from '../flow/linkJump'
import { KindIcon, LineSample } from '../flow/nodes/StructureNode'

const nameOf = (it: Item) => it.text?.split('\n')[0].trim() || it.id

function Row({ id, onSelect, lead, name, note }: { id: string; onSelect: (id: string) => void; lead: ReactNode; name: string; note?: string }) {
  return (
    <li>
      <button type="button" className="st-row" data-item-link={id} onClick={() => onSelect(id)}>
        {lead}
        <span className="st-row-name">{name}</span>
        {note ? <span className="st-row-note">{note}</span> : null}
      </button>
    </li>
  )
}

/** A card: its kind and its name. */
const CardRow = ({ it, onSelect }: { it: Item; onSelect: (id: string) => void }) => {
  const s = structureOf(it) as StructurePart<'node'>
  return (
    <Row
      id={it.id}
      onSelect={onSelect}
      lead={
        <>
          <KindIcon kind={s.node.kind} size={20} />
          <span className="visually-hidden">{wordOf(s, s.node.kind)}: </span>
        </>
      }
      name={nameOf(it)}
    />
  )
}

function Lines({ title, rows, s, onSelect }: { title: string; rows: LineRow[]; s: StructurePart<'node'>; onSelect: (id: string) => void }) {
  if (!rows.length) return null
  return (
    <section className="insp-sec">
      <h3>
        {title} <span className="muted">({rows.length})</span>
      </h3>
      <ul className="st-rows">
        {rows.map((r) => (
          <Row
            key={r.id}
            id={r.other.id}
            onSelect={onSelect}
            lead={
              <>
                <LineSample kind={r.kind} />
                <span className="visually-hidden">{wordOf(s, r.kind)}: </span>
              </>
            }
            name={nameOf(r.other)}
            note={r.label}
          />
        ))}
      </ul>
    </section>
  )
}

/** The way to the diagram a card opens; in words when that diagram is not on this board. */
function Opens({ board, opens }: { board: Board; opens: string }) {
  const links = useContext(BoardLinkContext)
  const title = titleOf(board.items[diagramFrameId(opens)], opens)
  if (!title) return <p className="st-open-missing">{missingText(opens)}</p>
  const href = `${itemLink(board, undefined, location.origin)}?frame=${encodeURIComponent(opens)}`
  return (
    <a
      className="st-open"
      href={href}
      onClick={(e) => {
        if (!links || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        links.go({ href, label: title }, e.currentTarget, e.detail === 0)
      }}
    >
      Open “{title}”
    </a>
  )
}

/** A selected card, group or line of a structure diagram. */
export function StructurePanel({ board, item, onSelect }: { board: Board; item: Item; onSelect: (id: string) => void }) {
  const s = structureOf(item)
  if (s?.part === 'node') return <CardPanel board={board} item={item} s={s} onSelect={onSelect} />
  if (s?.part === 'group') {
    const cards = cardsOf(board, s.of).filter((c) => groupsOf(board, c).some((g) => g.id === item.id))
    return (
      <section className="dg-panel" aria-label="Group">
        <Cards title="In this group" cards={cards} onSelect={onSelect} />
      </section>
    )
  }
  if (s?.part === 'link') {
    // the file's own word for the kind is kept with the cards
    const end = item.from ? structureOf(board.items[item.from]) : undefined
    return (
      <p className="st-kind">
        <LineSample kind={s.kind} /> {wordOf(end?.part === 'node' ? end : undefined, s.kind)}
      </p>
    )
  }
  return null
}

function CardPanel({ board, item, s, onSelect }: { board: Board; item: Item; s: StructurePart<'node'>; onSelect: (id: string) => void }) {
  const { node } = s
  const { to, from } = linesOf(board, item)
  const groups = groupsOf(board, item)
  // one date under the facts when they share it, as on the card; else each says its own
  const dates = [...new Set(node.facts.map((f) => f.as_of))]
  const asOf = (d: string) => {
    const ago = daysAgo(d)
    return `${wordOf(s, 'as_of')} ${d}${ago ? `, ${ago}` : ''}`
  }
  return (
    <section className="dg-panel st-panel" aria-label="Structure card">
      <p className="st-kind">
        <KindIcon kind={node.kind} /> {wordOf(s, node.kind)}
      </p>
      <p className="st-does">{node.does}</p>
      {node.opens ? <Opens board={board} opens={node.opens} /> : null}
      {node.limit ? (
        <section className="insp-sec">
          <h3>{wordOf(s, 'limit')}</h3>
          <p className="st-does">{node.limit}</p>
        </section>
      ) : null}
      {node.facts.length ? (
        <section className="insp-sec">
          <h3>Facts</h3>
          <dl className="st-facts">
            {node.facts.map((f, i) => (
              <Fragment key={i}>
                <dt>{f.label}</dt>
                <dd>
                  {f.value}
                  {dates.length > 1 && f.as_of ? <span className="muted"> {asOf(f.as_of)}</span> : null}
                </dd>
              </Fragment>
            ))}
          </dl>
          {dates.length === 1 && dates[0] ? <p className="muted">{asOf(dates[0])}</p> : null}
        </section>
      ) : null}
      {groups.length ? (
        <section className="insp-sec">
          <h3>Group</h3>
          <ul className="st-rows">
            {groups.map((g) => (
              <Row key={g.id} id={g.id} onSelect={onSelect} lead={null} name={nameOf(g)} />
            ))}
          </ul>
        </section>
      ) : null}
      <Lines title="Sends to" rows={to} s={s} onSelect={onSelect} />
      <Lines title="Gets from" rows={from} s={s} onSelect={onSelect} />
    </section>
  )
}

function Cards({ title, cards, onSelect }: { title: string; cards: Item[]; onSelect: (id: string) => void }) {
  if (!cards.length) return null
  return (
    <section className="insp-sec">
      <h3>
        {title} <span className="muted">({cards.length})</span>
      </h3>
      <ul className="st-rows">
        {cards.map((c) => (
          <CardRow key={c.id} it={c} onSelect={onSelect} />
        ))}
      </ul>
    </section>
  )
}

/** For a structure’s frame: every card in it, to read from on a phone or by ear. */
export const StructureCards = ({ board, diagramKey, onSelect }: { board: Board; diagramKey: string; onSelect: (id: string) => void }) => <Cards title="In this structure" cards={cardsOf(board, diagramKey)} onSelect={onSelect} />

/** For any diagram's frame: the structure cards that open it, so someone who came by a link finds the way up. */
export const OpenedFrom = ({ board, diagramKey, onSelect }: { board: Board; diagramKey: string; onSelect: (id: string) => void }) => <Cards title="Opened from" cards={openedFrom(board, diagramKey)} onSelect={onSelect} />
