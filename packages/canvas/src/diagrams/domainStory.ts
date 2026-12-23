// Domain Storytelling (https://domainstorytelling.org/quick-start-guide), the pure half: the file schema,
// stable element ids, a normalized model and the grammar check. Pure and builtin-free (the web imports it).
//
// What the method says (quick-start guide, 2026-09-30) and what we follow:
// - "An actor can be a person, a group of people, or a software system." Actors are nouns.
// - "Actors create, work with, and exchange work objects such as documents, physical things, and digital objects."
// - "The actors' activities are shown as arrows and labeled with verbs"; a sentence reads
//   actor → activity → work object (→ to another actor). "The sentences can be brought into an order by
//   numbering them" — the number sits at the origin of the activity arrow.
// - "Every actor appears only once in the domain story. But for every activity, we draw a separate work object."
//   That is the default. A long story whose sentences keep coming back to an early actor ends up with long arrows
//   across the picture, so a story may let actors repeat (`layout.actors: repeat`, or `repeat: true` on one actor):
//   the actor is still declared once, and the board draws it again where the story continues (templates/domain-story.ts);
//   a sentence's `drawAgain: <actor>` draws that actor again for that sentence, whatever the layout would pick.
// - Textual annotations complement the sentences; "a group is represented as an outline that clusters parts
//   of a story" (repetition, optional parts, locations, organisations, subdomains).
// - Scope: granularity (coarse ↔ fine), point in time (as-is / to-be), domain purity (pure / digitalized).
// Vocabulary and values also match Egon.io, the method authors' modeler (github.com/WPS/egon.io), so stories
// can be imported and exported: its scope enums, actor icons Person / Group / System, and default work-object
// icons Document / Folder / Call / Email / Conversation / Info. Egon allows two activities to share a number
// (`multipleNumberAllowed`) — the site does not describe parallel activities, so a shared `seq` is allowed and
// reported as info.
import { z } from 'zod'
import { idAllocator, slugify, traceSchema, type Trace } from './ids.js'
import { DS_HIGHLIGHT_COLORS, highlightLetter, type DsHighlightMark } from './dsHighlights.js'
import { DS_ICON_MAX_CHARS } from './dsIcons.js'
import { reviewDomainStory, type DsReviewRule } from './domainStoryReview.js'

export const DS_ACTOR_KINDS = ['person', 'group', 'system'] as const
/** Work-object kinds with a glyph: the site's three categories plus Egon.io's default icon set. Custom names are allowed. */
export const DS_OBJECT_KINDS = ['document', 'thing', 'digital', 'folder', 'call', 'email', 'conversation', 'info', 'message'] as const
/** A group's fill (the board's colour tokens): a pale wash of it behind the members; grey and white draw none. Ours, not Egon.io's. */
export const DS_GROUP_COLORS = ['orange', 'blue', 'yellow', 'pale-yellow', 'lilac', 'green', 'pink', 'red', 'purple', 'grey', 'white'] as const
/**
 * What a note is (ours, not Egon.io's): a plain `note` (the default), a `pain` point, an `assumption` still to be checked,
 * or a `decision` still to be made — each drawn in its own colour (the book marks pain points with another colour of note).
 */
export const DS_NOTE_KINDS = ['note', 'pain', 'assumption', 'decision'] as const
export type DsNoteKind = (typeof DS_NOTE_KINDS)[number]
/** The board colour token of each kind of note (a plain note has none). */
export const DS_NOTE_COLORS: Record<Exclude<DsNoteKind, 'note'>, 'red' | 'yellow' | 'blue'> = { pain: 'red', assumption: 'yellow', decision: 'blue' }
/** What the legend calls each kind. */
export const DS_NOTE_LABELS: Record<Exclude<DsNoteKind, 'note'>, string> = { pain: 'pain point', assumption: 'assumption', decision: 'open decision' }
export const DS_GRANULARITY = ['coarse-grained', 'medium-grained', 'fine-grained', 'cloud-level', 'kite-level', 'sea-level', 'fish-level', 'clam-level'] as const

const named = () =>
  z.union([
    z.string(),
    z.object({
      id: z.string().optional(),
      text: z.string().min(1),
      /** actor: person | group | system; work object: document | thing | digital | … (custom icon names allowed) */
      kind: z.string().optional(),
    }),
  ])

const actorSchema = z.union([
  z.string(),
  z.object({
    id: z.string().optional(),
    text: z.string().min(1),
    /** person | group | system (custom icon names allowed) */
    kind: z.string().optional(),
    /** draw this actor again where the story comes back to it, instead of an arrow back to its one copy */
    repeat: z.boolean().optional(),
  }),
])

export const domainStorySchema = z.object({
  scope: z
    .object({
      granularity: z.enum(DS_GRANULARITY).optional(),
      time: z.enum(['as-is', 'to-be']).optional(),
      purity: z.enum(['pure', 'digitalized']).optional(),
    })
    .optional(),
  actors: z.array(actorSchema).min(1),
  workObjects: z.array(named()).default([]),
  sentences: z
    .array(
      z.object({
        id: z.string().optional(),
        /** Sequence number; defaults to the next one. Two sentences may share a number (parallel activities). */
        seq: z.number().int().positive().optional(),
        /** The actor who acts (id or text). */
        actor: z.string().min(1),
        /** The activity, a verb from the domain language. */
        verb: z.string().min(1),
        /** The work object (id or text of a declared work object, or any text — each activity gets its own card). */
        object: z.string().optional(),
        /** The actor(s) the work object goes to. */
        to: z.union([z.string(), z.array(z.string())]).optional(),
        /** Label of the arrow to the receiver, e.g. "to", "with" (Egon.io labels both arrows). */
        toLabel: z.string().optional(),
        /** Actor(s) of this sentence (its actor or a receiver, id or text) to draw again for it, next to the sentence. */
        drawAgain: z.union([z.string(), z.array(z.string())]).optional(),
        note: z.string().optional(),
        traces: z.array(traceSchema).optional(),
      }),
    )
    .min(1),
  /** `color`: a pale wash behind the group, to tell groups apart (DS_GROUP_COLORS) */
  groups: z.array(z.object({ id: z.string().optional(), text: z.string().min(1), members: z.array(z.string()).default([]), color: z.enum(DS_GROUP_COLORS).optional() })).default([]),
  /**
   * Elements marked by category, wherever they are in the story: every member gets the category's colour and letter, nothing
   * is drawn around the set, and the legend names the categories. Not a group: it says nothing about belonging together.
   */
  highlights: z
    .array(
      z.object({
        id: z.string().optional(),
        text: z.string().min(1),
        color: z.enum(DS_HIGHLIGHT_COLORS, { error: (issue) => `${issue.input === undefined ? 'a highlight needs a colour' : `${JSON.stringify(issue.input)} is not a highlight colour`} — use one of ${DS_HIGHLIGHT_COLORS.join(', ')}` }),
        /** actors, work objects or sentences (id or text) */
        members: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  /** `kind`: note (default) | pain | assumption | decision — a coloured note (DS_NOTE_KINDS) */
  annotations: z.array(z.object({ id: z.string().optional(), on: z.string(), text: z.string().min(1), kind: z.enum(DS_NOTE_KINDS).optional() })).default([]),
  /** Icons of the story's own: a name (used as an actor's or work object's `kind`) → a 24 × 24 line-drawing SVG (dsIcons.ts). */
  icons: z.record(z.string(), z.string().max(DS_ICON_MAX_CHARS)).optional(),
  /** How far apart the board draws actors, work objects and arrows (§6b "Spacing"); not part of Egon.io's format. */
  layout: z
    .object({
      spacing: z.enum(['compact', 'normal', 'roomy']).optional(),
      /** horizontal pitch of the actor grid in px (overrides the spacing's) */
      gapX: z.number().min(240).max(2000).optional(),
      /** vertical pitch of the actor grid in px */
      gapY: z.number().min(180).max(2000).optional(),
      /** `once` (default, the book's rule): every actor is drawn once; `repeat`: an actor the story comes back to from
       * far away is drawn again there (as a work object is drawn for every sentence) */
      actors: z.enum(['once', 'repeat']).optional(),
    })
    .optional(),
})
export type DomainStoryContent = z.input<typeof domainStorySchema>

export interface DsActor {
  id: string
  text: string
  kind: string
  /** may be drawn more than once (the actor's own `repeat`, or the story's `layout.actors: repeat`) */
  repeat?: boolean
}
export interface DsWorkObject { id: string; text: string; kind: string }
export interface DsSentence {
  id: string
  seq: number
  actor: string
  verb: string
  /** declared work object id, when the sentence names one */
  object?: string
  /** what the work-object card says (declared text, or the sentence's own text) */
  objectText?: string
  objectKind: string
  to: string[]
  toLabel?: string
  /** actors to draw again for this sentence (`drawAgain`): actor ids — a ref that names no actor stays as written, for the lint */
  drawAgain?: string[]
  note?: string
  traces: Trace[]
}
export interface DsModel {
  scope: { granularity?: string; time?: string; purity?: string }
  actors: DsActor[]
  workObjects: DsWorkObject[]
  sentences: DsSentence[]
  groups: Array<{ id: string; text: string; members: string[]; color?: (typeof DS_GROUP_COLORS)[number] }>
  annotations: Array<{ id: string; on: string; text: string; kind?: Exclude<DsNoteKind, 'note'> }>
  /** Categories, in the file's order; `members` are element ids (an undeclared work object: the sentences that use it). */
  highlights: Array<DsHighlightMark & { members: string[] }>
  /** The story's own icons by kind name (absent: only the built-in ones). */
  icons?: Record<string, string>
  /** Drawing spacing from the file's `layout` (absent: the default, `normal`). */
  layout?: { spacing?: 'compact' | 'normal' | 'roomy'; gapX?: number; gapY?: number; actors?: 'once' | 'repeat' }
  /** References that matched nothing (unknown actors are still drawn, as persons). */
  unresolved: Array<{ element: string; field: string; ref: string }>
  /** Explicit ids another element of the story already had: `what` is drawn as `element` (`quote-2`) instead; `owner` has it. */
  taken?: Array<{ element: string; wanted: string; what: string; owner: string }>
  /** Marks a normalized model (vs raw content). */
  dsModel: true
}

/** Parse + resolve references to ids. Unknown actors are added as persons so the story still draws. */
export function normalizeDomainStory(raw: DomainStoryContent): DsModel {
  const c = domainStorySchema.parse(raw)
  // actors, work objects, sentences, groups, notes and highlights share one set of ids: an explicit id that is already taken is
  // drawn with -2, and a trace, note or group naming it finds the first owner — the lint says so (id-taken)
  const allocate = idAllocator()
  const owners = new Map<string, string>()
  const taken: NonNullable<DsModel['taken']> = []
  const alloc = (explicit: string | undefined, text: string, fallback: 'actor' | 'object' | 'sentence' | 'group' | 'note' | 'highlight', label = text): string => {
    const id = allocate(explicit, text, fallback)
    const what = `${fallback === 'object' ? 'work object' : fallback} "${label}"`
    const wanted = explicit?.trim()
    if (wanted && id !== wanted) taken.push({ element: id, wanted, what, owner: owners.get(wanted) ?? `"${wanted}"` })
    owners.set(id, what)
    return id
  }
  const asNamed = <T extends { id?: string; text: string; kind?: string }>(v: string | T): T => (typeof v === 'string' ? ({ text: v } as T) : v)
  const repeatAll = c.layout?.actors === 'repeat'
  const actors: DsActor[] = c.actors
    .map((v) => asNamed<{ id?: string; text: string; kind?: string; repeat?: boolean }>(v))
    .map((a) => ({ id: alloc(a.id, a.text, 'actor'), text: a.text, kind: a.kind ?? 'person', ...(a.repeat ?? repeatAll ? { repeat: true } : {}) }))
  const workObjects: DsWorkObject[] = c.workObjects.map(asNamed).map((o) => ({ id: alloc(o.id, o.text, 'object'), text: o.text, kind: o.kind ?? 'document' }))
  const unresolved: DsModel['unresolved'] = []
  const find = <T extends { id: string; text: string }>(list: T[], ref: string) => list.find((x) => x.id === ref) ?? list.find((x) => x.text === ref) ?? list.find((x) => x.id === slugify(ref))
  const actorRef = (ref: string, element: string, field: string): string => {
    const hit = find(actors, ref)
    if (hit) return hit.id
    unresolved.push({ element, field, ref })
    const added: DsActor = { id: alloc(undefined, ref, 'actor'), text: ref, kind: 'person', ...(repeatAll ? { repeat: true } : {}) }
    actors.push(added)
    return added.id
  }

  let next = 1
  const sentences: DsSentence[] = c.sentences.map((s) => {
    const seq = s.seq ?? next
    next = Math.max(next, seq + 1)
    const id = alloc(s.id, `${seq}-${s.verb}`, 'sentence', `${circled(seq)} ${s.verb}`)
    const declared = s.object ? find(workObjects, s.object) : undefined
    const to = s.to === undefined ? [] : Array.isArray(s.to) ? s.to : [s.to]
    const actor = actorRef(s.actor, id, 'actor')
    const receivers = to.map((r) => actorRef(r, id, 'to'))
    // resolved after the actor and receivers, so a drawAgain naming an actor first met in this sentence finds it
    const again = s.drawAgain === undefined ? [] : Array.isArray(s.drawAgain) ? s.drawAgain : [s.drawAgain]
    return {
      id,
      seq,
      actor,
      verb: s.verb,
      ...(declared ? { object: declared.id } : {}),
      ...(s.object ? { objectText: declared?.text ?? s.object } : {}),
      objectKind: declared?.kind ?? 'document',
      to: receivers,
      ...(s.toLabel ? { toLabel: s.toLabel } : {}),
      ...(again.length ? { drawAgain: [...new Set(again.map((r) => find(actors, r)?.id ?? r))] } : {}),
      ...(s.note ? { note: s.note } : {}),
      traces: s.traces ?? [],
    }
  })

  const elementOf = (ref: string) => find(actors, ref)?.id ?? find(workObjects, ref)?.id ?? sentences.find((s) => s.id === ref)?.id
  const elementRef = (ref: string, element: string, field: string): string | undefined => {
    const hit = elementOf(ref)
    if (!hit) unresolved.push({ element, field, ref })
    return hit
  }
  const groups = c.groups.map((g) => {
    const id = alloc(g.id, g.text, 'group')
    return { id, text: g.text, members: g.members.map((m) => elementRef(m, id, 'members')).filter((x): x is string => !!x), ...(g.color ? { color: g.color } : {}) }
  })
  // a note's id is named after what it is on (`note-<element>`, a second one on it `-2`), not its place in the list: a
  // note inserted above keeps the others' ids, so the board keeps where the person put them
  const annotations = c.annotations.flatMap((a) => {
    const id = alloc(a.id, `note-${elementOf(a.on) ?? a.on}`, 'note')
    const on = elementRef(a.on, id, 'on')
    return on ? [{ id, on, text: a.text, ...(a.kind && a.kind !== 'note' ? { kind: a.kind } : {}) }] : []
  })
  // last, so a highlight never changes another element's id
  const highlights = c.highlights.map((h, i) => {
    const id = alloc(h.id, h.text, 'highlight')
    const members = h.members.flatMap((ref) => {
      const hit = elementOf(ref)
      if (hit) return [hit]
      // a work object only named in its sentences ("object: quote", not declared): every sentence with it
      const said = sentences.filter((s) => !s.object && s.objectText && (s.objectText === ref || slugify(s.objectText) === slugify(ref)))
      if (!said.length) unresolved.push({ element: id, field: 'highlight', ref })
      return said.map((s) => s.id)
    })
    return { id, text: h.text, color: h.color, mark: highlightLetter(i), members: [...new Set(members)] }
  })
  return { scope: c.scope ?? {}, actors, workObjects, sentences, groups, annotations, highlights, ...(c.icons ? { icons: c.icons } : {}), ...(c.layout ? { layout: c.layout } : {}), unresolved, ...(taken.length ? { taken } : {}), dsModel: true }
}

/** The categories a drawing belongs to: an actor by its id, a sentence's work object by the sentence or the declared object. */
export function highlightMarks(m: Pick<DsModel, 'highlights'>, ...elements: Array<string | undefined>): DsHighlightMark[] {
  return m.highlights.filter((h) => elements.some((e) => e !== undefined && h.members.includes(e))).map(({ id, text, color, mark }) => ({ id, text, color, mark }))
}

/** "② Customer sends application form to Clerk" — a sentence read out, as the method intends. */
export function readSentence(m: DsModel, s: DsSentence): string {
  const name = (id: string) => m.actors.find((a) => a.id === id)?.text ?? id
  const to = s.to.length ? ` ${s.toLabel ?? 'to'} ${s.to.map(name).join(', ')}` : ''
  return `${circled(s.seq)} ${name(s.actor)} ${s.verb}${s.objectText ? ` ${s.objectText}` : ''}${to}`
}

/** ① … ⑳, then (21), (22) … */
export function circled(n: number): string {
  return n >= 1 && n <= 20 ? String.fromCodePoint(0x2460 + n - 1) : `(${n})`
}

/** How a note's text starts when it names its kind in words (English and Chinese). */
const NOTE_KIND_WORDS: Array<[RegExp, Exclude<DsNoteKind, 'note'>]> = [
  [/^\s*(pain(\s*point)?|痛點|痛点)\s*[:：｜|]/i, 'pain'],
  [/^\s*(assumption|assumed|假設|假设)\s*[:：｜|]/i, 'assumption'],
  [/^\s*(decision|open decision|to decide|待決定|待决定|決定|决定)(\s*[A-Za-z0-9]+)?\s*[:：｜|]/i, 'decision'],
]
const QUICK_START = 'domainstorytelling.org/quick-start-guide'

export type DsRule = 'unresolved-reference' | 'id-taken' | 'sentence-without-object' | 'sequence-gap' | 'sequence-shared' | 'work-object-unused' | 'actor-unused' | 'actor-kind-custom' | 'self-receiver' | 'groups-overlap' | 'note-long' | 'draw-again-not-in-sentence' | 'draw-again-first-appearance' | 'note-kind-in-text' | 'group-outlines-overlap' | 'repeat-no-effect' | 'line-through' | 'highlight-empty' | 'highlight-not-drawn' | 'highlight-many' | 'highlight-color-shared'

/** A note longer than this (in display width: a CJK character counts as two) crowds the story (§6b "No collisions"). */
export const NOTE_RECOMMENDED = 120
/** Display width of a text: wide (CJK, full-width) characters count as two. */
export function displayWidth(text: string): number {
  let n = 0
  for (const ch of text) n += /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꀀ-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u.test(ch) ? 2 : 1
  return n
}
export interface DsFinding {
  rule: DsRule | DsReviewRule
  severity: 'warning' | 'info'
  element?: string
  message: string
  /** Where the rule comes from (the site's quick-start guide, or Egon.io). */
  page: string
}

/** The pictographic language's rules as checks. Pure: content (or a normalized model) in, findings out. */
export function checkDomainStory(content: DomainStoryContent | DsModel): DsFinding[] {
  const m = 'dsModel' in content ? content : normalizeDomainStory(content)
  const out: DsFinding[] = []
  for (const u of m.unresolved.filter((x) => x.field === 'highlight')) out.push({ rule: 'unresolved-reference', severity: 'warning', element: u.element, message: `highlight "${m.highlights.find((h) => h.id === u.element)?.text ?? u.element}": member "${u.ref}" matches no actor, work object or sentence, so nothing is marked for it — use an id or the exact text`, page: 'docs/diagrams.md §6b' })
  for (const u of m.unresolved.filter((x) => x.field !== 'highlight')) out.push({ rule: 'unresolved-reference', severity: 'warning', element: u.element, message: `${u.field} "${u.ref}" matches no ${u.field === 'actor' || u.field === 'to' ? 'actor (drawn as a person)' : 'element'}`, page: QUICK_START })
  for (const t of m.taken ?? [])
    out.push({ rule: 'id-taken', severity: 'warning', element: t.element, message: `${t.what} has the id "${t.wanted}", which ${t.owner} already has — a story's actors, work objects, sentences, groups and notes share one set of ids, so it is drawn as "${t.element}" and a trace, note or group naming "${t.wanted}" reaches ${t.owner} — give one of them another id`, page: 'docs/diagrams.md §2' })
  const actorName = (id: string) => m.actors.find((a) => a.id === id)?.text ?? id
  for (const s of m.sentences) {
    if (s.to.includes(s.actor)) {
      const others = s.to.filter((r) => r !== s.actor)
      out.push({
        rule: 'self-receiver',
        severity: 'warning',
        element: s.id,
        message: `${circled(s.seq)} "${actorName(s.actor)} ${s.verb}" goes to ${actorName(s.actor)} itself: ${s.objectText ? 'the board draws its work object beside the actor and leaves out the arrow back' : 'with no work object and no other receiver, nothing can be drawn for it'} — omit the redundant \`to: ${s.actor}\` (an internal step: actor → activity → work object)${others.length ? '' : ', or name the actor who really receives it'}`,
        page: QUICK_START,
      })
    }
    if (!s.objectText) out.push({ rule: 'sentence-without-object', severity: 'info', element: s.id, message: `${circled(s.seq)} "${s.verb}": no work object — a sentence is actor → activity → work object`, page: QUICK_START })
  }
  // drawAgain (§6b "Repeated actors"): an actor of the sentence, drawn again for it — in the order the board draws the story
  const met = new Set<string>()
  for (const s of [...m.sentences].sort((a, b) => a.seq - b.seq)) {
    const members = [s.actor, ...s.to.filter((r) => r !== s.actor)]
    for (const ref of s.drawAgain ?? []) {
      if (!members.includes(ref))
        out.push({ rule: 'draw-again-not-in-sentence', severity: 'warning', element: s.id, message: `${circled(s.seq)} "${actorName(s.actor)} ${s.verb}": drawAgain names "${actorName(ref)}", who is not in this sentence, so nothing is drawn again for it — name its actor or a receiver (${members.map(actorName).join(', ')})`, page: 'docs/diagrams.md §6b' })
      else if (!met.has(ref))
        out.push({ rule: 'draw-again-first-appearance', severity: 'info', element: s.id, message: `${circled(s.seq)}: drawAgain names "${actorName(ref)}", who first appears here — there is no drawing yet to draw again; this is its first one (drop drawAgain, or move it to a later sentence)`, page: 'docs/diagrams.md §6b' })
    }
    for (const id of members) met.add(id)
  }
  const seqs = [...new Set(m.sentences.map((s) => s.seq))].sort((a, b) => a - b)
  seqs.forEach((n, i) => {
    const expected = i === 0 ? 1 : seqs[i - 1] + 1
    if (n !== expected) out.push({ rule: 'sequence-gap', severity: 'info', message: `sequence jumps from ${i === 0 ? 'the start' : seqs[i - 1]} to ${n}`, page: QUICK_START })
  })
  for (const n of seqs) {
    const same = m.sentences.filter((s) => s.seq === n)
    if (same.length > 1) out.push({ rule: 'sequence-shared', severity: 'info', element: same[1].id, message: `${circled(n)} is used by ${same.length} sentences — read as parallel activities (Egon.io allows a shared number; the site does not describe it)`, page: 'egon.io' })
  }
  // groups sharing members (neither inside the other) cannot get separate outlines
  const name = (id: string) => m.actors.find((a) => a.id === id)?.text ?? m.workObjects.find((o) => o.id === id)?.text ?? m.sentences.find((x) => x.id === id)?.objectText ?? id
  for (let i = 0; i < m.groups.length; i++)
    for (let j = i + 1; j < m.groups.length; j++) {
      const [a, b] = [m.groups[i], m.groups[j]]
      const sa = new Set(a.members)
      const sb = new Set(b.members)
      const shared = [...sa].filter((x) => sb.has(x))
      if (!shared.length || [...sa].every((x) => sb.has(x)) || [...sb].every((x) => sa.has(x))) continue
      out.push({
        rule: 'groups-overlap',
        severity: 'warning',
        element: b.id,
        message: `groups "${a.text}" and "${b.text}" share ${shared.map((x) => `"${name(x)}"`).join(', ')}, so their outlines overlap — keep each shared element in one group, or make one group a sub-group (all of its members in the other; it is then drawn inside it)`,
        page: QUICK_START,
      })
    }
  // a marked sentence that is not drawn (no work object, no one else it goes to); more categories than one can read
  for (const s of m.sentences) {
    const on = m.highlights.filter((h) => h.members.includes(s.id))
    if (on.length && !s.objectText && s.to.every((t) => t === s.actor)) out.push({ rule: 'highlight-not-drawn', severity: 'warning', element: s.id, message: `highlight "${on[0].text}": sentence "${s.id}" has no work object and no receiver, so it is not drawn and nothing is marked — give it a work object`, page: 'docs/diagrams.md §6b' })
  }
  for (const [id, name, ...also] of [...m.actors.map((a) => [a.id, a.text]), ...m.workObjects.map((o) => [o.id, o.text]), ...m.sentences.map((s) => [s.id, s.id, s.object])]) {
    const k = highlightMarks(m, id, ...also).length
    if (k > 3) out.push({ rule: 'highlight-many', severity: 'info', element: id, message: `"${name}" is in ${k} highlights: more than 3 on one element is hard to read`, page: 'docs/diagrams.md §6b' })
  }
  // highlights: a category that marks nothing, and two categories only their letter tells apart
  m.highlights.forEach((h, i) => {
    if (!h.members.length && !m.unresolved.some((u) => u.element === h.id)) out.push({ rule: 'highlight-empty', severity: 'warning', element: h.id, message: `highlight "${h.text}" has no members, so it marks nothing and is left out of the legend — name its actors, work objects or sentences under \`members\``, page: 'docs/diagrams.md §6b' })
    const same = m.highlights.slice(0, i).find((o) => o.color === h.color)
    if (same) out.push({ rule: 'highlight-color-shared', severity: 'info', element: h.id, message: `highlights "${same.text}" and "${h.text}" are both ${h.color}: only their letters (${same.mark}, ${h.mark}) tell them apart — give one another colour`, page: 'docs/diagrams.md §6b' })
  })
  for (const n of m.annotations) {
    const w = displayWidth(n.text)
    if (w > NOTE_RECOMMENDED) out.push({ rule: 'note-long', severity: 'warning', element: n.id, message: `note on "${name(n.on)}" is long (${w} > ${NOTE_RECOMMENDED}; a CJK character counts as 2): its box grows to fit, but a long note crowds the story — keep the gist on the board and move the detail into a sentence's \`note\` or the file`, page: QUICK_START })
  }
  // a note that says its kind in words ("痛點：…", "Assumption: …") and has no `kind`: the colour would say it
  for (const n of m.annotations) {
    if (n.kind) continue
    const hit = NOTE_KIND_WORDS.find(([re]) => re.test(n.text))
    if (hit) out.push({ rule: 'note-kind-in-text', severity: 'info', element: n.id, message: `note on "${name(n.on)}" names its kind in words (${DS_NOTE_LABELS[hit[1]]}) — give it \`kind: ${hit[1]}\` and the board draws it in that kind's colour (kinds: ${DS_NOTE_KINDS.join(', ')})`, page: 'docs/diagrams.md §6b' })
  }
  for (const o of m.workObjects) {
    if (!m.sentences.some((s) => s.object === o.id)) out.push({ rule: 'work-object-unused', severity: 'warning', element: o.id, message: `"${o.text}" is in no sentence`, page: QUICK_START })
  }
  for (const a of m.actors) {
    if (!m.sentences.some((s) => s.actor === a.id || s.to.includes(a.id))) out.push({ rule: 'actor-unused', severity: 'warning', element: a.id, message: `"${a.text}" neither acts nor receives anything`, page: QUICK_START })
    if (!(DS_ACTOR_KINDS as readonly string[]).includes(a.kind)) out.push({ rule: 'actor-kind-custom', severity: 'info', element: a.id, message: `"${a.text}": kind "${a.kind}" is a custom icon — the method names person, group of people and software system`, page: QUICK_START })
  }
  out.push(...reviewDomainStory(m))
  return out
}
