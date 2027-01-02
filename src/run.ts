export async function run(command: string[]) {
  const child = Bun.spawn(command, { stdout: 'ignore', stderr: 'pipe' })
  const errors = await new Response(child.stderr).text()
  if ((await child.exited) !== 0) throw new Error(`${command[0]} failed: ${errors.trim().slice(-2000)}`)
}

export async function succeeds(command: string[]) {
  try {
    return (await Bun.spawn(command, { stdout: 'ignore', stderr: 'ignore' }).exited) === 0
  } catch {
    return false
  }
}

/** The size of a folder in KB, also behind a link. */
export function sizeOf(folder: string) {
  return parseInt(Bun.spawnSync(['du', '-sk', `${folder}/.`]).stdout.toString())
}

/** Stops a process and everything that it started. Gradle leaves its process group, so this goes by the parents. */
export async function stopTree(pid: number) {
  const family = new Set([pid])
  const asked = new Set<number>()
  for (let waits = 0; waits < 50; waits++) {
    addChildren(family)
    for (const member of family) if (!asked.has(member)) signal(member, 'SIGTERM')
    for (const member of family) asked.add(member)
    if (![...family].some((member) => signal(member, 0))) return
    await Bun.sleep(100)
  }
  for (const member of family) signal(member, 'SIGKILL')
}

/** Gradle can start one more process while it stops, so this runs again until all are gone. */
function addChildren(family: Set<number>) {
  const table = Bun.spawnSync(['ps', '-A', '-o', 'pid=', '-o', 'ppid=']).stdout.toString()
  const rows = table.trim().split('\n').map((row) => row.trim().split(/\s+/).map(Number))
  for (const member of family) for (const [child, parent] of rows) if (child && parent === member) family.add(child)
}

/** Signal 0 only asks if the process is there. */
function signal(pid: number, name: NodeJS.Signals | 0) {
  try {
    return process.kill(pid, name)
  } catch {
    return false
  }
}
