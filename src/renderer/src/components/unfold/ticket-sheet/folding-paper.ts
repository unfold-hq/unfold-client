import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { flyPlane, PLANE } from '../flight'

const PANELS = 3
const PANEL_PX = 128
const SETTLE = 'cubic-bezier(0.22, 0.8, 0.26, 1)'
const TURN = 'cubic-bezier(0.5, 0, 0.2, 1)'
/** Six points each, so that the letter bends into the plane instead of jumping. */
const LETTER = 'polygon(0% 0%, 50% 0%, 100% 0%, 100% 100%, 50% 100%, 0% 100%)'
const CORNERS = 'polygon(0% 0%, 62% 0%, 100% 50%, 100% 50%, 62% 100%, 0% 100%)'
const DART = 'polygon(0% 6%, 50% 28%, 100% 50%, 100% 50%, 50% 72%, 0% 94%)'

export type Paper = {
  says: (words: string) => void
  /** Once it is folded, the plane leaves for where the work goes on. The chat stays covered. */
  flyTo: (to: () => Element | null) => Promise<void>
  /** Shows what is under it again. */
  uncover: () => Promise<void>
}

const element = (className: string, text = ''): HTMLElement => {
  const made = document.createElement('div')
  made.className = className
  made.textContent = text
  return made
}

const ended = (animation: Animation): Promise<unknown> => animation.finished.catch(() => undefined)

function sheetOf(title: string, lines: readonly string[]): HTMLElement {
  const sheet = element('flex flex-col gap-2 overflow-hidden px-6 py-5 text-xs text-foreground')
  sheet.style.height = `${PANELS * PANEL_PX}px`
  sheet.append(element('text-base font-semibold leading-snug', title))
  for (const line of lines) {
    sheet.append(element('leading-relaxed text-muted-foreground', line))
  }
  return sheet
}

/** One third of the sheet, which turns over the middle one and then shows its empty back. */
function panelOf(sheet: HTMLElement, index: number): HTMLElement {
  const panel = element('absolute inset-x-0')
  panel.style.cssText = `top:${index * PANEL_PX}px;height:${PANEL_PX}px;transform-style:preserve-3d;transform-origin:${index === 0 ? 'bottom' : 'top'};z-index:${index === 1 ? 0 : index === 2 ? 1 : 2}`
  const face = 'absolute inset-0 overflow-hidden border-x border-border bg-card'
  const front = element(
    `${face} ${index === 0 ? 'rounded-t-lg border-t' : ''} ${index === PANELS - 1 ? 'rounded-b-lg border-b' : ''}`
  )
  const copy = sheet.cloneNode(true)
  if (copy instanceof HTMLElement) {
    copy.style.marginTop = `${-index * PANEL_PX}px`
    front.append(copy)
  }
  front.style.backfaceVisibility = 'hidden'
  const back = element(`${face} border-y`)
  back.style.cssText = 'backface-visibility:hidden;transform:rotateX(180deg)'
  panel.append(front, back)
  return panel
}

async function fold(stage: HTMLElement, title: string, lines: readonly string[]): Promise<void> {
  const paper = element('relative w-full max-w-[380px] shrink-0')
  paper.style.cssText = `height:${PANELS * PANEL_PX}px;transform-style:preserve-3d`
  const sheet = sheetOf(title, lines)
  const [top, middle, bottom] = [0, 1, 2].map((index) => panelOf(sheet, index))
  paper.append(middle, bottom, top)
  stage.append(paper)
  await ended(
    paper.animate(
      [
        { transform: 'scale(1.12)', opacity: 0 },
        { transform: 'none', opacity: 1 }
      ],
      { duration: 320, easing: SETTLE }
    )
  )
  const turn = (panel: HTMLElement, degrees: number, delay: number): Promise<unknown> =>
    ended(
      panel.animate([{ transform: 'rotateX(0deg)' }, { transform: `rotateX(${degrees}deg)` }], {
        duration: 460,
        delay,
        easing: TURN,
        fill: 'forwards'
      })
    )
  await Promise.all([turn(bottom, 179, 420), turn(top, -178, 700)])
  const letter = element('absolute inset-x-0 border-y border-border bg-card')
  letter.style.cssText = `top:${PANEL_PX}px;height:${PANEL_PX}px`
  paper.replaceChildren(letter)
  await ended(
    letter.animate(
      [
        { clipPath: LETTER, transform: 'rotate(0deg) scale(1, 1)' },
        { clipPath: CORNERS, transform: 'rotate(0deg) scale(0.8, 0.95)', offset: 0.42 },
        {
          clipPath: DART,
          transform: 'rotate(-14deg) scale(0.3, 0.45)',
          backgroundColor: 'var(--muted-foreground)',
          offset: 0.78
        },
        {
          clipPath: DART,
          transform: 'rotate(-45deg) scale(0.06, 0.13)',
          backgroundColor: 'var(--foreground)'
        }
      ],
      { duration: 640, easing: TURN, fill: 'forwards' }
    )
  )
  paper.remove()
}

/** Lays a sheet with the ticket over the chat and folds it into Unfold's plane, which waits there until the work can leave. */
export function foldPaper(over: Element, title: string, lines: readonly string[]): Paper {
  const box = over.getBoundingClientRect()
  const layer = element(
    'fixed z-40 flex flex-col items-center justify-center gap-4 overflow-hidden bg-chat-pane px-6'
  )
  layer.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;perspective:1500px`
  const status = element('min-h-4 text-xs text-muted-foreground')
  status.setAttribute('role', 'status')
  const plane = element('flex size-6 items-center justify-center text-foreground')
  plane.innerHTML = PLANE
  document.body.append(layer)
  const still = readPrefersReducedMotion()
  if (!still) {
    layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
  }
  let gone = false
  const folded = (still ? Promise.resolve() : fold(layer, title, lines)).then(() => {
    if (gone) {
      return
    }
    layer.replaceChildren(plane, status)
    if (!still) {
      plane.animate(
        [
          { transform: 'translateY(0)' },
          { transform: 'translateY(-5px)' },
          { transform: 'translateY(0)' }
        ],
        { duration: 1800, iterations: Infinity, easing: 'ease-in-out' }
      )
    }
  })
  const uncover = async (): Promise<void> => {
    gone = true
    if (!still) {
      await ended(layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }))
    }
    layer.remove()
  }
  return {
    says: (words) => {
      status.textContent = words
    },
    flyTo: async (to) => {
      await folded
      status.textContent = ''
      const flight = flyPlane(plane, to())
      plane.style.visibility = 'hidden'
      await flight
    },
    uncover
  }
}
