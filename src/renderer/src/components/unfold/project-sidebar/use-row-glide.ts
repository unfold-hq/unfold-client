import { useLayoutEffect, useRef, type RefObject } from 'react'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'

const GLIDE = { duration: 140, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' } as const
const ROW = '[data-glide-key]'

/** Rows that change place slide there, and new ones rise in, whenever `order` changes. */
export function useRowGlide(container: RefObject<HTMLElement | null>, order: string): void {
  const before = useRef<ReadonlyMap<string, number>>(new Map())
  useLayoutEffect(() => {
    const root = container.current
    if (!root || readPrefersReducedMotion() || document.hidden) {
      before.current = new Map()
      return
    }
    const rows = [...root.querySelectorAll<HTMLElement>(ROW)]
    if (rows.length > 200) {
      before.current = new Map()
      return
    }
    const origin = root.getBoundingClientRect().top - root.scrollTop
    const after = new Map(
      rows.map((row) => [row.dataset.glideKey ?? '', row.getBoundingClientRect().top - origin])
    )
    const previous = before.current
    before.current = after
    if (previous.size === 0) {
      return
    }
    const animations: Animation[] = []
    for (const row of rows) {
      const key = row.dataset.glideKey ?? ''
      const from = previous.get(key)
      const to = after.get(key) ?? 0
      if (from === undefined) {
        animations.push(
          row.animate([{ opacity: 0.6, transform: 'translateY(6px)' }, { opacity: 1 }], GLIDE)
        )
      } else if (Math.abs(from - to) > 1) {
        animations.push(
          row.animate([{ transform: `translateY(${from - to}px)` }, { transform: 'none' }], GLIDE)
        )
      }
    }
    return () => {
      for (const animation of animations) {
        animation.cancel()
      }
    }
  }, [container, order])
}
