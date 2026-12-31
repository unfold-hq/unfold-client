import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import type { PlaneNews } from '#shared/unfold/plane'
import { prefersStill, usePresentation } from './plane-host'

/** How far the pointer goes before a press is a pull. */
const PULLED_PX = 6

/** Slides in from its edge once the app is out of the way. */
function arrive(dock: HTMLElement | null, side: 'left' | 'right'): void {
  if (!prefersStill()) {
    dock?.animate(
      [{ transform: `translateX(${side === 'left' ? '-' : ''}100%)` }, { transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' }
    )
  }
}

export function PlaneDock(): React.JSX.Element | null {
  const presentation = usePresentation()
  const dock = useRef<HTMLDivElement>(null)
  const pressedAt = useRef<{ x: number; y: number } | null>(null)
  const [pulled, setPulled] = useState(false)
  const [open, setOpen] = useState(false)
  const [away, setAway] = useState(false)
  const [lastNews, setLastNews] = useState<PlaneNews | null>(null)
  const side = presentation?.spot?.side ?? 'right'
  useEffect(() => window.planeHost.onArrive(() => arrive(dock.current, side)), [side])
  useEffect(() => window.planeHost.onUnfold(setOpen), [])
  useEffect(() => window.planeHost.onAway(setAway), [])
  if (!presentation) {
    return null
  }
  const { news, words } = presentation
  if (news && news.key !== lastNews?.key) {
    setLastNews(news)
  }
  // Words that already went stay readable while the dock folds.
  const told = news ?? lastNews
  const letGo = (): void => {
    pressedAt.current = null
    if (pulled) {
      setPulled(false)
      void window.planeHost.letGo()
    }
  }
  return (
    <div
      ref={dock}
      data-plane-dock={side}
      data-plane-news={open ? '' : undefined}
      data-plane-pulled={pulled ? '' : undefined}
      data-plane-away={away ? '' : undefined}
      onContextMenu={(event) => {
        event.preventDefault()
        void window.planeHost.openMenu()
      }}
    >
      <button
        type="button"
        data-plane-grip=""
        aria-label={words.pull}
        title={words.pull}
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId)
            pressedAt.current = { x: event.screenX, y: event.screenY }
          }
        }}
        onPointerMove={(event) => {
          const from = pressedAt.current
          if (pulled) {
            void window.planeHost.drag()
          } else if (
            from &&
            Math.hypot(event.screenX - from.x, event.screenY - from.y) > PULLED_PX
          ) {
            setPulled(true)
            void window.planeHost.pull()
          }
        }}
        onPointerUp={() => {
          if (pressedAt.current && !pulled) {
            void window.planeHost.press()
          }
          letGo()
        }}
        onPointerCancel={letGo}
      >
        <Send size={22} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        data-plane-told=""
        tabIndex={open ? 0 : -1}
        onClick={() => news && void window.planeHost.look(news.key)}
      >
        <strong>{told?.title}</strong>
        <span>{told?.text}</span>
      </button>
    </div>
  )
}
