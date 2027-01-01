import type { Camera, Point, Range } from './build'

export const mix = (from: number, to: number, t: number) => from + (to - from) * t
/** Starts and stops softly. */
export const ease = (t: number) => t * t * (3 - 2 * t)
export const along = (range: Range, t: number) =>
  typeof range === 'number' ? range : mix(range[0], range[1], t)

/** One point for the whole shot, or a point at its start and at its end. */
export type PointRange = Point | readonly [start: Point, end: Point]

function pointAlong(range: PointRange, t: number): Point {
  if (typeof range[0] === 'number') return range as Point
  const [from, to] = range as readonly [Point, Point]
  return [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)]
}

/** Circles around a point. Angle 0 is the east, 90 the south, 180 the west and 270 the north. */
export function orbit({
  around = [0, 0, 0],
  angle,
  radius,
  height,
  look,
  smooth = true,
}: {
  around?: Point
  angle: Range
  radius: Range
  height: Range
  look: PointRange
  smooth?: boolean
}): Camera {
  return (raw) => {
    const t = smooth ? ease(raw) : raw
    const turn = (along(angle, t) * Math.PI) / 180
    const far = along(radius, t)
    return {
      eye: [
        around[0] + Math.cos(turn) * far,
        around[1] + along(height, t),
        around[2] + Math.sin(turn) * far,
      ],
      look: pointAlong(look, t),
    }
  }
}

/** Flies in a straight line. */
export function fly({
  eye,
  look,
  smooth = true,
}: {
  eye: PointRange
  look: PointRange
  smooth?: boolean
}): Camera {
  return (raw) => {
    const t = smooth ? ease(raw) : raw
    return { eye: pointAlong(eye, t), look: pointAlong(look, t) }
  }
}
