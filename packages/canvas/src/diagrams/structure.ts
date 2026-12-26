// The structure diagram (docs/diagrams.md "structure"), the pure half: the file's schema, a normalized model and the
// lint. It answers one question — who and what is involved, what each is responsible for, and what they send each
// other — and has no order: that is a workflow or an EventStorming process, and one case told step by step is a domain
// story. The file holds no positions (templates/structure.ts lays it out, structureRoute.ts runs its lines). Pure and
// builtin-free (the web imports it).
import { z } from 'zod'
import { displayWidth } from './domainStory.js'
import { annotationsSchema } from './ids.js'

export const STRUCTURE_KINDS = ['person', 'agent', 'program', 'store', 'resource', 'outside'] as const
export type StructureKind = (typeof STRUCTURE_KINDS)[number]
/** What a link means: the other side has to act (control), gets a thing (data), or only learns of it (event). */
export const STRUCTURE_LINK_KINDS = ['control', 'data', 'event'] as const
export type StructureLinkKind = (typeof STRUCTURE_LINK_KINDS)[number]

/** The words the board uses; a file can put its own language in `labels`. */
export const STRUCTURE_LABELS = {
  person: 'Person',
  agent: 'AI agent',
  program: 'Program',
  store: 'Record',
  resource: 'Shared resource',
  outside: 'Outside',
  control: 'Asks or approves',
  data: 'Hands over',
  event: 'Tells',
  limit: 'Limit',
  as_of: 'As of',
} as const
export type StructureLabelKey = keyof typeof STRUCTURE_LABELS

/** More than this is reported; more than STRUCTURE_MAX_NODES is not drawn. */
export const STRUCTURE_SPLIT_NODES = 15
export const STRUCTURE_MAX_NODES = 40
/** Facts older than this many days get a hint. */
export const STRUCTURE_FACTS_OLD_DAYS = 30
/** The widest each text should be (a CJK character counts as two); wider is a warning and still drawn. */
const WIDE = { title: 80, name: 40, does: 80, limit: 60, fact: 24, label: 40, word: 24 } as const

const DAY = 86_400_000
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const realDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(dayOf(s)) && new Date(dayOf(s)).toISOString().slice(0, 10) === s
/** A YAML parser may read an unquoted date as a Date: both ways of writing it are the same day. */
const date = () => z.preprocess((v) => (v instanceof Date && Number.isFinite(v.getTime()) ? v.toISOString().slice(0, 10) : v), z.string().refine(realDate, 'write the date as YYYY-MM-DD'))
const id = () => z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'an id is lower-case letters, digits and dashes')

const factSchema = z.object({
  label: z.string().min(1),
  value: z.union([z.string().min(1), z.number()]),
  as_of: date().optional(),
})

const nodeSchema = z.object({
  id: id(),
  name: z.string().min(1),
  kind: z.enum(STRUCTURE_KINDS),
  /** what it is responsible for, one sentence */
  does: z.string().min(1),
  /** a shared resource's limit: "2 at once" */
  limit: z.string().min(1).optional(),
  facts: z.array(factSchema).min(1).max(4).optional(),
  as_of: date().optional(),
  /** the key of another diagram on the same board */
  opens: z.string().min(1).optional(),
})

// a missing label is the lint's to report (link-without-label): the line is still drawn
const linkSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  kind: z.enum(STRUCTURE_LINK_KINDS),
  label: z.string().optional(),
  /** the other direction, with its own label and kind (default: the link's) */
  back: z.object({ label: z.string().optional(), kind: z.enum(STRUCTURE_LINK_KINDS).optional() }).optional(),
})

const labelKeys = Object.keys(STRUCTURE_LABELS) as StructureLabelKey[]

export const structureSchema = z.object({
  /** the day the facts are from, unless a node or a fact says another */
  as_of: date().optional(),
  labels: z.strictObject(Object.fromEntries(labelKeys.map((k) => [k, z.string().min(1).optional()])) as Record<StructureLabelKey, z.ZodOptional<z.ZodString>>).optional(),
  nodes: z
    .array(nodeSchema)
    .default([])
    .superRefine((v, ctx) => {
      if (v.length > STRUCTURE_MAX_NODES) ctx.addIssue({ code: 'custom', message: `${v.length} nodes — a structure holds ${STRUCTURE_MAX_NODES} at most. Split it: one diagram for the whole, one per part, joined with opens` })
    }),
  groups: z.array(z.object({ id: id(), name: z.string().min(1), members: z.array(z.string().min(1)).min(1) })).optional(),
  links: z.array(linkSchema).optional(),
  annotations: annotationsSchema.optional(),
})
export type StructureContent = z.input<typeof structureSchema>
type Parsed = z.output<typeof structureSchema>

export interface StructureFact { label: string; value: string; as_of?: string }
export interface StructureNode {
  id: string
  name: string
  kind: StructureKind
  does: string
  limit?: string
  facts: StructureFact[]
  opens?: string
}
export interface StructureGroup {
  id: string
  name: string
  /** the group it is drawn inside */
  parent?: string
  /** its own nodes, not those of the groups inside it */
  nodes: string[]
}
/** One line: a link, or its `back` (the two are drawn side by side). */
export interface StructureLink {
  /** the same across redraws while its ends and kind stay: `from>to:kind`, `#2` for a second one alike */
  id: string
  from: string
  to: string
  kind: StructureLinkKind
  label: string
  /** which half of a both-way link this is */
  pair?: 'out' | 'back'
  /** the other half's id */
  other?: string
  /** where it is in the file, from 0 */
  index: number
}
export interface StructureModel {
  nodes: StructureNode[]
  groups: StructureGroup[]
  links: StructureLink[]
  words: Record<StructureLabelKey, string>
}

/** Who each member belongs to, with what the file says twice or in a circle left out — and said by `report`. */
function membership(c: Parsed, report?: { twice(id: string, a: string, b: string): void; cycle(a: string, b: string): void; missing(group: string, id: string): void }) {
  const nodeIds = new Set(c.nodes.map((n) => n.id))
  const groups = (c.groups ?? []).filter((g, i, all) => !nodeIds.has(g.id) && all.findIndex((o) => o.id === g.id) === i)
  const groupIds = new Set(groups.map((g) => g.id))
  const parent = new Map<string, string>()
  const inside = (id: string, of: string): boolean => {
    for (let p: string | undefined = id; p; p = parent.get(p)) if (p === of) return true
    return false
  }
  for (const g of groups)
    for (const m of new Set(g.members)) {
      if (!nodeIds.has(m) && !groupIds.has(m)) report?.missing(g.id, m)
      // a group inside itself, however far down: the member that closes the circle is dropped
      else if (groupIds.has(m) && inside(g.id, m)) report?.cycle(m, g.id)
      else if (parent.has(m)) report?.twice(m, parent.get(m)!, g.id)
      else parent.set(m, g.id)
    }
  return { nodeIds, groups, parent }
}

/** The model the template draws: only what can be drawn, dates resolved, each direction its own link. */
export function normalizeStructure(content: StructureContent): StructureModel {
  const c = structureSchema.parse(content)
  const { nodeIds, groups, parent } = membership(c)
  const depth = (id: string): number => (parent.has(id) ? 1 + depth(parent.get(id)!) : 0)
  // one level of nesting: what is deeper counts as part of the group one level down
  const drawnIn = (id: string): string | undefined => {
    let p = parent.get(id)
    while (p && depth(p) > 1) p = parent.get(p)
    return p
  }
  const nodes = c.nodes
    .filter((n, i, all) => all.findIndex((o) => o.id === n.id) === i)
    .map((n): StructureNode => ({
      id: n.id,
      name: n.name,
      kind: n.kind,
      does: n.does,
      ...(n.limit ? { limit: n.limit } : {}),
      facts: (n.facts ?? []).map((f) => {
        const as_of = f.as_of ?? n.as_of ?? c.as_of
        return { label: f.label, value: String(f.value), ...(as_of ? { as_of } : {}) }
      }),
      ...(n.opens ? { opens: n.opens } : {}),
    }))
  const links: StructureLink[] = []
  const used = new Map<string, number>()
  const add = (l: Omit<StructureLink, 'id'>): StructureLink => {
    const base = `${l.from}>${l.to}:${l.kind}`
    const n = (used.get(base) ?? 0) + 1
    used.set(base, n)
    const link = { ...l, id: n > 1 ? `${base}#${n}` : base }
    links.push(link)
    return link
  }
  ;(c.links ?? []).forEach((l, index) => {
    if (!nodeIds.has(l.from) || !nodeIds.has(l.to) || l.from === l.to) return
    const out = add({ from: l.from, to: l.to, kind: l.kind, label: l.label?.trim() ?? '', index, ...(l.back ? { pair: 'out' as const } : {}) })
    if (!l.back) return
    const back = add({ from: l.to, to: l.from, kind: l.back.kind ?? l.kind, label: l.back.label?.trim() ?? '', index, pair: 'back' })
    out.other = back.id
    back.other = out.id
  })
  return {
    nodes,
    groups: groups
      .filter((g) => depth(g.id) <= 1)
      .map((g) => ({ id: g.id, name: g.name, ...(parent.has(g.id) ? { parent: parent.get(g.id)! } : {}), nodes: nodes.filter((n) => drawnIn(n.id) === g.id).map((n) => n.id) }))
      .filter((g, _i, all) => g.nodes.length || all.some((o) => o.parent === g.id && o.nodes.length)),
    links,
    words: { ...STRUCTURE_LABELS, ...Object.fromEntries(Object.entries(c.labels ?? {}).filter(([, v]) => v)) },
  }
}

// ── lint ─────────────────────────────────────────────────────────────────────

export type StructureRule =
  | 'no-title' | 'no-nodes' | 'id-taken' | 'unresolved-reference' | 'link-to-group' | 'link-to-self' | 'link-without-label' | 'back-without-label'
  | 'node-without-link' | 'facts-without-date' | 'limit-on-other-kind' | 'group-in-two' | 'groups-too-deep' | 'group-cycle' | 'opens-self'
  | 'split-suggested' | 'link-repeated' | 'pair-as-two-links' | 'label-has-step' | 'does-too-long' | 'text-too-long' | 'opens-missing' | 'date-in-future'
  | 'single-node' | 'facts-old'

export interface StructureFinding {
  rule: StructureRule
  severity: 'error' | 'warning' | 'info'
  message: string
  /** the node or group it is about */
  element?: string
}

export interface StructureCheckOptions {
  /** the file's title; pass the key (even undefined) to have a missing one reported */
  title?: string
  /** this diagram's own key: `opens` may not name it */
  key?: string
  /** the keys of the diagrams on the board; without it nothing is said about an `opens` that is not there */
  boardKeys?: string[]
  /** today as YYYY-MM-DD (default: now) */
  today?: string
}

/** A label that opens with a step number. A time ("08:00 report") or an amount ("3 copies") is not one. */
const STEP = /^\s*(\d+\s*[.)、](?!\d)|[①-⑳]|step\s*\d+|第\s*[\d一二三四五六七八九十]+\s*步)/iu

/** Today where the reader is: in the morning east of Greenwich, UTC still says yesterday, and today's facts would be "in the future". */
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function checkStructure(content: StructureContent, o: StructureCheckOptions = {}): StructureFinding[] {
  const c = structureSchema.parse(content)
  const errors: StructureFinding[] = []
  const warnings: StructureFinding[] = []
  const hints: StructureFinding[] = []
  const error = (rule: StructureRule, message: string, element?: string) => errors.push({ rule, severity: 'error', message, ...(element ? { element } : {}) })
  const warn = (rule: StructureRule, message: string, element?: string) => warnings.push({ rule, severity: 'warning', message, ...(element ? { element } : {}) })
  const hint = (rule: StructureRule, message: string, element?: string) => hints.push({ rule, severity: 'info', message, ...(element ? { element } : {}) })
  const today = o.today ?? localDay()
  const wide = (path: string, text: string | undefined, max: number) => {
    const w = displayWidth(text ?? '')
    if (w > max) warn('text-too-long', `${path} is ${w} wide, over ${max}`)
  }

  if ('title' in o && !o.title?.trim()) error('no-title', 'title: the file has none — say what this is a structure of')
  wide('title', o.title, WIDE.title)
  for (const [k, v] of Object.entries(c.labels ?? {})) wide(`labels.${k}`, v, WIDE.word)

  if (!c.nodes.length) error('no-nodes', 'a structure needs at least one node: who or what is part of this?')
  const seen = new Set<string>()
  const taken = new Set<string>()
  for (const { id } of [...c.nodes, ...(c.groups ?? [])]) {
    if (seen.has(id) && !taken.has(id)) {
      taken.add(id)
      error('id-taken', `the id "${id}" is used twice — nodes and groups share one set of ids`, id)
    }
    seen.add(id)
  }

  const { nodeIds, groups, parent } = membership(c, {
    missing: (g, m) => error('unresolved-reference', `group "${g}": member "${m}" matches no node or group`, g),
    cycle: (a, b) => error('group-cycle', `group "${a}" and group "${b}" contain each other`, a),
    twice: (id, a, b) => error('group-in-two', `"${id}" is in two groups ("${a}" and "${b}") — a node or group belongs to one`, id),
  })
  const groupIds = new Set((c.groups ?? []).map((g) => g.id))
  for (const g of groups) {
    const up = parent.get(g.id)
    if (up && parent.has(up)) error('groups-too-deep', `group "${g.id}" is nested two levels deep — one level is the most; open a second diagram with opens`, g.id)
  }

  const linked = new Set<string>()
  const drawn: Array<{ n: number; from: string; to: string; kind: string; back: boolean }> = []
  ;(c.links ?? []).forEach((l, i) => {
    const n = i + 1
    const bad = [...new Set([l.from, l.to])].filter((e) => !nodeIds.has(e))
    for (const e of bad)
      if (groupIds.has(e)) error('link-to-group', `link ${n}: "${e}" is a group — link to the node inside it that sends or receives`, e)
      else error('unresolved-reference', `link ${n} (${l.from} → ${l.to}): "${e}" matches no node, so the line is not drawn`)
    if (!bad.length && l.from === l.to) error('link-to-self', `link ${n}: "${l.from}" links to itself — say it in the node's does instead`, l.from)
    else if (!bad.length) {
      linked.add(l.from).add(l.to)
      drawn.push({ n, from: l.from, to: l.to, kind: l.kind, back: !!l.back })
    }
    if (!l.label?.trim()) error('link-without-label', `link ${n} (${l.from} → ${l.to}) has no label — say what is sent or asked`)
    if (l.back && !l.back.label?.trim()) error('back-without-label', `link ${n} (${l.from} → ${l.to}): back has no label — say what comes back`)
    for (const [path, label] of [[`links[${i}].label`, l.label], [`links[${i}].back.label`, l.back?.label]] as const) {
      if (!label) continue
      if (STEP.test(label)) warn('label-has-step', `link ${n}: "${label}" starts with a step number — a structure has no order. Use a workflow or an EventStorming process for order, a domain story for one case told step by step`)
      wide(path, label, WIDE.label)
    }
  })
  const nameOf = (id: string) => c.nodes.find((x) => x.id === id)?.name ?? id
  drawn.forEach((b, j) => {
    const same = drawn.slice(0, j).find((a) => a.from === b.from && a.to === b.to && a.kind === b.kind)
    if (same) return warn('link-repeated', `links ${same.n} and ${b.n} both go ${b.from} → ${b.to} as ${b.kind} — join them into one label`)
    const turned = drawn.slice(0, j).find((a) => a.from === b.to && a.to === b.from && !a.back && !b.back)
    if (turned) warn('pair-as-two-links', `links ${turned.n} and ${b.n} run both ways between "${nameOf(turned.from)}" and "${nameOf(turned.to)}" — write one link with back`)
  })

  if (c.nodes.length > STRUCTURE_SPLIT_NODES) warn('split-suggested', `${c.nodes.length} nodes — over ${STRUCTURE_SPLIT_NODES} is hard to read. Move one group to its own structure and point a node at it with opens`)
  if (c.nodes.length === 1) hint('single-node', 'only one node — add who it works with and what they send each other', c.nodes[0].id)
  c.nodes.forEach((x, i) => {
    if (c.nodes.length > 1 && !linked.has(x.id)) error('node-without-link', `"${x.name}" has no links — link it to what it works with, or leave it out`, x.id)
    if (x.limit && x.kind !== 'resource') error('limit-on-other-kind', `"${x.name}" has a limit but is a ${x.kind} — a limit belongs to a resource; use facts for a number`, x.id)
    if (x.opens && x.opens === o.key) error('opens-self', `"${x.name}" opens the diagram it is in`, x.id)
    else if (x.opens && o.boardKeys && !o.boardKeys.includes(x.opens)) warn('opens-missing', `"${x.name}" opens "${x.opens}", which is not on this board — draw that diagram too`, x.id)
    const dates = (x.facts ?? []).map((f) => f.as_of ?? x.as_of ?? c.as_of)
    if (dates.some((d) => !d)) error('facts-without-date', `"${x.name}" has facts without a date — add as_of to the fact, the node or the file`, x.id)
    const known = [...new Set(dates.filter((d): d is string => !!d))].sort()
    for (const d of known) if (d > today) warn('date-in-future', `"${x.name}": as_of ${d} is in the future`, x.id)
    const days = known.length ? Math.round((dayOf(today) - dayOf(known[0])) / DAY) : 0
    if (days > STRUCTURE_FACTS_OLD_DAYS) hint('facts-old', `"${x.name}": facts are from ${known[0]}, ${days} days ago — check they still hold`, x.id)
    const w = displayWidth(x.does)
    if (w > WIDE.does) warn('does-too-long', `"${x.name}": does is ${w} wide, over ${WIDE.does} — keep it to one sentence; put order in a workflow and one case in a domain story`, x.id)
    wide(`nodes[${i}].name`, x.name, WIDE.name)
    wide(`nodes[${i}].limit`, x.limit, WIDE.limit)
    x.facts?.forEach((f, j) => {
      wide(`nodes[${i}].facts[${j}].label`, f.label, WIDE.fact)
      wide(`nodes[${i}].facts[${j}].value`, String(f.value), WIDE.fact)
    })
  })
  c.groups?.forEach((g, i) => wide(`groups[${i}].name`, g.name, WIDE.name))
  return [...errors, ...warnings, ...hints]
}
