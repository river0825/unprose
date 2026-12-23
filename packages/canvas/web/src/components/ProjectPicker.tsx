// Which projects an agent is limited to (docs/canvas.md "Remote agents").
interface ProjectPickerProps {
  projects: Array<{ id: string; name: string; boards?: number }>
  value: string[]
  /** one has to be ticked: none is not "all" here */
  must?: boolean
  onTick: (id: string, on: boolean) => void
}

export function ProjectPicker({ projects, value, must, onTick }: ProjectPickerProps) {
  return (
    <fieldset className="access-fieldset projects-list">
      <legend>{must ? 'Projects' : 'Projects (none ticked = all)'}</legend>
      {projects.map((p) => (
        <label key={p.id}>
          <input
            type="checkbox"
            checked={value.includes(p.id)}
            onChange={(e) => {
              e.target.focus({ preventScroll: true }) // from a field: a phone's keyboard goes away
              onTick(p.id, e.target.checked)
            }}
          />{' '}
          {p.name}
          {p.boards !== undefined && <span className="muted"> ({p.boards})</span>}
        </label>
      ))}
    </fieldset>
  )
}
