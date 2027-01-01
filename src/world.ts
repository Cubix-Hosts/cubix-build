import type { Point } from './build'

export interface Block<Stage extends string> {
  at: Point
  state: string
  stage: Stage
}

/** Full cubes that hide what is behind them. A block that is missing here only makes the film a little slower. */
const fullCube =
  /(?:^|_)(?:stone|cobblestone|sandstone|blackstone|deepslate|andesite|diorite|granite|tuff|calcite|basalt|bricks|tiles|planks|log|wood|stem|hyphae|dirt|mud|gravel|sand|clay|concrete|wool|terracotta|prismarine|copper|obsidian|netherrack|bedrock|ore|grass_block|moss_block|snow_block|quartz_block|gold_block|iron_block|diamond_block|emerald_block|lapis_block)$/
const sides: Point[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
]

const nameOf = (state: string) => state.replace(/^minecraft:/, '').replace(/\[.*$/, '')

/** The blocks of a film, by position. A later block replaces an earlier one at the same place. */
export class World<Stage extends string = string> {
  private readonly blocks = new Map<string, Block<Stage>>()

  constructor(readonly stages: readonly Stage[]) {}

  place(stage: Stage, at: Point, state: string) {
    if (!this.stages.includes(stage)) throw new Error(`Unknown stage "${stage}". Add it to stages.`)
    if (!at.every(Number.isInteger)) throw new Error(`A block needs whole numbers, not ${at.join(' ')}`)
    this.blocks.delete(at.join())
    this.blocks.set(at.join(), { at, state, stage })
  }

  /** Fills a box, both corners included. The state can depend on the position, for a mixed wall. */
  box(stage: Stage, from: Point, to: Point, state: string | ((at: Point) => string)) {
    for (let x = Math.min(from[0], to[0]); x <= Math.max(from[0], to[0]); x++)
      for (let y = Math.min(from[1], to[1]); y <= Math.max(from[1], to[1]); y++)
        for (let z = Math.min(from[2], to[2]); z <= Math.max(from[2], to[2]); z++)
          this.place(stage, [x, y, z], typeof state === 'string' ? state : state([x, y, z]))
  }

  get(at: Point) {
    return this.blocks.get(at.join())
  }

  has(at: Point) {
    return this.blocks.has(at.join())
  }

  remove(at: Point) {
    this.blocks.delete(at.join())
  }

  /** The blocks that people can see: by stage, then from the ground up, then from the centre out. */
  inBuildingOrder(): Block<Stage>[] {
    const fromCentre = ({ at: [x, , z] }: Block<Stage>) => Math.hypot(x, z)
    return [...this.blocks.values()]
      .filter((block) => !this.isHidden(block))
      .sort(
        (a, b) =>
          this.rank(a) - this.rank(b) || a.at[1] - b.at[1] || fromCentre(a) - fromCentre(b),
      )
  }

  private rank(block: Block<Stage>) {
    return this.stages.indexOf(block.stage)
  }

  /** A cover from a later stage does not count, or the ground shows holes until the walls come. */
  private isHidden(block: Block<Stage>) {
    return sides.every(([dx, dy, dz]) => {
      const next = this.get([block.at[0] + dx, block.at[1] + dy, block.at[2] + dz])
      return next && fullCube.test(nameOf(next.state)) && this.rank(next) <= this.rank(block)
    })
  }
}
