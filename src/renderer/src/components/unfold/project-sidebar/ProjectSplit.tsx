import { useRef, useState, type ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'

const storageKey = 'unfold.projectListPercent'
const minimum = 10
const maximum = 70
const clamp = (value: number) => Math.round(Math.max(minimum, Math.min(maximum, value)))

export function ProjectSplit({
  projects,
  children,
  enabled
}: {
  projects: ReactNode
  children: ReactNode
  enabled: boolean
}) {
  const t = useTranslate()
  const pane = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; start: number; height: number } | null>(null)
  const [percent, setPercent] = useState(() => {
    const saved = Number(localStorage.getItem(storageKey))
    return saved >= minimum && saved <= maximum ? saved : null
  })
  const measure = () => {
    const node = pane.current!
    const height = Math.max(1, node.parentElement!.clientHeight)
    return { start: (100 * node.offsetHeight) / height, height }
  }
  const save = (next: number | null) => {
    setPercent(next)
    if (next === null) {
      localStorage.removeItem(storageKey)
    } else {
      localStorage.setItem(storageKey, String(next))
    }
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {projects && (
        <div
          ref={pane}
          className="flex min-h-0 shrink-0 flex-col"
          style={{
            maxHeight: enabled && percent !== null ? '70%' : '33%',
            height: enabled && percent !== null ? `${percent}%` : undefined
          }}
        >
          {projects}
        </div>
      )}
      {enabled && (
        <div
          role="separator"
          aria-orientation="horizontal"
          tabIndex={0}
          aria-label={t('unfold.resizeProjects', 'Resize projects and sessions')}
          aria-valuemin={minimum}
          aria-valuemax={maximum}
          aria-valuenow={percent ?? 33}
          className="group/split relative z-10 -my-1 flex h-2 shrink-0 cursor-row-resize touch-none items-center outline-none select-none"
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) {
              return
            }
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { y: event.clientY, ...measure() }
          }}
          onPointerMove={(event) => {
            const origin = drag.current
            if (origin && event.currentTarget.hasPointerCapture(event.pointerId)) {
              setPercent(clamp(origin.start + (100 * (event.clientY - origin.y)) / origin.height))
            }
          }}
          onLostPointerCapture={() => {
            drag.current = null
            save(percent)
          }}
          onDoubleClick={() => save(null)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
              return
            }
            event.preventDefault()
            save(clamp(measure().start + (event.key === 'ArrowUp' ? -5 : 5)))
          }}
        >
          <span className="pointer-events-none h-px flex-1 bg-worktree-sidebar-section-divider group-hover/split:bg-ring group-focus-visible/split:bg-ring" />
        </div>
      )}
      {children}
    </div>
  )
}
