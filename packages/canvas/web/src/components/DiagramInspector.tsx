// Panels for diagrams on a board (docs/diagrams.md): a selected diagram frame (kind, key, file,
// grammar findings) and a selected element inside one (what it means in the book, who it should sit
// next to, and the trace links to other diagrams). A proposed story (pending) can be accepted — asked of
// the AI, which writes the story-map file — or dismissed.
import { diagramContent } from '../diagrams/content'
import { useMemo, useState } from 'react'
import type { Board, Item } from '../../../src/model'
import { shownText } from '../../../src/boardLink'
import { checkLayout, type LayoutKind } from '../../../src/layoutCheck'
import { KIND_NAMES, diagramOf, membersOf, type DiagramInfo } from '../diagrams/frame'
import { grammarRule, neighboursOf, roleInfo, type Finding } from '../diagrams/es'
import { FINDING_KINDS, useFrameFindings } from '../diagrams/findings'
import { tracesOf } from '../diagrams/traces'
import { sameWorkObject, sentencesAt } from '../diagrams/sameObject'
import { pendingOf, type Pending } from '../inspector/pending'
import { deletedOf, describeDeleted } from '../diagrams/deleteProposal'
import { MODELS, type DiscussModel } from '../inspector/detail'
import { useModelChoice } from '../inspector/useModel'
import { useDraft } from '../drafts'
import { useFrozen } from '../flow/freeze'
import { highlightsOf } from '../../../src/diagrams/dsHighlights'
import { HighlightMembers, StoryHighlights } from './HighlightMembers'
import { headerGroups } from '../flow/headerStrips'
import { PanelLink } from '../inspector/panelNav'
import { holderOfItem } from '../../../src/routing'
import { HolderLine } from './BoardAgents'
import { FrameHandover } from './Handover'
import { PlayStoryButton } from './ReplayBar'
import { PlayMockButton } from './PlayBar'
import { ClickableList, ClickableToggle } from './Clickable'
import { isHiddenFrame } from '../../../src/hidden'
import { OpenedFrom, StructureCards } from './StructurePanel'

const nameOf = (it: Item | undefined) => shownText(it?.text ?? it?.id ?? 'missing').split('\n')[0].slice(0, 60)

function ItemLink({ it, onSelect }: { it: Item | undefined; onSelect: (id: string) => void }) {
  if (!it) return <span className="muted">missing item</span>
  return (
    <PanelLink id={it.id} name={nameOf(it)} className="wire-block" onSelect={onSelect}>
      {nameOf(it)}
      {it.role ? <span className="wire-note">{it.role.replace(/-/g, ' ')}</span> : null}
    </PanelLink>
  )
}

/** A selected diagram frame. */
export function DiagramFramePanel({ board, diagram, onSelect, onOpenFile }: { board: Board; diagram: DiagramInfo & { frame: Item }; onSelect: (id: string) => void; onOpenFile: (path: string) => void }) {
  const findings = useFrameFindings(board, diagram.frame, diagram.key, diagram.level, diagram.source, diagram.kind)
  const count = membersOf(board, diagram.frame.id).length
  // its contents are not drawn (docs/canvas.md "Hiding a frame"): nothing to play, check or click through
  const hidden = isHiddenFrame(diagram.frame)
  return (
    <section className="dg-panel" aria-label="Diagram">
      <div className="insp-head">
        <span className={`insp-kind dg-kind k-${diagram.kind}`}>{KIND_NAMES[diagram.kind] ?? diagram.kind}</span>
      </div>
      {/* first: on a phone, and by ear, the diagram is read from this list */}
      {!hidden && diagram.kind === 'structure' ? <StructureCards board={board} diagramKey={diagram.key} onSelect={onSelect} /> : null}
      <dl className="kv">
        <dt>Key</dt>
        <dd className="mono">{diagram.key}</dd>
        {diagram.level ? (
          <>
            <dt>Level</dt>
            <dd>{diagram.level.replace(/-/g, ' ')}</dd>
          </>
        ) : null}
        <dt>File</dt>
        <dd>
          {diagram.source ? (
            <button type="button" className="link mono" onClick={() => onOpenFile(diagram.source!)} title="Open in Files">
              {diagram.source}
            </button>
          ) : (
            <span className="muted">not backed by a file yet</span>
          )}
        </dd>
        {/* a structure's list above says how many: its groups and legend are not among them */}
        {diagram.kind === 'structure' && !hidden ? null : (
          <>
            <dt>Elements</dt>
            <dd>{count}</dd>
          </>
        )}
      </dl>
      <HolderLine holder={holderOfItem(board, diagram.frame)}>
        <FrameHandover board={board} diagramKey={diagram.key} />
      </HolderLine>
      {hidden ? <p className="muted">Its contents are hidden on the board, for everyone: Show on the frame (or right-click it → Show contents) draws them again.</p> : null}
      {!hidden && diagram.kind === 'domain-story' ? (
        <>
          <p className="dg-replay">
            <PlayStoryButton frameId={diagram.frame.id} /> <span className="muted">sentence by sentence, as in Egon.io</span>
          </p>
          <StoryHighlights key={diagram.frame.id} board={board} frameId={diagram.frame.id} onSelect={onSelect} />
        </>
      ) : null}
      {!hidden && diagram.kind === 'ui-mock' ? (
        <>
          <p className="dg-replay">
            <PlayMockButton frameId={diagram.frame.id} /> <span className="muted">operate the screens: goto buttons, selects, tabs, fields</span>
          </p>
          <ClickableToggle />
        </>
      ) : null}
      {hidden ? null : (
        <>
          <FreezeToggle board={board} diagramKey={diagram.key} />
          {FINDING_KINDS.has(diagram.kind) ? <Findings findings={findings} board={board} onSelect={onSelect} kind={diagram.kind} unread={diagram.kind === 'structure' && !diagramContent(board, diagram.key, diagram.source)} /> : null}
          <LayoutFindings board={board} diagramKey={diagram.key} onSelect={onSelect} />
          {diagram.kind === 'ui-mock' ? <ClickableList board={board} frameId={diagram.frame.id} onSelect={onSelect} /> : null}
        </>
      )}
      <OpenedFrom board={board} diagramKey={diagram.key} onSelect={onSelect} />
    </section>
  )
}

const LAYOUT_TAGS: Record<LayoutKind, string> = { overlap: 'overlap', clipped: 'cut off', group: 'groups overlap', label: 'wire label', 'outside-parent': 'outside', 'off-lane': 'off lane', oversized: 'too big', 'moved-by-layout': 'drawn elsewhere', 'comment-covers': 'comment covers', 'comment-outside': 'comment outside', 'wire-through': 'line through', 'wire-overlap': 'lines overlap', 'dead-link': 'broken link' }

/** The layout check (src/layoutCheck.ts): what overlaps, is cut off, sticks out or is far too big in this frame — the same findings agents get. */
function LayoutFindings({ board, diagramKey, onSelect }: { board: Board; diagramKey: string; onSelect: (id: string) => void }) {
  const report = useMemo(() => {
    try {
      return checkLayout(board, { frame: diagramKey, limit: 50, origins: [location.origin] })
    } catch {
      return undefined
    }
  }, [board, diagramKey])
  if (!report) return null
  const total = Object.values(report.counts).reduce((n, c) => n + c, 0)
  return (
    <section className="insp-sec">
      <h3>
        Layout <span className="muted">({total ? `${total} to look at` : 'nothing to fix'})</span>
      </h3>
      {total ? (
        <ul className="dg-findings">
          {report.findings.map((f, i) => {
            const it = board.items[f.id]
            return (
              <li key={`${f.id}-${f.kind}-${i}`} title={f.suggestion}>
                <span className="dg-sev layout">{LAYOUT_TAGS[f.kind]}</span>{' '}
                {it ? (
                  <PanelLink id={it.id} name={nameOf(it)} className="link dg-finding" onSelect={onSelect}>
                    {f.message}
                  </PanelLink>
                ) : (
                  <span>{f.message}</span>
                )}{' '}
                <span className="muted dg-fix">{f.suggestion}</span>
              </li>
            )
          })}
          {total > report.findings.length ? <li className="muted">… {total - report.findings.length} more</li> : null}
        </ul>
      ) : (
        <p className="muted">Nothing overlaps, sticks out or is cut off, and every link has a target.</p>
      )}
    </section>
  )
}

/** Spreadsheet-style frozen headers for this frame (flow/FrozenHeaders.tsx); only shown when the frame has any. */
function FreezeToggle({ board, diagramKey }: { board: Board; diagramKey: string }) {
  const [on, setOn] = useFrozen(board.id, diagramKey)
  const has = headerGroups(board).some((g) => g.key === diagramKey)
  if (!has) return null
  return (
    <label className="dg-freeze">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
      Freeze headers <span className="muted">— keep column and row titles in view while you pan</span>
    </label>
  )
}

const ALL_CLEAR: Record<string, string> = {
  'domain-story': 'Every actor takes part, every work object is in a sentence, and every reference resolves.',
  structure: 'awd design lint finds nothing: everyone has a link, every line says what it passes on, and every fact has a date.',
  'ui-mock': 'awd design lint finds nothing: every field is known, every goto and flow has its screen, tables are even.',
}

/** `unread`: the board has no copy of the file, so there was nothing to check — which is not the same as nothing to fix. */
function Findings({ findings, board, onSelect, kind, unread }: { findings: Finding[]; board: Board; onSelect: (id: string) => void; kind: string; unread?: boolean }) {
  return (
    <section className="insp-sec dg-checks">
      <h3>
        {kind === 'ui-mock' || kind === 'structure' ? 'Checks' : 'Grammar'} <span className="muted">({findings.length ? `${findings.length} to look at` : unread ? 'not checked' : 'nothing to fix'})</span>
      </h3>
      {findings.length ? (
        <ul className="dg-findings">
          {findings.map((f, i) => {
            const it = board.items[f.elementId]
            return (
              <li key={`${f.elementId}-${i}`}>
                {f.severity === 'info' || f.severity === 'error' ? <span className={`dg-sev ${f.severity}`}>{f.severity}</span> : kind === 'ui-mock' || kind === 'structure' ? <span className="dg-sev warning">warning</span> : null}{' '}
                {it ? (
                  // a click shows the element on the board (the panel stays on the frame); › opens its details
                  <PanelLink id={it.id} name={nameOf(it)} className="link dg-finding" onSelect={onSelect}>
                    {f.message}
                  </PanelLink>
                ) : (
                  <span>{f.message}</span>
                )}{' '}
                {f.page ? <span className="muted">{f.page}</span> : it && kind === 'ui-mock' && it.data?.element ? <span className="muted mono">{String(it.data.element)}</span> : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted">{unread ? 'This board has no copy of the diagram’s file, so there is nothing to check. Ask your agent to write the diagram to a file and draw it from there.' : ALL_CLEAR[kind] ?? 'Every command has its system, every event→command its policy, and no hotspot is open.'}</p>
      )}
    </section>
  )
}

/** A selected element inside a diagram frame (or a legacy diagram board). */
export function DiagramElementPanel({
  board,
  item,
  onSelect,
  onProposalChat,
  onDismiss,
  onUndo,
}: {
  board: Board
  item: Item
  onSelect: (id: string) => void
  onProposalChat: (ids: string[], text: string, model: DiscussModel, proposal: Pending) => void
  onDismiss: (id: string) => void
  /** takes back a deletion the file still has */
  onUndo?: (id: string) => void
}) {
  const diagram = diagramOf(board, item)
  if (!diagram) return null
  const info = roleInfo(diagram.kind, item)
  const nb = diagram.kind === 'event-storming' && diagram.frame ? neighboursOf(board, diagram.frame.id, item) : undefined
  const rule = diagram.kind === 'event-storming' ? grammarRule(item) : undefined
  const pending = pendingOf(item)
  const same = sameWorkObject(board, item)
  const marks = highlightsOf(item.data)
  if (!info && !pending && !same.length && !marks.length) return null
  return (
    <section className="dg-panel" aria-label="Diagram element">
      <div className="insp-head">
        <span className={`insp-kind dg-kind k-${diagram.kind}`}>{KIND_NAMES[diagram.kind] ?? diagram.kind}</span>
        {info ? <span className="dg-role">{info.name}</span> : null}
      </div>
      {/* above the long explanation: on a phone the panel shows only its first lines */}
      <HighlightMembers key={item.id} board={board} item={item} marks={marks} onSelect={onSelect} />
      {info ? (
        <p className="dg-meaning">
          {info.meaning} <span className="muted">({info.colour} · {info.page})</span>
        </p>
      ) : null}
      {typeof item.data?.sentence === 'string' ? (
        <p className="dg-sentence">
          <span className="muted">Sentence</span> {item.data.sentence}
        </p>
      ) : null}
      {same.length && item.data?.ds === 'actor' ? (
        <div className="dg-nb dg-same" title="This story lets actors repeat (layout.actors: repeat): the actor is drawn again where the story comes back to it — these are the same actor">
          <span className="muted">Same actor, also drawn for</span>{' '}
          {same.map((o) => {
            const said = sentencesAt(board, o)
            const name = said[0] ?? o.text ?? o.id
            return (
              <PanelLink key={o.id} id={o.id} name={name} className="wire-block" onSelect={onSelect}>
                {said.length > 1 ? `${said[0]} …` : name}
              </PanelLink>
            )
          })}
        </div>
      ) : same.length ? (
        <div className="dg-nb dg-same" title="A domain story draws a work object once per sentence that touches it: these are the same thing">
          <span className="muted">Same work object, also in</span>{' '}
          {same.map((o) => (
            <PanelLink key={o.id} id={o.id} name={typeof o.data?.sentence === 'string' ? o.data.sentence : (o.text ?? o.id)} className="wire-block" onSelect={onSelect}>
              {typeof o.data?.sentence === 'string' ? o.data.sentence : `sentence ${String(o.data?.seq ?? '?')}`}
            </PanelLink>
          ))}
        </div>
      ) : null}
      {typeof item.data?.note === 'string' ? <p className="muted">{item.data.note}</p> : null}
      {pending?.kind === 'add' && item.type !== 'arrow' ? <StoryProposal key={item.id} board={board} item={item} pending={pending} onProposalChat={onProposalChat} onDismiss={onDismiss} /> : null}
      {deletedOf(item) && pending ? <DeletedProposal key={item.id} board={board} item={item} pending={pending} onProposalChat={onProposalChat} onUndo={onUndo} /> : null}
      {rule || (nb && (nb.before.length || nb.after.length)) ? (
        <section className="insp-sec">
          <h3>Grammar</h3>
          {rule ? <p className="muted dg-rule">{rule}</p> : null}
          {nb?.before.length ? (
            <div className="dg-nb">
              <span className="muted">Before</span> {nb.before.map((it) => <ItemLink key={it.id} it={it} onSelect={onSelect} />)}
            </div>
          ) : null}
          {nb?.after.length ? (
            <div className="dg-nb">
              <span className="muted">After</span> {nb.after.map((it) => <ItemLink key={it.id} it={it} onSelect={onSelect} />)}
            </div>
          ) : null}
        </section>
      ) : null}
    </section>
  )
}

/** A story the agent proposed (docs/diagrams.md §4): accept = ask the AI to write it; dismiss = drop it. */
/** The person deleted something the file drew: ask the AI to remove it from the file, or take the deletion back. */
function DeletedProposal({ board, item, pending, onProposalChat, onUndo }: { board: Board; item: Item; pending: Pending; onProposalChat: (ids: string[], text: string, model: DiscussModel, proposal: Pending) => void; onUndo?: (id: string) => void }) {
  const [model, pickModel] = useModelChoice()
  const [note, setNote] = useDraft(board.id, 'note', item.id)
  const [sent, setSent] = useState(false)
  const what = item.type === 'arrow' ? `the wire${item.label ? ` “${item.label}”` : ''} (${item.from} → ${item.to})` : `“${nameOf(item)}” (${item.id})`
  const ask = () => {
    onProposalChat([item.id, ...(item.type === 'arrow' ? [item.from, item.to].filter((x): x is string => !!x) : [])], `I deleted ${what} on the board; please remove it from the file.${note.trim() ? `\n\n${note.trim()}` : ''}`, model, pending)
    setSent(true)
    setNote('')
  }
  return (
    <div className="wire-proposal remove dg-proposal" role="group" aria-label="Deleted on the board">
      <p>
        <span className="wire-tag remove">remove?</span> {describeDeleted(item)}
      </p>
      <label className="insp-model-note">
        <span className="muted">Note for the AI (optional)</span>
        <textarea value={note} rows={2} onChange={(e) => setNote(e.target.value)} placeholder="e.g. the policy should trigger the review instead" />
      </label>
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
        {onUndo ? (
          <button type="button" className="small" onClick={() => onUndo(item.id)}>
            Undo
          </button>
        ) : null}
        <button type="button" className="primary small" onClick={ask} disabled={sent}>
          {sent ? 'Sent to the AI' : 'Ask AI to remove it from the file'}
        </button>
      </div>
    </div>
  )
}

function StoryProposal({
  board,
  item,
  pending,
  onProposalChat,
  onDismiss,
}: {
  board: Board
  item: Item
  pending: Pending
  onProposalChat: (ids: string[], text: string, model: DiscussModel, proposal: Pending) => void
  onDismiss: (id: string) => void
}) {
  const [model, pickModel] = useModelChoice()
  const [note, setNote] = useDraft(board.id, 'note', item.id)
  const [sent, setSent] = useState(false)
  const from = tracesOf(board, item).filter((t) => t.rel === 'derived-from').map((t) => t.other?.id).filter(Boolean) as string[]
  const accept = () => {
    const text = `Add this proposed story to the story-map file: “${nameOf(item)}”.${note.trim() ? `\n\n${note.trim()}` : ''}`
    onProposalChat([item.id, ...from], text, model, pending)
    setSent(true)
    setNote('')
  }
  return (
    <div className="wire-proposal dg-proposal" role="group" aria-label="Proposed story">
      <p>
        <span className="wire-tag proposed">proposed</span> The agent proposes this story; the story-map file does not have it yet.
      </p>
      <label className="insp-model-note">
        <span className="muted">Note for the AI (optional)</span>
        <textarea value={note} rows={2} onChange={(e) => setNote(e.target.value)} placeholder="e.g. merge it with the story next to it" />
      </label>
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
        <button type="button" className="small" onClick={() => onDismiss(item.id)}>
          Dismiss
        </button>
        <button type="button" className="primary small" onClick={accept} disabled={sent}>
          {sent ? 'Sent to the AI' : 'Accept'}
        </button>
      </div>
    </div>
  )
}
