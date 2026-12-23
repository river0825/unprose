// "None ticked = all" on the agents page: what a form's button would give, and when to ask before giving every board
// (docs/canvas.md "Remote agents"). The canvas refuses it as well unless it is said (allBoards, src/accessRoutes.ts).

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

/** "3 boards", "1 project", "all boards": the end of the words on the button. */
export const reachOf = (boards: number, projects: number) => (boards ? count(boards, 'board') : projects ? count(projects, 'project') : 'all boards')

export interface Choice {
  /** ticked now */
  boards: number
  projects: number
  /** the words in the board search */
  find: string
  /** the limits the agent has (Change access) */
  hadBoards: number
  hadProjects: number
  /** ticked at some time since the form opened */
  tickedBoards: boolean
  tickedProjects: boolean
}

export interface Doubt {
  text: string
  /** the list to go back to */
  list: 'boards' | 'projects'
}

/** Why "every board" may not be what was meant: something was to be limited and nothing is. Null: nothing to ask. */
export function doubtAbout(c: Choice): Doubt | null {
  if (c.boards) return null
  if (c.hadBoards) return { text: `It is limited to ${count(c.hadBoards, 'board')} now.`, list: 'boards' }
  if (c.hadProjects && !c.projects) return { text: `It is limited to ${count(c.hadProjects, 'project')} now.`, list: 'projects' }
  const find = [...c.find.trim()]
  if (find.length) return { text: `You searched for “${find.length > 40 ? `${find.slice(0, 40).join('')}…` : find.join('')}”, but no board is ticked.`, list: 'boards' }
  if (c.tickedBoards) return { text: 'You ticked boards, but none is ticked now.', list: 'boards' }
  if (c.tickedProjects && !c.projects) return { text: 'You ticked projects, but none is ticked now.', list: 'projects' }
  return null
}
