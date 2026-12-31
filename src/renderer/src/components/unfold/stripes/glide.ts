import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'

const EASING = 'cubic-bezier(0.22, 0.8, 0.26, 1)'
const GLIDE_MS = 280
const FADE_MS = 160
/** A jump past everything on screen has no row in common, so it only hints at its direction. */
const HINT_PX = 72
const KEY = 'data-native-chat-row-key'

type Seen = { row: HTMLElement; box: DOMRect }

/** Where each row on screen stands, by its key. */
export type Standing = ReadonlyMap<string, Seen>

export function standingRows(scroller: HTMLElement): Standing {
  const view = scroller.getBoundingClientRect()
  const seen = new Map<string, Seen>()
  scroller.querySelectorAll<HTMLElement>(`[${KEY}]`).forEach((row) => {
    const box = row.getBoundingClientRect()
    if (box.bottom > view.top && box.top < view.bottom) {
      seen.set(row.getAttribute(KEY) ?? '', { row, box })
    }
  })
  return seen
}

/** Copies of the rows that folded away slide along with the others and fade. */
function slideOut(scroller: HTMLElement, gone: readonly Seen[], by: number): void {
  const place = scroller.parentElement
  place?.querySelector('[data-folded-rows]')?.remove()
  if (!place || gone.length === 0) {
    return
  }
  const view = scroller.getBoundingClientRect()
  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.dataset.foldedRows = ''
  layer.className = 'pointer-events-none absolute inset-0 overflow-hidden'
  const moving = document.createElement('div')
  moving.append(
    ...gone.map(({ row, box }) => {
      const copy = document.createElement('div')
      copy.style.cssText = `position:absolute;left:${box.left - view.left}px;top:${box.top - view.top}px;width:${box.width}px`
      copy.append(...[...row.childNodes].map((node) => node.cloneNode(true)))
      return copy
    })
  )
  layer.append(moving)
  place.append(layer)
  moving.animate([{ opacity: 0.7 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })
  const leave = moving.animate([{ transform: 'none' }, { transform: `translateY(${by}px)` }], {
    duration: GLIDE_MS,
    easing: EASING,
    fill: 'forwards'
  })
  const done = (): void => layer.remove()
  leave.finished.then(done, done)
}

/** Moves the rows that stay from where they stood to where they stand now, and the folded ones out of sight. */
export function glide(scroller: HTMLElement, column: HTMLElement, before: Standing): void {
  if (readPrefersReducedMotion()) {
    return
  }
  const now = standingRows(scroller)
  const inPlace = (key: string): boolean =>
    scroller.querySelector(`[${KEY}="${CSS.escape(key)}"]`) !== null
  const gone = [...before].filter(([key]) => !inPlace(key)).map(([, seen]) => seen)
  const same = [...now].findLast(([key]) => before.has(key))
  const stood = same && before.get(same[0])
  const from = stood ? stood.box.top - same[1].box.top : gone.length > 0 ? -HINT_PX : HINT_PX
  slideOut(scroller, gone, Math.max(HINT_PX, -from))
  if (Math.abs(from) < 1) {
    return
  }
  // Moved down, the rows would lengthen the scroller and it would follow them to its new end.
  const clip = column.parentElement
  clip?.style.setProperty('overflow-y', 'clip')
  const move = column.animate(
    [
      { transform: `translateY(${from}px)`, opacity: stood ? 1 : 0.4 },
      { transform: 'none', opacity: 1 }
    ],
    { duration: GLIDE_MS, easing: EASING, id: 'unfold-glide' }
  )
  const done = (): void => {
    if (
      !column
        .getAnimations()
        .some(({ id, playState }) => id === 'unfold-glide' && playState === 'running')
    ) {
      clip?.style.removeProperty('overflow-y')
    }
  }
  move.finished.then(done, done)
}
