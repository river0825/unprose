/**
 * How a wire is shown next to the selection: 'on' (it is selected or touches the selection), 'off' (something else is
 * selected and has wires of its own), or undefined (every wire drawn as usual). In a story being replayed the replay
 * says which sentence stands out, so what was selected before Play neither dims its arrows nor hides their verbs.
 */
export function wireFocusOf(w: { source: string; target: string; selected?: boolean; replaying?: boolean }, focus: string[], focusHasWires: boolean): 'on' | 'off' | undefined {
  if (w.replaying) return undefined
  if (w.selected) return 'on'
  if (!focusHasWires) return undefined
  return focus.includes(w.source) || focus.includes(w.target) ? 'on' : 'off'
}
