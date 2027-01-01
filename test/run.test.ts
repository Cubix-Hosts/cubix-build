import { expect, test } from 'bun:test'
import { stopTree } from '../src/run'

test('stops a whole family, also a member that ignores the polite signal', async () => {
  const family = `bash -c 'trap "" TERM; echo $$; while true; do sleep 1; done' & echo $$; wait`
  const parent = Bun.spawn(['bash', '-c', family], { stdout: 'pipe', detached: true })
  const pids: number[] = []
  const output = parent.stdout.getReader()
  while (pids.length < 2) {
    const { value } = await output.read()
    pids.push(...new TextDecoder().decode(value).trim().split('\n').map(Number))
  }

  await stopTree(parent.pid)
  await parent.exited
  for (const pid of pids) expect(() => process.kill(pid, 0)).toThrow()
}, 20_000)
