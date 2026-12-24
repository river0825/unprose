// "Play story" at a fixed size in a phone's corner: the one on the story's frame shrinks with the board, too small to
// press when the whole story is in view (docs/canvas.md "On a phone"). With several stories it asks which.
import { replay } from '../flow/replay'
import type { Story } from '../flow/boardStories'

export function StoryCorner({ stories }: { stories: Story[] }) {
  if (!stories.length) return null
  if (stories.length === 1)
    return (
      <button type="button" className="primary story-corner" onClick={() => replay.start(stories[0].id)}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
          <path d="M8 5.5v13l10.5-6.5z" />
        </svg>
        Play story
      </button>
    )
  return (
    <select className="story-corner" aria-label="Play a story" value="" onChange={(e) => e.target.value && replay.start(e.target.value)}>
      <option value="">Play story…</option>
      {stories.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ))}
    </select>
  )
}
