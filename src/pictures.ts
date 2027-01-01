import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Build } from './build'
import { type CompiledBuild, type Frame, frameLine, pictureOf } from './compile'
import { run } from './run'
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
  console.log('Starting the game. The first start downloads it and takes a few minutes')
  const game = Bun.spawn([...screen(size), './gradlew', 'runClientGameTest', '--no-daemon', '--console=plain'], {
    cwd: studio.mod,
    env: {
      ...process.env,
      ...studio.environment,
      ...linuxDrawing(),
      ...shaderSettings({ build, studio }),
      ...textureSettings(build),
      CUBIXBUILD_DIR: folder,
      CUBIXBUILD_WIDTH: String(width),
      CUBIXBUILD_HEIGHT: String(height),
      CUBIXBUILD_VIEW: String(compiled.viewDistance),
    },
    stdout: 'pipe',
    stderr: 'pipe',
    detached: true,
  })
  const stop = () => stopAll(game.pid)
  const handleInterrupt = () => {
    stop()
    process.exit(130)
  }
  process.once('SIGINT', handleInterrupt)
  process.once('SIGTERM', handleInterrupt)
  const log = Bun.file(join(folder, 'game.log')).writer()
  const wrong: string[] = []
  let isDone = false
  let cannotDraw = false
  const follow = async (stream: ReadableStream<Uint8Array>) => {
    for await (const line of linesOf(stream)) {
      log.write(`${line}\n`)
      if (line.includes(noDrawing)) {
        cannotDraw = true
        stop()
      }
      const [, news] = line.match(/CUBIXBUILD (.*)$/) ?? []
      if (!news) continue
      if (news === 'done') isDone = true
      else if (news.startsWith('wrong ')) wrong.push(news.slice(6))
      else if (isWorthSaying(news)) console.log(news)
    }
  }
  await Promise.all([follow(game.stdout), follow(game.stderr)])
  await game.exited
  await log.end()
  process.off('SIGINT', handleInterrupt)
  process.off('SIGTERM', handleInterrupt)
  if (cannotDraw) throw new Error(`The game cannot draw on this machine. Read ${join(folder, 'game.log')}`)
  if (wrong.length) throw new Error(`The game does not know these commands:\n${wrong.slice(0, 20).join('\n')}`)
  if (!isDone) throw new Error(`The game stopped early. Read ${join(folder, 'game.log')}`)
  return pictures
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

/** After this line the game shows an error window and waits for a click that never comes. */
const noDrawing = 'Failed to create backend OpenGL'

/** The game runs several processes deep, so this stops its whole process group. */
function stopAll(pid: number) {
  try {
    process.kill(-pid, 'SIGTERM')
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ESRCH')) throw error
  }
}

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

function shaderSettings({ build, studio }: { build: Build; studio: Studio }) {
  if (build.shaders === false) return {}
  return {
    CUBIXBUILD_SHADERS: typeof build.shaders === 'string' ? resolve(build.shaders) : studio.defaultShaders,
    JAVA_TOOL_OPTIONS: `-Dfabric.addMods=${studio.shaderMods}`,
  }
}

function textureSettings({ textures }: Build) {
  if (!textures) return {}
  const pack = resolve(textures)
  if (!existsSync(pack)) throw new Error(`There is no texture pack at ${pack}`)
  return { CUBIXBUILD_TEXTURES: pack }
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
