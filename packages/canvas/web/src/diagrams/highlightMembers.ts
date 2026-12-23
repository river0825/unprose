// What else a domain story's highlight marks: the Inspector lists it, each entry a way there (docs/diagrams.md §6b). Pure.
import type { Board, Item } from '../../../src/model'
import { highlightsOf } from '../../../src/diagrams/dsHighlights'

/** One member of a category: an actor (all its drawings), a work object of one sentence, or a sentence without a work object. */
export interface HighlightMember {
  /** every item that draws it, the first drawing first */
  ids: string[]
  name: string
  /** what tells it from another of the same name: an actor's kind of element, a work object's sentence */
  sub?: string
}

/** The story an item belongs to. A wire has no frame of its own: it is in the story of the actor it leaves. */
const storyOf = (board: Board, it: Item): string => it.parent ?? board.items[it.from ?? '']?.parent ?? ''
export const isHighlightLegend = (it: Item | undefined): boolean => it?.data?.ds === 'legend-highlight'
const isActor = (it: Item) => it.data?.ds === 'actor'
/** What makes several items one member: a repeated actor's drawings, the arrows of one sentence. */
const memberKey = (it: Item) => (typeof it.data?.element === 'string' && (isActor(it) || it.type === 'arrow') ? `${isActor(it) ? 'actor' : 'arrow'}:${it.data.element}` : it.id)
const place = (it: Item) => (isActor(it) ? Number(it.order ?? 0) : Number(it.data?.seq ?? 0))

/** The other members of category `id` in the story of `it` (from the legend: all of them): actors as they first appear, then by sentence number. */
export function highlightMembers(board: Board, it: Item, id: string): HighlightMember[] {
  const story = storyOf(board, it)
  const self = memberKey(it)
  const rows = new Map<string, Item[]>()
  Object.values(board.items)
    .filter((o) => !isHighlightLegend(o) && memberKey(o) !== self && storyOf(board, o) === story && highlightsOf(o.data).some((h) => h.id === id))
    .sort((a, b) => Number(isActor(b)) - Number(isActor(a)) || place(a) - place(b) || Number(!!a.data?.occurrence) - Number(!!b.data?.occurrence) || (a.id < b.id ? -1 : 1))
    .forEach((o) => rows.set(memberKey(o), [...(rows.get(memberKey(o)) ?? []), o]))
  return [...rows.values()].map((items) => {
    const [first] = items
    const sentence = typeof first.data?.sentence === 'string' ? first.data.sentence : undefined
    const text = (first.text ?? '').trim()
    const ids = items.map((o) => o.id)
    if (isActor(first)) return { ids, name: text || first.id, sub: ids.length > 1 ? `actor · drawn ${ids.length} times` : 'actor' }
    if (first.type === 'arrow') return { ids, name: sentence ?? (text || first.id) }
    return { ids, name: text || sentence || first.id, ...(text && sentence ? { sub: sentence } : {}) }
  })
}
