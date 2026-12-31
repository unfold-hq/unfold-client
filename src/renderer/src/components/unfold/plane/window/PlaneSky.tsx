import { useEffect, useRef } from 'react'
import { Send } from 'lucide-react'
import type { PlaneFlight, PlanePoint } from '#shared/unfold/plane'
import { headingOf, prefersStill } from './plane-host'

const HALF_PLANE_PX = 17
const STEPS = 24

/** A rope hangs through, and more so the longer it is. */
function hanging({ from, to }: PlaneFlight): { path: string; middle: PlanePoint } {
  const sag = Math.min(90, Math.hypot(from.x - to.x, from.y - to.y) * 0.18)
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + sag }
  return { path: `M${from.x} ${from.y} Q${middle.x} ${middle.y} ${to.x} ${to.y}`, middle }
}

async function fly(plane: HTMLElement, { from, to }: PlaneFlight): Promise<void> {
  if (prefersStill()) {
    return
  }
  const distance = Math.hypot(to.x - from.x, to.y - from.y)
  const lift = Math.min(150, 40 + distance / 5)
  const at = (part: number): PlanePoint => ({
    x: from.x + (to.x - from.x) * part,
    y: from.y + (to.y - from.y) * part - lift * 4 * part * (1 - part)
  })
  const frames = Array.from({ length: STEPS + 1 }, (_, step) => {
    const part = step / STEPS
    const here = at(part)
    const next = at(Math.min(1, part + 0.01))
    const last = at(Math.max(0, part - 0.01))
    return {
      transform: `translate(${here.x - HALF_PLANE_PX}px, ${here.y - HALF_PLANE_PX}px) rotate(${headingOf(next.x - last.x, next.y - last.y)}deg) scale(${1 - 0.3 * part})`,
      opacity: 1
    }
  })
  const flight = plane.animate(frames, {
    duration: 460 + Math.min(420, distance / 2),
    easing: 'cubic-bezier(0.45, 0, 0.2, 1)'
  })
  await flight.finished.catch(() => undefined)
}

/** Covers the screen while the plane is on its way: the rope it hangs on, and its flight back. */
export function PlaneSky(): React.JSX.Element {
  const ropes = useRef<SVGGElement>(null)
  const plane = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    // Drawn without React, because it follows the pointer.
    const stopRope = window.planeHost.onRope((rope) => {
      const shown = rope ? '1' : '0'
      ropes.current?.setAttribute('opacity', shown)
      if (!plane.current) {
        return
      }
      plane.current.style.opacity = shown
      if (rope) {
        const { path, middle } = hanging(rope)
        for (const line of ropes.current?.children ?? []) {
          line.setAttribute('d', path)
        }
        const { to } = rope
        plane.current.style.transform = `translate(${to.x - HALF_PLANE_PX}px, ${to.y - HALF_PLANE_PX}px) rotate(${headingOf(to.x - middle.x, to.y - middle.y)}deg)`
      }
    })
    const stopFlights = window.planeHost.onFly((flight) => {
      const { current } = plane
      if (current) {
        void fly(current, flight).then(() => window.planeHost.landed())
      }
    })
    return () => {
      stopRope()
      stopFlights()
    }
  }, [])
  return (
    <>
      <svg data-plane-ropes="" aria-hidden="true">
        <g ref={ropes} opacity="0">
          <path data-plane-rope="light" />
          <path data-plane-rope="dark" />
        </g>
      </svg>
      <span ref={plane} data-plane-kite="" aria-hidden="true">
        <Send size={34} strokeWidth={1.5} />
      </span>
    </>
  )
}
