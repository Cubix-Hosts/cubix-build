import type { World } from './world'

/** East is +x, up is +y, south is +z. */
export type Point = [x: number, y: number, z: number]
/** One value for the whole shot, or a value at its start and at its end. */
export type Range = number | readonly [start: number, end: number]

export interface View {
  eye: Point
  look: Point
}
/** Gives the view at `t`, which runs from 0 at the start of the shot to 1 at its end. */
export type Camera = (t: number) => View

export interface Mark<Stage extends string> {
  /** 0 is the start of the shot and 1 is its end. */
  at: number
  /** This stage and all the stages before it stand at that moment. */
  stage: Stage
  /** The part of this stage that stands, from 0 to 1. The default is 1. */
  share?: number
}

export interface Action {
  /** 0 is the start of the shot and 1 is its end. At 0 it runs before the second picture. */
  at: number
  /** Game commands without the slash. Their positions do not use the origin. */
  commands: string[]
}

export interface Shot<Stage extends string = string> {
  /** Letters, digits and dashes. It names the pictures. */
  name: string
  seconds: number
  camera: Camera
  /** The time of day: 1000 morning, 6000 noon, 12050 to 12550 sunset with shaders, 18000 midnight. */
  time?: Range
  /** Lets the world build itself on camera. Without it, everything stands from the first frame. */
  reveal?: Mark<Stage>[]
  /** Game commands without the slash, run as the shot starts. Their positions do not use the origin. */
  commands?: string[]
  /** Commands that run while the camera films, such as an explosion. The world gets no time to settle after them. */
  actions?: Action[]
  /** 20 is normal speed and 0 freezes the world. */
  ticksPerSecond?: number
}

export interface Build<Stage extends string = string> {
  /** The order in which the blocks are placed. */
  stages: readonly Stage[]
  build(world: World<Stage>): void
  /** Where the camera goes. Without shots, it circles the build once. */
  shots?: Shot<Stage>[]
  /** Width and height in pixels. The default is 1920x1080. */
  size?: readonly [width: number, height: number]
  /** On by default. Give the path of another pack, or `false` for the plain game. */
  shaders?: boolean | string
  /** The path of a resource pack, as a zip file, or more than one. A later pack wins over an earlier one. */
  textures?: string | string[]
  /** Paths of Fabric mods, as jar files for the game version of this tool. */
  mods?: string[]
  /** Settings of the shader pack, by the names that the pack gives them. */
  shaderSettings?: Record<string, string>
  /** Where [0, 0, 0] of your blocks is in the game. The default is on the grass: [0, -60, 0]. */
  origin?: Point
  /** How far the game draws, in chunks of 16 blocks. The default fits the build. */
  viewDistance?: number
}

export function defineBuild<const Stage extends string>(build: Build<Stage>): Build<Stage> {
  return build
}
