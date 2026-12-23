// When the agents page asks before it gives an agent every board (web/src/allBoards.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { doubtAbout, reachOf, type Choice } from '../web/src/allBoards.js'

const none: Choice = { boards: 0, projects: 0, find: '', hadBoards: 0, hadProjects: 0, tickedBoards: false, tickedProjects: false }
const text = (c: Partial<Choice>) => doubtAbout({ ...none, ...c })?.text ?? null

test('asked when something was to be limited and nothing is', () => {
  assert.equal(text({ hadBoards: 2 }), 'It is limited to 2 boards now.')
  assert.equal(text({ hadBoards: 1, projects: 1, find: 'x' }), 'It is limited to 1 board now.')
  assert.equal(text({ hadProjects: 1 }), 'It is limited to 1 project now.')
  assert.equal(text({ find: ' check ' }), 'You searched for “check”, but no board is ticked.')
  assert.equal(text({ find: 'check', projects: 2 }), 'You searched for “check”, but no board is ticked.')
  assert.equal(text({ find: '看'.repeat(41) }), `You searched for “${'看'.repeat(40)}…”, but no board is ticked.`)
  assert.equal(text({ tickedBoards: true }), 'You ticked boards, but none is ticked now.')
  assert.equal(text({ tickedProjects: true }), 'You ticked projects, but none is ticked now.')
  assert.equal(doubtAbout({ ...none, tickedProjects: true })?.list, 'projects')
})

test('not asked: nothing touched, only projects, any board ticked', () => {
  assert.equal(text({}), null)
  assert.equal(text({ find: '  ' }), null)
  assert.equal(text({ projects: 1, tickedProjects: true }), null)
  assert.equal(text({ projects: 1, hadProjects: 2 }), null)
  assert.equal(text({ boards: 1, hadBoards: 3, hadProjects: 1, find: 'x', tickedBoards: true, tickedProjects: true }), null)
})

test('the words on the button', () => {
  assert.deepEqual([reachOf(0, 0), reachOf(0, 1), reachOf(0, 3), reachOf(1, 3), reachOf(12, 0)], ['all boards', '1 project', '3 projects', '1 board', '12 boards'])
})
