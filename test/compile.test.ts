import { describe, expect, test } from 'bun:test'
import castle from '../examples/castle'
import house from '../examples/house'
import { defineBuild, fly } from '../src'
import { compile, frameLine, someFrames } from '../src/compile'
import { World } from '../src/world'

const still = fly({ eye: [0, 2, 10], look: [0, 2, 0] })

describe('World', () => {
  test('leaves out blocks that nobody can see', () => {
    const world = new World(['rock'])
    world.box('rock', [0, 0, 0], [2, 2, 2], 'stone')
    expect(world.inBuildingOrder()).toHaveLength(26)
  })

  test('keeps a block behind glass or behind a later stage', () => {
    const glass = new World(['rock'])
    glass.box('rock', [0, 0, 0], [2, 2, 2], 'stone')
    glass.place('rock', [1, 1, 2], 'glass')
    expect(glass.inBuildingOrder()).toHaveLength(27)

    const later = new World(['rock', 'walls'])
    later.box('rock', [0, 0, 0], [2, 2, 2], 'stone')
    later.place('walls', [1, 1, 2], 'stone_bricks')
    expect(later.inBuildingOrder()).toHaveLength(27)
  })

  test('builds by stage, then from the ground up', () => {
    const world = new World(['rock', 'walls'])
    world.place('walls', [0, 0, 0], 'bricks')
    world.place('rock', [0, 5, 0], 'stone')
    world.place('rock', [0, 1, 0], 'stone')
    expect(world.inBuildingOrder().map(({ at }) => at[1])).toEqual([1, 5, 0])
  })

  test('refuses an unknown stage and a broken position', () => {
    const world = new World<string>(['rock'])
    expect(() => world.place('roof', [0, 0, 0], 'stone')).toThrow('Unknown stage')
    expect(() => world.place('rock', [0.5, 0, 0], 'stone')).toThrow('whole numbers')
  })
})

describe('compile', () => {
  test('places every block before the first picture without a reveal', () => {
    const { commands, frames } = compile(
      defineBuild({
        stages: ['rock'],
        build: (world) => world.place('rock', [1, 0, 2], 'stone'),
        shots: [{ name: 'one', seconds: 1, camera: still }],
      }),
    )
    expect(commands).toContain('setblock 1 -60 2 stone')
    expect(frames).toHaveLength(30)
    expect(frames[0]?.commands).toBe(commands.length)
  })

  test('a reveal places more blocks as the shot goes on', () => {
    const { commands, frames } = compile(
      defineBuild({
        stages: ['rock'],
        build: (world) => world.box('rock', [0, 0, 0], [9, 0, 0], 'stone'),
        shots: [
          { name: 'grow', seconds: 1, camera: still, reveal: [{ at: 0, stage: 'rock', share: 0 }, { at: 1, stage: 'rock' }] },
        ],
      }),
    )
    const placedAt = (index: number) =>
      commands.slice(0, frames[index]?.commands).filter((command) => command.startsWith('setblock')).length
    expect(placedAt(0)).toBe(0)
    expect(placedAt(15)).toBe(5)
    expect(placedAt(29)).toBe(10)
  })

  test('runs commands before the first picture and actions while the camera films', () => {
    const { commands, frames } = compile(
      defineBuild({
        stages: ['rock'],
        build: (world) => world.place('rock', [0, 0, 0], 'stone'),
        shots: [
          {
            name: 'boom',
            seconds: 1,
            camera: still,
            commands: ['summon cow'],
            actions: [{ at: 0, commands: ['summon pig'] }, { at: 0.5, commands: ['summon tnt'] }],
          },
        ],
      }),
    )
    const firstWith = (command: string) => frames.findIndex((frame) => commands.slice(0, frame.commands).includes(command))
    expect(['summon cow', 'summon pig', 'summon tnt'].map(firstWith)).toEqual([0, 1, 15])
  })

  test('looks north with yaw 180', () => {
    const { frames } = compile(
      defineBuild({
        stages: ['rock'],
        build: (world) => world.place('rock', [0, 0, 0], 'stone'),
        shots: [{ name: 'north', seconds: 1, camera: still }],
      }),
    )
    const [frame] = frames
    if (!frame) throw new Error('no frame')
    const [picture, settles, , , , x, y, z, yaw, pitch] = frameLine({ frame, settles: true }).split(' ')
    expect([picture, settles]).toEqual(['north-00000', '1'])
    expect([x, y, z, pitch].map(Number)).toEqual([0, -58, 10, 0])
    expect(Math.abs(Number(yaw))).toBe(180)
  })

  test('refuses a build that is too high or empty', () => {
    const high = defineBuild({ stages: ['rock'], build: (world) => world.place('rock', [0, 400, 0], 'stone') })
    expect(() => compile(high)).toThrow('Change origin')
    expect(() => compile(defineBuild({ stages: ['rock'], build: () => {} }))).toThrow('no blocks')
  })

  test('the examples compile, and a build without shots gets a circle', () => {
    expect(compile(castle).frames).toHaveLength(420)
    const { frames } = compile(house)
    expect(frames).toHaveLength(240)
    expect(someFrames(frames, 4).map((frame) => frame.index)).toEqual([0, 80, 159, 239])
  })
})
