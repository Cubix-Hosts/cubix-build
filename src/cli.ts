#!/usr/bin/env bun
import { mkdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { Build } from './build'
import { compile, fps, someFrames } from './compile'
import { makeSheet, takePictures } from './pictures'
import { Studio } from './studio'

const help = `cubix-build <command> [build.ts]

  check <build>   Counts the blocks. It starts no game and takes a second.
  look <build>    Builds it in the game and puts some pictures on one sheet, sheet.jpg.
  film <build>    Builds it in the game and saves every frame of the shots as a picture.
  setup           Gets Java, the game, the shaders and the camera. look and film do it too when it is missing.

  --pictures <n>  Pictures of each shot for look. The default is 4.
  --full          Takes the pictures for look in full size. Without it, the short side is 540 pixels.
  --out <folder>  Where the files go. The default is cubix-build-out/<build> beside the build.
`

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    pictures: { type: 'string', default: '4' },
    full: { type: 'boolean', default: false },
    out: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
})

async function main() {
  const [command, file] = positionals
  const studio = new Studio()
  if (values.help || !command) return console.log(help)
  if (command === 'setup') {
    await studio.setUp()
    return console.log('Ready in', studio.folder)
  }
  if (!['check', 'look', 'film'].includes(command)) throw new Error(`Unknown command "${command}"\n\n${help}`)
  if (!file) throw new Error(`Name a build: cubix-build ${command} build.ts`)

  const path = resolve(file)
  const build = await buildOf(path)
  const compiled = compile(build)
  const { blocks, bounds, frames, size } = compiled
  const measures = bounds.high.map((high, axis) => high - (bounds.low[axis] ?? 0) + 1)
  console.log(`${blocks} visible blocks, ${measures.join(' x ')}, ${frames.length} frames, ${(frames.length / fps).toFixed(1)} seconds`)
  if (command === 'check') return

  const name = basename(path).replace(/\.\w+$/, '')
  const folder = join(resolve(values.out ?? join(dirname(path), 'cubix-build-out', name)), command)
  mkdirSync(folder, { recursive: true })
  await studio.setUp()
  if (command === 'look') {
    const some = someFrames(frames, Number(values.pictures))
    await takePictures({ build, compiled, frames: some, size: values.full ? size : small(size), settlesEach: true, folder, studio })
    return console.log(await makeSheet({ frames: some, folder, studio }))
  }
  const pictures = await takePictures({ build, compiled, frames, size, settlesEach: false, folder, studio })
  console.log(pictures)
}

function small([width, height]: readonly [number, number]) {
  const scale = Math.min(1, 540 / Math.min(width, height))
  const even = (value: number) => Math.round((value * scale) / 2) * 2
  return [even(width), even(height)] as const
}

async function buildOf(path: string): Promise<Build> {
  const { default: build } = await import(path)
  if (!build?.stages || !build.build) throw new Error(`${path} needs "export default defineBuild({ ... })"`)
  return build
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
