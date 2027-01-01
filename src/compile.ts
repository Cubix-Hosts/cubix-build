import type { Build, Mark, Point, Shot, View } from './build'
import { along, orbit } from './camera'
import { type Block, World } from './world'

export const fps = 30
const ground = -60
const floor = -64
const ceiling = 319
/** Half of the height that the game shows, in degrees. */
const halfAngle = 35

export interface Frame {
  shot: string
  index: number
  /** How many commands have run when the picture is taken. */
  commands: number
  ticksPerSecond: number
  /** Seconds from the start of the first shot. */
  seconds: number
  view: View
}
export interface CompiledBuild {
  blocks: number
  bounds: Bounds
  commands: string[]
  frames: Frame[]
  size: readonly [number, number]
  viewDistance: number
}
interface Bounds {
  low: Point
  high: Point
}

export function compile<Stage extends string>(build: Build<Stage>): CompiledBuild {
  const world = new World(build.stages)
  build.build(world)
  const blocks = world.inBuildingOrder()
  if (!blocks.length) throw new Error('This build has no blocks')
  const origin = build.origin ?? [0, ground, 0]
  const size = build.size ?? ([1920, 1080] as const)
  const bounds = boundsOf(blocks)
  checkHeight({ bounds, origin })
  const shots = build.shots?.length ? build.shots : [circle<Stage>({ bounds, size })]
  checkShots(shots)

  const commands = loadedArea({ bounds, origin })
  const frames: Frame[] = []
  let placed = 0
  let time = -1
  for (const shot of shots) {
    const marks = shot.reveal?.map((mark) => ({
      at: mark.at,
      count: countAt({ stages: build.stages, blocks, mark }),
    }))
    const length = Math.round(shot.seconds * fps)
    for (let index = 0; index < length; index++) {
      const t = length === 1 ? 0 : index / (length - 1)
      const target = marks ? Math.round(valueAt(marks, t)) : blocks.length
      for (const { at, state } of blocks.slice(placed, target))
        commands.push(`setblock ${add(at, origin).join(' ')} ${state}`)
      placed = Math.max(placed, target)
      const now = Math.round(along(shot.time ?? (time < 0 ? 1500 : time), t))
      if (now !== time) commands.push(`time set ${now}`)
      time = now
      if (index === 0) commands.push(...(shot.commands ?? []))
      for (const action of shot.actions ?? [])
        if (index === Math.max(1, Math.round(action.at * (length - 1)))) commands.push(...action.commands)
      const { eye, look } = shot.camera(t)
      frames.push({
        shot: shot.name,
        index,
        commands: commands.length,
        ticksPerSecond: shot.ticksPerSecond ?? 20,
        seconds: frames.length / fps,
        view: { eye: add(eye, origin), look: add(look, origin) },
      })
    }
  }
  const viewDistance = build.viewDistance ?? farEnough({ frames, bounds, origin })
  return { blocks: blocks.length, bounds, commands, frames, size, viewDistance }
}

/** The format that the mod reads: picture, settles, commands, ticks a second, seconds, x, y, z, yaw and pitch. */
export function frameLine({ frame, settles }: { frame: Frame; settles: boolean }) {
  const { eye, look } = frame.view
  const [dx, dy, dz] = [look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]]
  const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI
  const pitch = (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI
  const numbers = [frame.seconds, ...eye, yaw, pitch].map((value) => value.toFixed(4))
  return [pictureOf(frame), settles ? 1 : 0, frame.commands, frame.ticksPerSecond, ...numbers].join(' ')
}

export const pictureOf = ({ shot, index }: Frame) => `${shot}-${String(index).padStart(5, '0')}`

/** The first, the last and some frames between, for each shot. */
export function someFrames(frames: Frame[], perShot: number) {
  return [...new Set(frames.map((frame) => frame.shot))].flatMap((shot) => {
    const all = frames.filter((frame) => frame.shot === shot)
    const picks = Array.from({ length: perShot }, (_, index) =>
      Math.round((index / Math.max(1, perShot - 1)) * (all.length - 1)),
    )
    return [...new Set(picks)].flatMap((index) => all[index] ?? [])
  })
}

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const radiusOf = ({ low, high }: Bounds) =>
  Math.hypot(high[0] - low[0] + 1, high[1] - low[1] + 1, high[2] - low[2] + 1) / 2

function circle<Stage extends string>({ bounds, size: [width, height] }: { bounds: Bounds; size: readonly [number, number] }): Shot<Stage> {
  const { low, high } = bounds
  const middle: Point = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2]
  const narrow = Math.atan(Math.tan((halfAngle * Math.PI) / 180) * Math.min(1, width / height))
  const radius = Math.max(8, (radiusOf(bounds) / Math.sin(narrow)) * 0.95)
  return {
    name: 'circle',
    seconds: 8,
    camera: orbit({ around: middle, angle: [45, 360], radius: radius * 0.9, height: radius * 0.22, look: middle, smooth: false }),
  }
}

function boundsOf(blocks: { at: Point }[]): Bounds {
  const low: Point = [Infinity, Infinity, Infinity]
  const high: Point = [-Infinity, -Infinity, -Infinity]
  for (const { at } of blocks)
    for (const axis of [0, 1, 2] as const) {
      low[axis] = Math.min(low[axis], at[axis])
      high[axis] = Math.max(high[axis], at[axis])
    }
  return { low, high }
}

function checkHeight({ bounds, origin }: { bounds: Bounds; origin: Point }) {
  const [low, high] = [bounds.low[1] + origin[1], bounds.high[1] + origin[1]]
  if (low < floor || high > ceiling)
    throw new Error(`The build goes from y ${low} to ${high}, and the game has room from ${floor} to ${ceiling}. Change origin.`)
}

function checkShots(shots: Shot[]) {
  const names = shots.map((shot) => shot.name)
  for (const [index, { name, seconds }] of shots.entries()) {
    if (!/^[a-z0-9-]+$/i.test(name)) throw new Error(`The shot name "${name}" needs letters, digits and dashes`)
    if (names.indexOf(name) !== index) throw new Error(`Two shots have the name "${name}"`)
    if (!(Math.round(seconds * fps) >= 1)) throw new Error(`The shot "${name}" is shorter than one frame`)
  }
}

function countAt<Stage extends string>({ stages, blocks, mark }: { stages: readonly Stage[]; blocks: Block<Stage>[]; mark: Mark<Stage> }) {
  const rank = stages.indexOf(mark.stage)
  if (rank < 0) throw new Error(`Unknown stage "${mark.stage}" in reveal`)
  const before = blocks.filter((block) => stages.indexOf(block.stage) < rank).length
  const inStage = blocks.filter((block) => block.stage === mark.stage).length
  return before + inStage * (mark.share ?? 1)
}

function valueAt(marks: { at: number; count: number }[], t: number) {
  const next = marks.findIndex((mark) => mark.at >= t)
  const to = marks[next] ?? marks.at(-1)
  const from = marks[next - 1]
  if (!to) return 0
  if (!from || to.at === from.at) return to.count
  return from.count + ((to.count - from.count) * (t - from.at)) / (to.at - from.at)
}

function farEnough({ frames, bounds, origin }: { frames: Frame[]; bounds: Bounds; origin: Point }) {
  const middle = add([(bounds.low[0] + bounds.high[0]) / 2, 0, (bounds.low[2] + bounds.high[2]) / 2], origin)
  const farthest = frames.reduce((far, { view: { eye } }) => Math.max(far, Math.hypot(eye[0] - middle[0], eye[2] - middle[2])), 0)
  return Math.min(32, Math.max(10, Math.ceil((farthest + radiusOf(bounds)) / 16) + 1))
}

/** Keeps every chunk of the build loaded. One command may name 256 chunks, which is 16 by 16. */
function loadedArea({ bounds: { low, high }, origin }: { bounds: Bounds; origin: Point }) {
  const chunk = (value: number) => Math.floor(value / 16)
  const [x0, x1] = [chunk(low[0] + origin[0]), chunk(high[0] + origin[0])]
  const [z0, z1] = [chunk(low[2] + origin[2]), chunk(high[2] + origin[2])]
  const commands: string[] = []
  for (let x = x0; x <= x1; x += 16)
    for (let z = z0; z <= z1; z += 16)
      commands.push(`forceload add ${x * 16} ${z * 16} ${Math.min(x + 15, x1) * 16} ${Math.min(z + 15, z1) * 16}`)
  return commands
}
