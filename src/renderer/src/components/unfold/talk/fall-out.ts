import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { layer } from '../flight'

const FALL_MS = 520
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

const at = ({ left, top }: DOMRect): string => `translate(${left}px, ${top}px)`

/** A new piece comes out of the words it was cut from. */
export function fallOut(words: Element | null, card: HTMLElement): void {
  if (!words || readPrefersReducedMotion() || document.hidden) {
    return
  }
  const from = words.getBoundingClientRect()
  const to = card.getBoundingClientRect()
  const cloned = card.cloneNode(true)
  if (!(cloned instanceof HTMLElement)) {
    return
  }
  // The copy is only a picture: nothing may find the card twice.
  cloned.removeAttribute('data-piece')
  const copy = layer(cloned)
  copy.style.width = `${to.width}px`
  copy.style.transformOrigin = 'top left'
  card.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FALL_MS - 40 })
  const fall = copy.animate(
    [
      { transform: `${at(from)} scale(0.94)`, opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: at(to), opacity: 1 }
    ],
    { duration: FALL_MS, easing: EASING }
  )
  void fall.finished.catch(() => undefined).then(() => copy.remove())
}
