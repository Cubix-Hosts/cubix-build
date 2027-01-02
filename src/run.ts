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

/** The size of a folder in KB. */
export async function sizeOf(folder: string) {
  return parseInt(await new Response(Bun.spawn(['du', '-sk', folder], { stderr: 'ignore' }).stdout).text())
}

/** Stops a process and everything that it started. Gradle leaves its process group, so this goes by the parents. */
export async function stopTree(pid: number) {
  const family = await familyOf(pid)
  for (const member of family) signal(member, 'SIGTERM')
  for (let waits = 0; waits < 50 && family.some((member) => signal(member, 0)); waits++) await Bun.sleep(100)
  for (const member of family) signal(member, 'SIGKILL')
}

async function familyOf(pid: number) {
  const table = await new Response(Bun.spawn(['ps', '-A', '-o', 'pid=', '-o', 'ppid=']).stdout).text()
  const rows = table.trim().split('\n').map((row) => row.trim().split(/\s+/).map(Number))
  const family = [pid]
  for (const member of family) for (const [child, parent] of rows) if (child && parent === member) family.push(child)
  return family
}

/** Signal 0 only asks if the process is there. */
function signal(pid: number, name: NodeJS.Signals | 0) {
  try {
    return process.kill(pid, name)
  } catch {
    return false
  }
}
