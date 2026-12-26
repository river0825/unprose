// What goes when items are deleted: all that is inside them, at any depth, and the wires and comments on any of it.
import type { Item } from '../../../src/model'

export function deletedWith(items: Record<string, Item>, targets: Iterable<string>): Set<string> {
  const all = Object.values(items)
  const inside = new Set([...targets].filter((id) => items[id]))
  // a Set is walked as it grows, so a group's own cards are reached too
  for (const id of inside) for (const it of all) if (it.parent === id && it.type !== 'comment') inside.add(it.id)
  return new Set([...inside, ...all.filter((it) => [it.target, it.from, it.to].some((end) => end && inside.has(end))).map((it) => it.id)])
}
