import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { BrowserGrabRect } from '#shared/browser/element-grab/browser-grab-types'
import type { PageSpot, SpotPlace } from '#shared/unfold/pointing'
import { mapGuestRectToContainer } from '@/components/browser-pane/describe-page/browser-annotation-geometry'

const EDGE_PX = 12
const GAP_PX = 10
/** The picker keeps its label at what was pressed: this leaves that readable. */
export const PAST_LABEL_PX = 36
const AGAIN_MS = 300

type Drawn = { getBoundingClientRect: () => DOMRect }

/** The page as it is drawn: what lies over it, and the surface that shows it. */
export type PageOnScreen = {
  containerRef: RefObject<HTMLElement | null>
  surfaceRef: RefObject<Drawn | null>
}

function put(
  card: HTMLElement,
  box: HTMLElement,
  { x, y, width, height }: BrowserGrabRect,
  gap: number
): void {
  const { clientWidth, clientHeight } = box
  const { offsetWidth, offsetHeight } = card
  const below = y + height + gap
  const above = y - gap - offsetHeight
  const top = below + offsetHeight + EDGE_PX <= clientHeight || above < EDGE_PX ? below : above
  const left = width < offsetWidth / 3 ? x + width / 2 - offsetWidth / 2 : x
  const inside = (at: number, size: number, room: number): number =>
    Math.max(EDGE_PX, Math.min(at, room - size - EDGE_PX))
  card.style.left = `${inside(left, offsetWidth, clientWidth)}px`
  card.style.top = `${inside(top, offsetHeight, clientHeight)}px`
}

/** Tells where an element of a page stands whenever that changes, until it is stopped. */
function followSpot(
  spot: Pick<PageSpot, 'browserPageId' | 'selector' | 'index'>,
  onPlace: (place: SpotPlace) => void
): () => void {
  let live = true
  let again: ReturnType<typeof setTimeout> | undefined
  const follow = async (from: SpotPlace | null): Promise<void> => {
    const now = await window.api.unfold?.followSpot({ ...spot, from }).catch(() => null)
    if (!live) {
      return
    }
    if (now) {
      onPlace(now)
      void follow(now)
    } else {
      again = setTimeout(() => void follow(null), AGAIN_MS)
    }
  }
  void follow(null)
  return () => {
    live = false
    clearTimeout(again)
  }
}

/** Keeps a card at an element of the page while that scrolls, grows or moves. */
export function useAtElement(
  card: RefObject<HTMLElement | null>,
  { containerRef, surfaceRef }: PageOnScreen,
  spot: PageSpot | null,
  first: SpotPlace | null,
  gap = GAP_PX
): void {
  const place = useRef(first)
  const draw = (): void => {
    const box = containerRef.current
    if (card.current && box && place.current) {
      const { viewportWidth, ...rect } = place.current
      put(
        card.current,
        box,
        mapGuestRectToContainer(
          rect,
          box.getBoundingClientRect(),
          surfaceRef.current?.getBoundingClientRect(),
          viewportWidth
        ),
        gap
      )
    }
  }
  const drawNow = useRef(draw)
  useLayoutEffect(() => {
    drawNow.current = draw
    draw()
  })
  const { browserPageId = '', selector = '', index = 0 } = spot ?? {}
  useEffect(() => {
    if (!selector) {
      return
    }
    return followSpot({ browserPageId, selector, index }, (now) => {
      place.current = now
      drawNow.current()
    })
  }, [browserPageId, selector, index])
}
