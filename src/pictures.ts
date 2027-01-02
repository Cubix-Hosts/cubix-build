import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import type { Build } from './build'
import { type CompiledBuild, type Frame, frameLine, pictureOf } from './compile'
import { run, sizeOf, stopTree } from './run'
import type { Studio } from './studio'

/** Starts the game, builds the world and saves one picture for each frame into `<folder>/pictures`. */
export async function takePictures({
  build,
  compiled,
  frames,
  size,
  settlesEach,
  folder,
  studio,
}: {
  build: Build
  compiled: CompiledBuild
  frames: Frame[]
  size: readonly [number, number]
  /** Single pictures jump through the shots, so the world has to load again before each one. */
  settlesEach: boolean
  folder: string
  studio: Studio
}) {
  const pictures = join(folder, 'pictures')
  rmSync(pictures, { recursive: true, force: true })
  mkdirSync(pictures, { recursive: true })
  const lines = frames.map((frame) => frameLine({ frame, settles: settlesEach || frame.index === 0 }))
  await Bun.write(join(folder, 'commands.txt'), compiled.commands.join('\n'))
  await Bun.write(join(folder, 'frames.txt'), lines.join('\n'))

  const [width, height] = size
  console.log('Starting the game. The first time it downloads about 1 GB, which takes some minutes')
  const game = Bun.spawn([...screen(size), './gradlew', 'runClientGameTest', '--no-daemon', '--console=plain'], {
    cwd: studio.mod,
    env: {
      ...process.env,
      ...studio.environment,
      ...linuxDrawing(),
      ...gameSettings({ build, studio }),
      CUBIXBUILD_DIR: folder,
      CUBIXBUILD_WIDTH: String(width),
      CUBIXBUILD_HEIGHT: String(height),
      CUBIXBUILD_VIEW: String(compiled.viewDistance),
    },
    stdout: 'pipe',
    stderr: 'pipe',
    detached: true,
  })
  const logFile = join(folder, 'game.log')
  const log = Bun.file(logFile).writer()
  const errors: string[] = []
  const wrong: string[] = []
  let isDone = false
  let isDownloading = true
  let downloaded = sizeOf(studio.folder)
  let stopping: Promise<void> | undefined
  let silence: Timer | undefined
  const stop = (reason: string) => {
    if (stopping) return
    errors.push(reason)
    stopping = stopTree(game.pid)
  }
  const handleSignal = () => stop('Stopped')
  for (const signal of stopSignals) process.on(signal, handleSignal)
  const expectNews = () => {
    clearTimeout(silence)
    silence = setTimeout(handleSilence, silentMinutes * 60_000)
  }
  const handleSilence = () => {
    const size = isDownloading ? sizeOf(studio.folder) : downloaded
    if (size === downloaded) return stop(`Nothing happened for ${silentMinutes} minutes, so the game was stopped`)
    downloaded = size
    expectNews()
  }
  expectNews()
  const follow = async (stream: ReadableStream<Uint8Array>) => {
    for await (const line of linesOf(stream)) {
      log.write(`${line}\n`)
      if (line === gameStarts) {
        isDownloading = false
        expectNews()
      }
      const [, news] = line.match(/CUBIXBUILD (.*)$/) ?? []
      if (!news) continue
      expectNews()
      if (news === 'alive') continue
      if (news === 'done') isDone = true
      else if (news.startsWith('error ')) errors.push(news.slice(6))
      else if (news.startsWith('wrong ')) wrong.push(news.slice(6))
      else if (isWorthSaying(news)) console.log(news)
    }
  }
  await Promise.all([follow(game.stdout), follow(game.stderr)])
  await game.exited
  await stopping
  clearTimeout(silence)
  for (const signal of stopSignals) process.off(signal, handleSignal)
  await log.end()
  if (wrong.length) throw new Error(`The game does not know these commands:\n${wrong.slice(0, 20).join('\n')}`)
  if (isDownloading && !errors.length) errors.push(...problemsOf(await Bun.file(logFile).text()))
  if (!isDone) throw new Error([...errors, `The game stopped early. Read ${logFile}`].join('\n'))
  return pictures
}

/** Gradle indents each cause below its effect, so the deepest line says what really went wrong. */
export function problemsOf(log: string) {
  const causes = log.match(/^ +> .+$/gm) ?? []
  const [deepest] = causes.sort((one, other) => other.indexOf('>') - one.indexOf('>'))
  if (!deepest) return []
  return [`Could not get the game ready: ${deepest.trim().slice(2)}`, 'Run it again later. It keeps what it has downloaded']
}

/** Puts pictures on one sheet, small enough for an agent to look at. */
export async function makeSheet({ frames, folder, studio }: { frames: Frame[]; folder: string; studio: Studio }) {
  const sheet = join(folder, 'sheet.jpg')
  const pictures = frames.map((frame) => join(folder, 'pictures', `${pictureOf(frame)}.png`))
  const java = join(studio.environment.JAVA_HOME, 'bin/java')
  await run([java, '-Djava.awt.headless=true', join(import.meta.dir, '../mod/Sheet.java'), sheet, ...pictures])
  return sheet
}

const isMac = process.platform === 'darwin'
const stopSignals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

/** Before this line Gradle downloads the game. A slow download says nothing for a long time, but its folder grows. */
const gameStarts = '> Task :runClientGameTest'
const silentMinutes = 5

function screen([width, height]: readonly [number, number]) {
  if (isMac) return []
  return ['xvfb-run', '-a', '-s', `-screen 0 ${width}x${height}x24 +extension GLX +render`]
}

/** The game refuses Vulkan on a processor, and the virtual screen has no GLX, so this asks for OpenGL through EGL. */
function linuxDrawing() {
  if (isMac) return {}
  const folder = `/tmp/cubix-build-${process.getuid?.() ?? 0}`
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  return { XDG_RUNTIME_DIR: folder, LIBGL_ALWAYS_SOFTWARE: '1', SDL_VIDEO_X11_FORCE_EGL: '1', SDL_VIDEO_FORCE_EGL: '1' }
}

type StudioFiles = Pick<Studio, 'defaultShaders' | 'shaderMods'>

/** What the build asks of the game, as the environment that the camera reads. */
export function gameSettings({ build, studio }: { build: Build; studio: StudioFiles }) {
  return { ...shaderSettings({ build, studio }), ...textureSettings(build), ...modSettings({ build, studio }) }
}

function shaderSettings({ build, studio }: { build: Build; studio: StudioFiles }) {
  if (build.shaders === false) return {}
  const settings = Object.entries(build.shaderSettings ?? {}).map(([name, value]) => `${name}=${value}`)
  return {
    CUBIXBUILD_SHADERS: typeof build.shaders === 'string' ? resolve(build.shaders) : studio.defaultShaders,
    CUBIXBUILD_SHADER_SETTINGS: settings.join('\n'),
  }
}

function modSettings({ build, studio }: { build: Build; studio: StudioFiles }) {
  const mods = (build.mods ?? []).map((mod) => resolve(mod))
  for (const mod of mods) if (!existsSync(mod)) throw new Error(`There is no mod at ${mod}`)
  if (build.shaders !== false) mods.unshift(studio.shaderMods)
  return mods.length ? { JAVA_TOOL_OPTIONS: `-Dfabric.addMods=${mods.join(delimiter)}` } : {}
}

function textureSettings({ textures }: Build) {
  if (!textures) return {}
  const packs = [textures].flat().map((pack) => resolve(pack))
  for (const pack of packs) if (!existsSync(pack)) throw new Error(`There is no texture pack at ${pack}`)
  return { CUBIXBUILD_TEXTURES: packs.join(delimiter) }
}

function isWorthSaying(news: string) {
  const [, frame, total] = news.match(/^picture (\d+) of (\d+)/) ?? []
  return Number(total) < 60 || Number(frame) % 30 === 1 || frame === total
}

async function* linesOf(stream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const chunk of stream) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n')
    rest = lines.pop() ?? ''
    yield* lines
  }
  if (rest) yield rest
}
