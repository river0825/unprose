// How a domain story's highlights look on the page (docs/diagrams.md §6b "Highlights"): the plate and letters on a
// pictogram, the letters at an arrow's number, the legend's entry and the Inspector's row. Geometry: src/diagrams/dsHighlights.ts.
import type { CSSProperties } from 'react'
import type { Item } from '../../../src/model'
import { HL_PLATE, highlightSeqTabAt, highlightTabAt, highlightTabs, highlightsOf, sayHighlights, type DsHighlightMark, type HlTab } from '../../../src/diagrams/dsHighlights'
import './highlights.css'

const token = (h: HlTab) => ({ '--hl': `var(--c-${h.color})` }) as CSSProperties

/** The categories' colours as hard bands, top to bottom, in the file's order. */
export function highlightFill(hs: DsHighlightMark[]): CSSProperties {
  const share = (k: number) => `${(k / hs.length) * 100}%`
  return { '--hl-fill': `linear-gradient(to bottom, ${hs.map((h, i) => `color-mix(in srgb, var(--c-${h.color}) var(--hl-wash), var(--paper)) ${share(i)} ${share(i + 1)}`).join(', ')})` } as CSSProperties
}

function Tab({ h, style }: { h: HlTab; style?: CSSProperties }) {
  return (
    <span className={`hl-tab ${h.color ?? 'more'}${h.color && h.mark.length > 1 ? ' wide' : ''}`} style={{ ...(h.color ? token(h) : {}), ...style }} aria-hidden="true">
      {h.mark}
    </span>
  )
}

/** Behind a pictogram and on its left. */
export function HighlightPlate({ marks }: { marks: DsHighlightMark[] }) {
  if (!marks.length) return null
  const tabs = highlightTabs(marks)
  return (
    <span className="hl-marks">
      <span className={`hl-plate${marks.length > 1 ? ' many' : ''}`} style={{ ...token(marks[0]), ...highlightFill(marks) }} aria-hidden="true" />
      {tabs.map((h, i) => {
        const at = highlightTabAt(i, tabs.length)
        return <Tab key={h.mark} h={h} style={{ left: `calc(50% + ${at.x - HL_PLATE.w / 2}px)`, top: at.y }} />
      })}
      <span className="hl-say" role="img" aria-label={sayHighlights(marks)} />
    </span>
  )
}

/** At an arrow's number circle (22 px, a 1.6 px border: the letters are placed from its padding box). */
export function HighlightSeqTabs({ marks, left }: { marks: DsHighlightMark[]; left: boolean }) {
  const tabs = highlightTabs(marks)
  return (
    <>
      {tabs.map((h, i) => {
        const at = highlightSeqTabAt(i, tabs.length, left)
        return <Tab key={h.mark} h={h} style={{ left: `calc(50% + ${at.x}px)`, top: `calc(50% + ${at.y}px)` }} />
      })}
    </>
  )
}

export function HighlightLegend({ item }: { item: Item }) {
  const h = highlightsOf(item.data)[0]
  if (!h) return null
  return (
    <div className="hl-legend" role="img" aria-label={`Highlight ${h.mark}: ${item.text ?? h.text}`} title={item.text ?? h.text} style={token(h)}>
      <Tab h={h} />
      <span className="hl-swatch" />
      <span className="hl-name">{item.text}</span>
    </div>
  )
}

/** The Inspector: the categories of the selected element, and where they are set. */
export function HighlightRow({ marks }: { marks: DsHighlightMark[] }) {
  if (!marks.length) return null
  return (
    <>
      <p className="dg-hl">
        <span className="muted">{marks.length > 1 ? 'Highlights' : 'Highlight'}</span>
        {marks.map((h) => (
          <span key={h.id}>
            <Tab h={h} />
            {h.text}
          </span>
        ))}
      </p>
      <p className="muted dg-hl-from">Set under highlights in the story file.</p>
    </>
  )
}
