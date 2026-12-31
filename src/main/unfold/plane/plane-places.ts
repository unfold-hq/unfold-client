import type { Display, Point, Rectangle } from 'electron'
import { PLANE_CARD, PLANE_DOCK, type PlaneSpot } from '#shared/unfold/plane'

type Shown = Pick<Display, 'bounds' | 'workArea'>

/** Letting go this close to a side of the screen docks the plane there. */
const EDGE_PX = 36
const FIRST_SPOT = { side: 'right', down: 0.56 } as const
const BESIDE_POINTER = { x: 26, y: 18 }
/** What of the screen goes along: enough around the place to know where it is. */
const AROUND = { width: 960, height: 540 }

const within = (value: number, start: number, room: number): number =>
  Math.round(Math.min(Math.max(value, start), start + Math.max(0, room)))

export function dockBounds(
  spot: PlaneSpot | null,
  { workArea }: Pick<Display, 'workArea'>,
  news: boolean
): Rectangle {
  const { side, down } = spot ?? FIRST_SPOT
  const width = news ? PLANE_DOCK.newsWidth : PLANE_DOCK.width
  const { height } = PLANE_DOCK
  return {
    x: side === 'left' ? workArea.x : workArea.x + workArea.width - width,
    y: within(
      workArea.y + workArea.height * down - height / 2,
      workArea.y,
      workArea.height - height
    ),
    width,
    height
  }
}

/** The side of the screen that a point is at, or null when it is on something. */
export function spotAt(
  point: Point,
  { id, workArea }: Pick<Display, 'id' | 'workArea'>
): PlaneSpot | null {
  const down = Math.min(1, Math.max(0, (point.y - workArea.y) / workArea.height))
  if (point.x < workArea.x + EDGE_PX) {
    return { side: 'left', down, display: id }
  }
  return point.x >= workArea.x + workArea.width - EDGE_PX
    ? { side: 'right', down, display: id }
    : null
}

/** Beside the place somebody points at, and never over it while there is room. `room` is see-through. */
export function cardBounds(
  at: Point,
  { workArea }: Pick<Display, 'workArea'>,
  height: number,
  room: number
): Rectangle {
  const { width } = PLANE_CARD
  const right = at.x + BESIDE_POINTER.x
  const left = at.x - BESIDE_POINTER.x - width
  const fitsRight = right + width <= workArea.x + workArea.width
  const x = fitsRight || left < workArea.x ? right : left
  return {
    x: within(x, workArea.x, workArea.width - width) - room,
    y: within(at.y + BESIDE_POINTER.y, workArea.y, workArea.height - height) - room,
    width: width + 2 * room,
    height: height + 2 * room
  }
}

/** The piece of the screen around a place, in the screen's own coordinates. */
export function pieceAround(at: Point, { bounds }: Shown): Rectangle {
  const width = Math.min(AROUND.width, bounds.width)
  const height = Math.min(AROUND.height, bounds.height)
  return {
    x: within(at.x - width / 2, bounds.x, bounds.width - width),
    y: within(at.y - height / 2, bounds.y, bounds.height - height),
    width,
    height
  }
}
