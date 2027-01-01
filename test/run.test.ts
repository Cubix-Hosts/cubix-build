import { expect, test } from 'bun:test'
import { stopTree } from '../src/run'

test('stops a whole family, also a member that ignores the polite signal', async () => {
  const stubborn = `trap "" TERM; echo ready; while true; do sleep 1; done`
  const parent = Bun.spawn(['bash', '-c', `bash -c '${stubborn}' & wait`], { stdout: 'pipe', detached: true })
  const output = parent.stdout.getReader()
  expect(new TextDecoder().decode((await output.read()).value)).toBe('ready\n')

  await stopTree(parent.pid)
  expect((await output.read()).done).toBe(true)
}, 10_000)
