type Point = readonly [x: number, y: number]
type Curve = readonly [from: Point, a: Point, b: Point, to: Point]

/** Where a plane is: `idle` and `chosen` wait for a person, the others are on their own. */
export type FlightKind = 'idle' | 'chosen' | 'flying' | 'landing' | 'landed' | 'round'

export type Glide = {
  /** Down to the runway and along it. */
  down: string
  /** Along the runway without touching it, and up again. */
  round: string
  /** The height of the runway, and where it begins. */
  runway: { y: number; from: number; to: number }
  /** How far along its path a plane is, in pixels, as the `index`th of the `of` that share that part. */
  at: (kind: FlightKind, index: number, of: number) => number
}

const STEPS = 32
const GAP_PX = 88
const PARKED_PX = 28
const ROUND_PX = 40
const BEFORE_RUNWAY_PX = 34
/** The path is almost level there, so the words of two planes need more room. */
const BEHIND_FIRST_PX = 44

const at = ([from, a, b, to]: Curve, part: number): Point => {
  const rest = 1 - part
  const mix = (axis: 0 | 1): number =>
    rest ** 3 * from[axis] +
    3 * rest ** 2 * part * a[axis] +
    3 * rest * part ** 2 * b[axis] +
    part ** 3 * to[axis]
  return [mix(0), mix(1)]
}

function lengthOf(curve: Curve): number {
  let length = 0
  let last = curve[0]
  for (let step = 1; step <= STEPS; step += 1) {
    const next = at(curve, step / STEPS)
    length += Math.hypot(next[0] - last[0], next[1] - last[1])
    last = next
  }
  return length
}

const drawn = ([[x, y], ...first]: Curve, [, ...second]: Curve): string =>
  `M${x} ${y} C${first.flat().join(' ')} C${second.flat().join(' ')}`

/** The ways through a sky of this size. Both are drawn alike, so that a plane can swing from one to the other. */
export function glideFor(width: number, height: number): Glide {
  const point = (x: number, y: number): Point => [Math.round(width * x), Math.round(height * y)]
  const start = point(0.03, 0.12)
  const touch = point(0.66, 0.82)
  const end = point(0.975, 0.82)
  const approach: Curve = [start, point(0.24, 0.3), point(0.44, 0.82), touch]
  const runway: Curve = [touch, point(0.76, 0.82), point(0.87, 0.82), end]
  const pull = point(0.62, 0.68)
  const over: Curve = [start, point(0.24, 0.3), point(0.44, 0.74), pull]
  const up: Curve = [pull, point(0.76, 0.63), point(0.86, 0.5), point(0.93, 0.22)]
  const toTouch = lengthOf(approach)
  const down = toTouch + lengthOf(runway)
  const round = lengthOf(over) + lengthOf(up)
  return {
    down: drawn(approach, runway),
    round: drawn(over, up),
    runway: { y: touch[1], from: touch[0], to: end[0] },
    at: (kind, index, of) => {
      if (kind === 'landed') {
        return Math.max(toTouch + BEFORE_RUNWAY_PX, down - 12 - index * PARKED_PX)
      }
      if (kind === 'round') {
        return round - index * ROUND_PX
      }
      if (kind === 'landing') {
        return toTouch + 16
      }
      const first = toTouch - BEFORE_RUNWAY_PX
      const second = first - BEHIND_FIRST_PX
      return index === 0 ? first : second - index * Math.min(GAP_PX, second / Math.max(1, of))
    }
  }
}
