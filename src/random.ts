import type { Point } from './build'

/** The same position always gives the same number from 0 to 1, so a world looks the same in each run. */
export function hash(x: number, y = 0, z = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth hills from 0 to 1. Divide x and z to make them wider, and change the seed for other hills. */
export function noise(x: number, z: number, seed = 0) {
  const x0 = Math.floor(x)
  const z0 = Math.floor(z)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const u = ease(x - x0)
  const v = ease(z - z0)
  const top = hash(x0, z0, seed) * (1 - u) + hash(x0 + 1, z0, seed) * u
  const low = hash(x0, z0 + 1, seed) * (1 - u) + hash(x0 + 1, z0 + 1, seed) * u
  return top * (1 - v) + low * v
}

/** Mixes blocks by their share, so a wall does not look flat: `blend({ stone: 7, andesite: 3 })`. */
export function blend(shares: Record<string, number>) {
  const list = Object.entries(shares)
  const total = list.reduce((sum, [, share]) => sum + share, 0)
  const last = list.at(-1)
  if (!last) throw new Error('blend needs at least one block')
  return ([x, y, z]: Point) => {
    let left = hash(x, y, z) * total
    for (const [state, share] of list) {
      left -= share
      if (left < 0) return state
    }
    return last[0]
  }
}
