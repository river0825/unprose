// The Inspector's highlights: the categories of what is selected, and under each what else it marks — each entry shows it on
// the board, › opens it (inspector/panelNav.tsx). Which members, and their words: diagrams/highlightMembers.ts.
import { useRef, useState } from 'react'
import type { Board, Item } from '../../../src/model'
import { highlightsOf, type DsHighlightMark } from '../../../src/diagrams/dsHighlights'
import { highlightMembers, isHighlightLegend, type HighlightMember } from '../diagrams/highlightMembers'
import { HighlightRow, HighlightTab } from '../flow/Highlights'
import { PanelLink } from '../inspector/panelNav'

const FEW = 6

function MemberList({ members, label, none, onSelect }: { members: HighlightMember[]; label: string; none: string; onSelect: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  // folded from its end, the list would be left above what the panel shows
  const toggle = () => {
    const box = list.current
    const top = box?.closest('.panel-body')?.getBoundingClientRect().top ?? 0
    if (all && box && box.getBoundingClientRect().top < top) box.scrollIntoView({ block: 'start' })
    setAll(!all)
  }
  if (!members.length) return <p className="muted dg-members-none">{none}</p>
  return (
    <>
      <ul ref={list} className="dg-members" aria-label={label}>
        {(all ? members : members.slice(0, FEW)).map((m) => (
          <li key={m.ids[0]}>
            <PanelLink id={m.ids[0]} ids={m.ids} name={m.sub ? `${m.name} (${m.sub})` : m.name} className="wire-block" onSelect={onSelect}>
              <span className="dg-member-name">{m.name}</span>
              {m.sub ? <span className="dg-member-sub">{m.sub}</span> : null}
            </PanelLink>
          </li>
        ))}
      </ul>
      {members.length > FEW ? (
        <button type="button" className="link dg-members-more" aria-expanded={all} onClick={toggle}>
          {all ? 'Show fewer' : `Show all ${members.length}`}
        </button>
      ) : null}
    </>
  )
}

/** One of several categories: its heading folds its list. */
function Category({ mark, members, open: first, none, also = 'Also in', onSelect }: { mark: DsHighlightMark; members: HighlightMember[]; open: boolean; none: string; also?: string; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(first)
  return (
    <div className="dg-category">
      <button type="button" className="dg-category-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="dg-category-turn" aria-hidden="true">▸</span>
        <HighlightTab h={mark} />
        <span className="dg-category-name">{mark.text}</span>
        <span className="muted">({members.length})</span>
      </button>
      {open ? <MemberList members={members} label={`${also} ${mark.text}`} none={none} onSelect={onSelect} /> : null}
    </div>
  )
}

const NONE = 'Nothing has this highlight yet.'

/** A story's frame: every category of its legend, folded. */
export function StoryHighlights({ board, frameId, onSelect }: { board: Board; frameId: string; onSelect: (id: string) => void }) {
  const legend = Object.values(board.items).filter((it) => it.parent === frameId && isHighlightLegend(it))
  const lists = legend.flatMap((it) => highlightsOf(it.data).map((mark) => ({ mark, members: highlightMembers(board, it, mark.id) })))
  if (!lists.length) return null
  return (
    <div className="dg-highlights dg-story-highlights">
      <h4 className="dg-members-head">Highlights</h4>
      {lists.map(({ mark, members }) => (
        <Category key={mark.id} mark={mark} members={members} open={false} none={NONE} also="In" onSelect={onSelect} />
      ))}
    </div>
  )
}

/** Give it the item's id as its key: what was unfolded for one element is folded again for the next. */
export function HighlightMembers({ board, item, marks, onSelect }: { board: Board; item: Item; marks: DsHighlightMark[]; onSelect: (id: string) => void }) {
  if (!marks.length) return null
  const legend = isHighlightLegend(item)
  const none = legend ? NONE : 'Nothing else has this highlight.'
  const lists = marks.map((mark) => ({ mark, members: highlightMembers(board, item, mark.id) }))
  const [only] = lists
  const heading = `${legend ? 'In' : 'Also in'} this highlight (${only.members.length})`
  return (
    <div className="dg-highlights">
      {lists.length === 1 ? (
        <>
          <HighlightRow mark={only.mark} />
          {only.members.length ? <h4 className="dg-members-head">{heading}</h4> : null}
          <MemberList members={only.members} label={heading} none={none} onSelect={onSelect} />
        </>
      ) : (
        <>
          <h4 className="dg-members-head">Also in these highlights</h4>
          {lists.map(({ mark, members }, i) => (
            <Category key={mark.id} mark={mark} members={members} open={i === 0} none={none} onSelect={onSelect} />
          ))}
        </>
      )}
      <p className="muted dg-hl-from">Set under highlights in the story file.</p>
    </div>
  )
}
