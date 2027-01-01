import { blend, defineBuild, ease, hash, mix, noise, orbit, World } from '../src'

const stages = ['rock', 'water', 'castle', 'nature', 'light'] as const
type Stage = (typeof stages)[number]
let world = new World<Stage>(stages)
const put = (stage: Stage, x: number, y: number, z: number, state: string) => world.place(stage, [x, y, z], state)
const has = (x: number, y: number, z: number) => world.has([x, y, z])

const bricks = blend({ stone_bricks: 72, cracked_stone_bricks: 12, mossy_stone_bricks: 10, andesite: 6 })
const roof = blend({ dark_prismarine: 80, oxidized_cut_copper: 20 })
const stone = blend({ stone: 70, andesite: 20, mossy_cobblestone: 10 })
const deepStone = blend({ deepslate: 65, tuff: 30, stone: 5 })
const path = blend({ dirt_path: 70, gravel: 30 })
const plants = blend({ '': 62, short_grass: 16, 'pink_petals[flower_amount=4]': 17, azure_bluet: 3, allium: 2 })

const ground = new Map<string, number>()
function island({ cx, cy, cz, radius, depth, flat }: { cx: number; cy: number; cz: number; radius: number; depth: number; flat?: boolean }) {
  for (let x = -radius - 6; x <= radius + 6; x++)
    for (let z = -radius - 6; z <= radius + 6; z++) {
      const far = Math.hypot(x, z)
      const edge = radius * (0.8 + 0.35 * noise(x / 9 + 50, z / 9 + 50, cx))
      if (far > edge) continue
      const inCastle = flat && Math.abs(x) < 20 && z > -26 && z < 12
      const top = cy + (inCastle ? 3 : 3 + Math.round((noise(x / 8, z / 8, 7 + cx) - 0.5) * 3))
      const share = 1 - far / edge
      const spike = noise(x / 3, z / 3, 21) ** 3 * depth * 0.45 * Math.min(1, share * 3)
      const bottom = cy - Math.round(depth * share ** 0.75 * (0.65 + 0.35 * noise(x / 6, z / 6, 3)) + spike)
      for (let y = bottom; y <= top; y++) {
        const down = top - y
        const state =
          down === 0 ? 'grass_block'
          : down < 3 ? 'dirt'
          : down < 12 ? stone([x, y, z])
          : deepStone([x, y, z])
        put('rock', cx + x, y, cz + z, state)
      }
      ground.set(`${cx + x},${cz + z}`, top)
    }
}

function tower({ cx, cz, from, height, radius, roofHeight }: { cx: number; cz: number; from: number; height: number; radius: number; roofHeight: number }) {
  for (let y = 0; y < height; y++) {
    const out = y >= height - 2 ? radius + 1 : radius
    for (let x = -out; x <= out; x++)
      for (let z = -out; z <= out; z++) {
        const far = Math.hypot(x, z)
        if (far > out + 0.3) continue
        if (far < out - 1 && y < height - 1) continue
        const band = y % 9 === 8 || y === 0
        put('castle', cx + x, from + y, cz + z, band ? 'polished_deepslate' : bricks([cx + x, from + y, cz + z]))
      }
    if (y % 9 === 4 || y % 9 === 5)
      for (const [dx, dz] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]] as const)
        put('light', cx + dx, from + y, cz + dz, 'shroomlight')
  }
  if (from > 4)
    for (let down = 1; down <= radius + 2; down++) {
      const out = radius * (1 - down / (radius + 3))
      for (let x = -radius; x <= radius; x++)
        for (let z = -radius; z <= radius; z++)
          if (Math.hypot(x, z) <= out + 0.3 && !has(cx + x, from - down, cz + z))
            put('castle', cx + x, from - down, cz + z, down === 1 ? 'polished_deepslate' : bricks([cx + x, from - down, cz + z]))
    }
  for (let y = 0; y <= roofHeight; y++) {
    const out = (radius + 2) * (1 - y / roofHeight) ** 1.15
    for (let x = -radius - 2; x <= radius + 2; x++)
      for (let z = -radius - 2; z <= radius + 2; z++) {
        const far = Math.hypot(x, z)
        if (far <= out + 0.3 && far > out - 1.8) put('castle', cx + x, from + height + y, cz + z, roof([x, y, z]))
      }
  }
  put('light', cx, from + height + roofHeight + 1, cz, 'gold_block')
  put('light', cx, from + height + roofHeight + 2, cz, 'lightning_rod')
}

function wall({ x0, z0, x1, z1 }: { x0: number; z0: number; x1: number; z1: number }) {
  const long = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0))
  for (let step = 0; step <= long; step++) {
    const x = Math.round(x0 + ((x1 - x0) * step) / long)
    const z = Math.round(z0 + ((z1 - z0) * step) / long)
    for (let y = 4; y < 13; y++)
      for (const side of [0, 1]) put('castle', x + (x0 === x1 ? side : 0), y, z + (z0 === z1 ? side : 0), y === 11 ? 'polished_deepslate' : bricks([x, y, z]))
    if (step % 2 === 0) put('castle', x, 13, z, 'stone_bricks')
  }
}

function tree({ x, z, size }: { x: number; z: number; size: number }) {
  const top = ground.get(`${x},${z}`)
  if (top === undefined) return
  const height = 4 + size
  for (let y = 1; y <= height; y++) put('nature', x, top + y, z, 'cherry_log')
  for (const [dx, dy, dz, r] of [[0, height, 0, size], [size - 1, height - 1, 1, size - 1], [-size + 1, height - 1, -1, size - 1], [0, height + 1, size - 2, size - 1.5]] as const)
    for (let a = -size; a <= size; a++)
      for (let b = -size; b <= size; b++)
        for (let c = -size; c <= size; c++) {
          if (Math.hypot(a, b * 1.5, c) > r - hash(a + x, b, c + z) * 0.9) continue
          const at = [x + dx + a, top + dy + b, z + dz + c] as const
          if (!has(...at)) put('nature', ...at, 'cherry_leaves[persistent=true]')
        }
}

function construct() {
island({ cx: 0, cy: 0, cz: 0, radius: 40, depth: 36, flat: true })
const islets = [
  { cx: 58, cy: -18, cz: -12, radius: 9, depth: 13 },
  { cx: -56, cy: -8, cz: 14, radius: 11, depth: 15 },
  { cx: -44, cy: -24, cz: -42, radius: 7, depth: 10 },
  { cx: 40, cy: -16, cz: 46, radius: 8, depth: 11 },
]
for (const islet of islets) island(islet)

wall({ x0: -15, z0: 8, x1: 15, z1: 8 })
wall({ x0: -15, z0: -22, x1: 15, z1: -22 })
wall({ x0: -15, z0: -22, x1: -15, z1: 8 })
wall({ x0: 15, z0: -22, x1: 15, z1: 8 })
for (const cx of [-15, 15]) for (const cz of [-22, 8]) tower({ cx, cz, from: 4, height: 17, radius: 4, roofHeight: 12 })
for (const cx of [-5, 5]) tower({ cx, cz: 9, from: 4, height: 13, radius: 2, roofHeight: 8 })
tower({ cx: 0, cz: -9, from: 4, height: 32, radius: 7, roofHeight: 21 })
tower({ cx: 8, cz: -12, from: 17, height: 23, radius: 3, roofHeight: 13 })
tower({ cx: -7, cz: -14, from: 12, height: 20, radius: 3, roofHeight: 11 })
for (let x = -2; x <= 2; x++)
  for (let y = 4; y < 10 - Math.abs(x); y++) for (let z = 7; z <= 10; z++) world.remove([x, y, z])
for (let x = -1; x <= 1; x++) for (let y = 4; y < 8 - Math.abs(x); y++) for (let z = -3; z <= -1; z++) world.remove([x, y, z])

for (let z = -1; z <= 40; z++)
  for (let x = -1; x <= 1; x++) {
    const top = ground.get(`${x},${z}`)
    if (top !== undefined) put('nature', x, top, z, path([x, 1, z]))
  }
for (const [x, z, size] of [[-10, 22, 5], [11, 25, 4], [-25, 6, 5], [27, -4, 4], [-22, -24, 4], [23, -25, 5], [-22, 20, 4], [-9, 0, 3], [9, 1, 3]] as const) tree({ x, z, size })
for (const islet of islets) tree({ x: islet.cx, z: islet.cz, size: 4 })

for (const [key, top] of ground) {
  const [x, z] = key.split(',').map(Number) as [number, number]
  if (has(x, top + 1, z) || world.get([x, top, z])?.state !== 'grass_block') continue
  const plant = plants([x, 9, z])
  if (plant) put('nature', x, top + 1, z, plant)
}
for (const z of [13, 19, 25, 31])
  for (const x of [-3, 3]) {
    const top = ground.get(`${x},${z}`)
    if (top === undefined) continue
    put('light', x, top + 1, z, 'cobblestone_wall')
    put('light', x, top + 2, z, 'dark_oak_fence')
    put('light', x, top + 3, z, 'lantern')
  }

for (let x = 18; x <= 50; x++)
  for (let z = 15; z <= 17; z++) {
    if (!ground.has(`${x},${z}`)) continue
    for (let y = 2; y <= 14; y++) if (world.get([x, y, z])?.stage !== 'castle') world.remove([x, y, z])
    put('rock', x, 0, z, 'stone')
    put('water', x, 1, z, 'water')
  }

}

/** A castle on a floating island. It builds itself, then the camera sees the sunset and flies to the gate. */
export default defineBuild({
  stages,
  size: [1440, 2560],
  origin: [0, 150, 0],
  build(given) {
    world = given
    ground.clear()
    construct()
  },
  shots: [
    {
      name: 'build',
      seconds: 7,
      time: [1000, 12100],
      reveal: [
        { at: 0, stage: 'rock', share: 0.3 },
        { at: 0.24, stage: 'water' },
        { at: 0.68, stage: 'castle' },
        { at: 0.84, stage: 'nature' },
        { at: 0.92, stage: 'light' },
      ],
      camera: orbit({ angle: [36, 360], radius: [88, 104], height: [6, 34], look: [[0, -6, -2], [0, 16, -2]], smooth: false }),
    },
    {
      name: 'sunset',
      seconds: 3,
      time: [12050, 12500],
      camera: orbit({ angle: [-5, 29], radius: 72, height: [4, 16], look: [[0, 20, -4], [0, 24, -4]] }),
    },
    {
      name: 'gate',
      seconds: 4,
      time: [12150, 12550],
      camera: (raw) => {
        const t = ease(raw)
        return {
          eye: [mix(46, 0, t ** 0.7), mix(16, 7.5, t), mix(58, 25, t)],
          look: [0, mix(18, 21, t), -9],
        }
      },
    },
  ],
})

