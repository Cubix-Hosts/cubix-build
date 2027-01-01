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
