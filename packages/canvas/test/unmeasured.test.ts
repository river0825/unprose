// A node React Flow measured and then lost the handles of is measured again (flow/unmeasured.ts): its wires are not drawn else.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unmeasured } from '../web/src/flow/unmeasured.js'

const node = (id: string, size: number | undefined, handles: boolean, hidden = false) =>
  ({ id, hidden, measured: { width: size, height: size }, internals: { handleBounds: handles ? { source: null, target: null } : undefined } }) as unknown as Parameters<typeof unmeasured>[0] extends Iterable<infer N> ? N : never

test('only a node with a size and no handles is measured again', () => {
  assert.deepEqual(unmeasured([node('drawn', 10, true), node('lost', 10, false), node('new', undefined, false), node('hidden', 10, false, true)]), ['lost'])
})
