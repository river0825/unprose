// A structure diagram's cards, groups and legend (docs/diagrams.md "structure"), drawn from the same measurements as the
// snapshot (src/structureCard.ts): every line of text and every rule sits where `cardOf` says, so the two look alike.
import { useStore, type NodeProps, type ReactFlowState } from '@xyflow/react'
import { useContext, type CSSProperties } from 'react'
import { itemLink } from '../../itemLink'
import { diagramFrameId, type Item } from '../../../../src/model'
import { cardOf, GROUP_TITLE, titleOf, STRUCTURE_COLORS, STRUCTURE_HEADS, STRUCTURE_ICONS, STRUCTURE_LINES, type StructureData } from '../../../../src/structureCard'
import { STRUCTURE_LABELS, type StructureKind, type StructureLinkKind } from '../../../../src/diagrams/structure'
import { structureOf } from '../../../../src/structureWires'
import type { ItemNode } from '../boardToFlow'
import { BoardLinkContext } from '../Linkified'
import { EditableText } from '../EditableText'
import { useEdit } from '../EditContext'
import { Rims, Shell } from './index'
import './structure.css'

type Part<K extends StructureData['part']> = Extract<StructureData, { part: K }>

/** Both themes' colours, for structure.css to pick from. */
export const kindColors = (kind: StructureKind): CSSProperties => {
  const { light, dark } = STRUCTURE_COLORS[kind]
  return Object.fromEntries([...light.map((c, i) => [`--st-l${i}`, c]), ...dark.map((c, i) => [`--st-d${i}`, c])]) as CSSProperties
}

const Icon = ({ name, x, y, size, className }: { name: keyof typeof STRUCTURE_ICONS; x: number; y: number; size: number; className: string }) => (
  <path className={`st-icon ${className}`} d={STRUCTURE_ICONS[name]} transform={`translate(${x} ${y}) scale(${size / 24})`} />
)

/** The icon of a kind of node on its colour. */
export function KindIcon({ kind, size = 28 }: { kind: StructureKind; size?: number }) {
  return (
    <svg className="st-colors st-kind-icon" style={kindColors(kind)} width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect className="st-tile" width="28" height="28" rx="2" />
      <Icon name={kind} x={4} y={4} size={20} className="on-tile" />
    </svg>
  )
}

/** What a line of this kind looks like, in 48 px. */
export function LineSample({ kind }: { kind: StructureLinkKind }) {
  return (
    <svg className="st-sample" width="52" height="16" viewBox="-4 0 52 16" aria-hidden="true">
      <Line kind={kind} y={8} />
    </svg>
  )
}

function Line({ kind, x = 0, y }: { kind: StructureLinkKind; x?: number; y: number }) {
  return (
    <>
      <path className={`st-line st-${kind}`} style={lineStyle(kind)} d={`M${x} ${y}H${x + (kind === 'control' ? 40 : 47)}`} />
      <path className={`st-head st-${kind}`} d={kind === 'control' ? STRUCTURE_HEADS.control : STRUCTURE_HEADS.open} transform={`translate(${x + 48} ${y})`} />
      {kind === 'event' ? <circle className="st-ring" cx={x} cy={y} r={3.5} /> : null}
    </>
  )
}
export const lineStyle = (kind: StructureLinkKind): CSSProperties => {
  const l = STRUCTURE_LINES[kind]
  return { ['--st-width' as string]: l.width, strokeDasharray: l.dash ?? 'none', strokeLinecap: l.round ? 'round' : 'butt', strokeLinejoin: 'round' }
}

/**
 * Whether this card steps back: other cards of its diagram are selected and none of them has a line to it. Cards with no
 * lines focus nothing, as with wires (../wireFocus.ts).
 */
const steppedBack = (id: string, of: string) => (s: ReactFlowState): boolean => {
  const picked = s.nodes.filter((n) => {
    const st = n.selected ? structureOf((n.data as { item?: Item }).item) : undefined
    return st?.part === 'node' && st.of === of
  })
  if (!picked.length || picked.some((n) => n.id === id)) return false
  const ids = new Set(picked.map((n) => n.id))
  const lines = s.edges.filter((e) => ids.has(e.source) || ids.has(e.target))
  return lines.length > 0 && !lines.some((e) => e.source === id || e.target === id)
}

/** The node for an item of a structure diagram, or undefined for any other item. */
export function structureNode(props: NodeProps<ItemNode>) {
  const s = structureOf(props.data.item)
  if (s?.part === 'node') return <StructureCard {...props} s={s} />
  if (s?.part === 'group') return <StructureGroup {...props} s={s} />
  if (s?.part === 'legend') return <StructureLegend {...props} s={s} />
  return undefined
}

function StructureCard({ data, selected, s }: NodeProps<ItemNode> & { s: Part<'node'> }) {
  const { item, pulse } = data
  const edit = useEdit()
  const links = useContext(BoardLinkContext)
  const faint = useStore(steppedBack(item.id, s.of))
  const { node } = s
  const href = node.opens ? `${itemLink({ id: edit.boardId ?? '' }, undefined, location.origin)}?frame=${encodeURIComponent(node.opens)}` : undefined
  const at = href ? links?.look(href) : undefined
  // the whole title, as in the snapshot: a link's own name is cut short
  const title = useStore((st) => (node.opens ? titleOf(st.nodeLookup.get(diagramFrameId(node.opens))?.data.item as Item | undefined, node.opens) : undefined))
  const card = cardOf(item, s, title)
  const editing = edit.editingId === item.id
  const go = (el: HTMLElement, keyboard: boolean) => href && links?.go({ href, label: title ?? node.opens! }, el, keyboard)
  const say = (k: keyof typeof STRUCTURE_LABELS) => s.words?.[k] ?? STRUCTURE_LABELS[k]
  const spoken = [
    say(node.kind),
    node.does,
    node.limit && `${say('limit')}: ${node.limit}`,
    ...node.facts.map((f) => `${f.label}: ${f.value}${f.as_of ? `, ${say('as_of')} ${f.as_of}` : ''}`),
  ].filter(Boolean)
  // while its name is typed the card's own first lines are not drawn: the field is over them
  const texts = editing ? card.texts.slice(card.nameLines) : card.texts
  return (
    <Shell item={item} pulse={pulse} selected={selected} className={`st-card st-colors${faint ? ' st-faint' : ''}`} style={kindColors(node.kind)}>
      <div
        className="st-body"
        // ⌥ click anywhere on the card goes to what it opens, as on a UI mock's element that leads somewhere
        onClick={(e) => {
          if (!e.altKey || !href || edit.attachTarget || editing) return
          e.stopPropagation()
          go(e.currentTarget, false)
        }}
      >
        <svg className="st-art" width={item.w} height={item.h} aria-hidden="true">
          <rect className="st-tile" x="12" y="12" width="28" height="28" rx="2" />
          <Icon name={node.kind} x={16} y={16} size={20} className="on-tile" />
          {card.rule !== undefined ? <path className="st-rule soft" d={`M12 ${card.rule}H${item.w - 12}`} /> : null}
          {card.limitIcon ? <Icon name="limit" {...card.limitIcon} size={15} className="ink" /> : null}
          {card.opens ? (
            <>
              <path className="st-rule" d={`M0 ${card.opens.y}H${item.w}`} />
              <Icon name="opens" {...card.opens.icon} size={16} className={card.opens.missing ? 'ink2' : 'marker'} />
            </>
          ) : null}
          {texts.map((t, i) => (
            <text key={i} className={`st-text ${t.tone}`} x={t.x} y={t.y} fontSize={t.font} fontWeight={t.weight} textAnchor={t.end ? 'end' : undefined}>
              {t.text}
            </text>
          ))}
        </svg>
        {editing ? (
          <div className="st-name-edit" style={{ height: Math.max(2, card.nameLines) * 20 + 4 }}>
            <EditableText text={item.text ?? ''} editing onCommit={(t) => edit.commitText(item.id, t)} onCancel={edit.cancelEdit} />
          </div>
        ) : null}
        <span className="visually-hidden">{[item.text?.trim() || node.name, ...spoken].join('. ')}</span>
        {card.opens && href ? (
          <a
            className={`item-link st-opens nodrag nopan ${card.opens.missing ? 'missing' : 'on-board'}`}
            style={{ top: card.opens.y, height: card.opens.h }}
            href={at?.href ?? href}
            title={at?.title}
            aria-label={card.opens.missing ? `“${node.opens}”: not on this board` : `Open “${title}”`}
            draggable={false}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              go(e.currentTarget, e.detail === 0)
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.stopPropagation() // React Flow would select the card
              if (e.repeat) e.preventDefault()
            }}
          />
        ) : null}
      </div>
    </Shell>
  )
}

function StructureGroup({ data, selected, s }: NodeProps<ItemNode> & { s: Part<'group'> }) {
  const { item, pulse } = data
  const edit = useEdit()
  const editing = edit.editingId === item.id
  return (
    <Shell item={item} pulse={pulse} selected={selected} className={`st-group${s.depth ? ' inner' : ''}`} handles={false}>
      <Rims />
      <div className="st-group-title drag-handle" style={{ left: GROUP_TITLE.x, fontSize: GROUP_TITLE.font, fontWeight: GROUP_TITLE.weight }}>
        {editing ? <EditableText text={item.text ?? ''} editing onCommit={(t) => edit.commitText(item.id, t)} onCancel={edit.cancelEdit} /> : item.text}
      </div>
    </Shell>
  )
}

function StructureLegend({ data, selected, s }: NodeProps<ItemNode> & { s: Part<'legend'> }) {
  const { item, pulse } = data
  return (
    <Shell item={item} pulse={pulse} selected={selected} className="st-legend" handles={false} onDouble={() => undefined}>
      <svg className="st-art" width={item.w} height={item.h} role="img" aria-label={`Legend: ${s.entries.map((e) => e.text).join(', ')}`}>
        {s.entries.map((e, i) => (
          <g key={i} transform={`translate(${e.x} ${e.y})`}>
            {e.what === 'node' ? (
              <g className="st-colors" style={kindColors(e.kind as StructureKind)}>
                <rect className="st-tile" width="20" height="20" rx="2" />
                <Icon name={e.kind as StructureKind} x={3} y={3} size={14} className="on-tile" />
              </g>
            ) : (
              <Line kind={e.kind as StructureLinkKind} y={10} />
            )}
            <text className="st-text ink2" x={e.what === 'node' ? 28 : 56} y={14.5} fontSize={12.5}>
              {e.text}
            </text>
          </g>
        ))}
      </svg>
    </Shell>
  )
}
