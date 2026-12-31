import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'

const LIT = { backgroundColor: 'var(--accent)', boxShadow: '0 0 0 6px var(--accent)' }

/** Lights an element up, for a while or until the answer is called. */
export function lightUp(element: Element, forMs?: number): () => void {
  if (forMs !== undefined && readPrefersReducedMotion()) {
    return () => undefined
  }
  const light =
    forMs === undefined
      ? element.animate([{}, { ...LIT, borderRadius: '4px' }], {
          duration: readPrefersReducedMotion() ? 0 : 160,
          fill: 'forwards',
          easing: 'ease-out'
        })
      : element.animate([{ backgroundColor: 'var(--accent)', opacity: 0.4 }, {}], {
          duration: forMs,
          easing: 'ease-out'
        })
  return () => light.cancel()
}
