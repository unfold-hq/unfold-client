import { useLayoutEffect, useRef, type RefObject } from 'react'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'

const GLIDE = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' } as const
const ROW = '[data-glide-key]'

/** Rows that change place slide there, and new ones rise in, whenever `order` changes. */
export function useRowGlide(container: RefObject<HTMLElement | null>, order: string): void {
  const before = useRef<ReadonlyMap<string, number>>(new Map())
  useLayoutEffect(() => {
    const root = container.current
    if (!root) {
      return
    }
    const origin = root.getBoundingClientRect().top - root.scrollTop
    const rows = [...root.querySelectorAll<HTMLElement>(ROW)]
    const after = new Map(
      rows.map((row) => [row.dataset.glideKey ?? '', row.getBoundingClientRect().top - origin])
    )
    const previous = before.current
    before.current = after
    if (previous.size === 0 || readPrefersReducedMotion()) {
      return
    }
    for (const row of rows) {
      const key = row.dataset.glideKey ?? ''
      const from = previous.get(key)
      const to = after.get(key) ?? 0
      if (from === undefined) {
        row.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1 }], GLIDE)
      } else if (Math.abs(from - to) > 1) {
        row.animate([{ transform: `translateY(${from - to}px)` }, { transform: 'none' }], GLIDE)
      }
    }
  }, [container, order])
}
