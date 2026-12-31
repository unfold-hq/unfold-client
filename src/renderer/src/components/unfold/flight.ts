import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'

export const PLANE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>'
const EASING = 'cubic-bezier(0.45, 0, 0.2, 1)'
const STEPS = 14

type Point = { x: number; y: number }

const middleOf = (element: Element): Point => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

export function layer(content: HTMLElement): HTMLElement {
  content.setAttribute('aria-hidden', 'true')
  content.style.cssText = 'position:fixed;left:0;top:0;z-index:60;pointer-events:none;'
  document.body.append(content)
  return content
}

/** Unfold's plane flies in an arc from what was pressed to where the work went. */
export async function flyPlane(from: Element | null, to: Element | null): Promise<void> {
  if (!from || !to || readPrefersReducedMotion()) {
    return
  }
  const start = middleOf(from)
  const end = middleOf(to)
  const distance = Math.hypot(end.x - start.x, end.y - start.y)
  const lift = Math.min(90, 24 + distance / 5)
  const at = (part: number): Point => ({
    x: start.x + (end.x - start.x) * part,
    y: start.y + (end.y - start.y) * part - lift * 4 * part * (1 - part)
  })
  const plane = layer(document.createElement('span'))
  plane.className = 'text-foreground'
  plane.innerHTML = PLANE
  const frames = Array.from({ length: STEPS + 1 }, (_, index) => {
    const part = index / STEPS
    const here = at(part)
    const next = at(Math.min(1, part + 0.01))
    const last = at(Math.max(0, part - 0.01))
    const heading = (Math.atan2(next.y - last.y, next.x - last.x) * 180) / Math.PI + 45
    return {
      transform: `translate(${here.x - 8}px, ${here.y - 8}px) rotate(${heading}deg) scale(${1.15 - 0.4 * part})`,
      opacity: part < 0.05 || part > 0.95 ? 0.4 : 1
    }
  })
  const flight = plane.animate(frames, {
    duration: 380 + Math.min(420, distance / 2),
    easing: EASING
  })
  await flight.finished.catch(() => undefined)
  plane.remove()
}

/** A row leaves for where it goes on: a copy of it shrinks into `to`. */
export async function flyRow(row: Element | null, to: Element | null): Promise<void> {
  if (!row || !to || readPrefersReducedMotion()) {
    return
  }
  const from = row.getBoundingClientRect()
  const end = to.getBoundingClientRect()
  const copy = layer(document.createElement('div'))
  copy.className =
    'truncate rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-floating'
  copy.style.width = `${from.width}px`
  copy.textContent = row.textContent
  const flight = copy.animate(
    [
      { transform: `translate(${from.left}px, ${from.top}px)`, opacity: 1 },
      { opacity: 1, offset: 0.8 },
      {
        transform: `translate(${end.left}px, ${end.top}px) scale(${Math.min(1, end.width / from.width)})`,
        opacity: 0
      }
    ],
    { duration: 520, easing: EASING }
  )
  copy.style.transformOrigin = 'top left'
  await flight.finished.catch(() => undefined)
  copy.remove()
}
