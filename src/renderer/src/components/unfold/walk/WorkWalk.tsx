import { useEffect, useMemo, useRef, useState } from 'react'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { animateListFold } from '@/components/ui/list-fold-transition'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkLook } from '#shared/unfold/unfold-contract'
import { useWorkRevision } from '../connection/use-unfold'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { haltAt, keepWalk, useWalk, walkCommit, walkOf } from './walk-state'
import { markedLines, stopsOf, type WalkStop } from './walk-stops'
import { WalkDashes } from './WalkDashes'
import { WalkFoot } from './WalkFoot'
import { WalkHalt } from './WalkHalt'
import { WalkOverview } from './WalkOverview'
import '@/assets/unfold-walk.css'

const VIEW = '[data-walk]'
const KEY = 'data-walk-key'
/** How far a pinch goes before it counts. */
const PINCH = 30
const REST_AFTER_PINCH_MS = 500

/** A key that belongs to the walk, and not to words the person is typing. */
const isForWalk = ({ target }: KeyboardEvent | React.KeyboardEvent): boolean =>
  !(target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) ||
  target.value === ''

/** Goes to the next line, or from none to the first one that changed. */
function pickLine(id: string, { places }: WalkStop, by: number): void {
  const lines = places.flatMap(markedLines)
  const at = lines.findIndex(({ key }) => key === walkOf(id).line)
  const next = at === -1 ? lines.find(({ kind }) => kind !== 'around') : lines[at + by]
  if (next) {
    keepWalk(id, { line: next.key })
  }
}

/** Walks a person through a change before it goes in: all of it at once, then place by place, then the decision. */
export function WorkWalk({
  look,
  takesKeyboard
}: {
  look: WorkLook
  takesKeyboard: number
}): React.JSX.Element {
  const t = useTranslate()
  const { id } = look
  const {
    output: change,
    problem,
    again
  } = useUnfoldAnswer('work-change', { id }, useWorkRevision())
  const { near, at, seen, line } = useWalk(id)
  const stops = useMemo(() => (change ? stopsOf(change) : []), [change])
  const [forward, setForward] = useState(true)
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (line) {
      view.current?.querySelector('[data-walk-line="picked"]')?.scrollIntoView({ block: 'nearest' })
    }
  }, [line])
  const commit = change?.commit ?? ''
  useEffect(() => walkCommit(id, commit), [id, commit])
  const zoom = (act: () => void): void => animateListFold(view.current, act, VIEW, KEY)
  const stay = (): void => {
    const field = view.current?.querySelector('textarea') ?? view.current
    field?.focus({ preventScroll: true })
  }
  const out = (): void => {
    if (near) {
      zoom(() => keepWalk(id, { near: false }))
      stay()
    }
  }
  const go = (to: number): void => {
    const stop = stops[to]
    if (!stop) {
      if (to >= stops.length) {
        out()
      }
      return
    }
    setForward(to >= at)
    const act = (): void => haltAt(id, to, stop.id)
    if (near) {
      act()
    } else {
      zoom(act)
    }
    stay()
  }
  usePinch(view, (inwards, target) => {
    if (!inwards) {
      out()
    } else if (!near) {
      const file = target.closest(`[${KEY}]`)?.getAttribute(KEY)
      go(Math.max(0, file ? stops.findIndex((stop) => stop.file.path === file) : at))
    }
  })
  if (!change) {
    return problem ? (
      <p role="status" className="p-4 text-xs wrap-anywhere text-muted-foreground">
        {problem}
      </p>
    ) : (
      <DelayedLoadingStatus
        label={t('unfold.walk.reading', 'Reading the change')}
        className="m-4"
      />
    )
  }
  const stop = near ? stops[at] : undefined
  return (
    <div
      ref={view}
      tabIndex={-1}
      data-walk={stop ? 'near' : 'far'}
      className="flex min-h-0 flex-1 flex-col overflow-clip outline-none"
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
          return
        }
        const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
        const lines = { ArrowDown: 1, ArrowUp: -1 }[event.key]
        if (event.key === 'Escape' && near) {
          event.preventDefault()
          event.stopPropagation()
          if (line) {
            keepWalk(id, { line: '' })
          } else {
            out()
          }
        } else if (lines && stop && isForWalk(event)) {
          event.preventDefault()
          pickLine(id, stop, lines)
        } else if (by && isForWalk(event) && (near || by > 0)) {
          event.preventDefault()
          go(near ? at + by : at)
        }
      }}
    >
      {stop ? <WalkDashes stops={stops} seen={seen} at={at} onGo={go} /> : null}
      <div
        key={stop ? 'near' : 'far'}
        className="scrollbar-sleek flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        {stop ? (
          <WalkHalt
            stop={stop}
            forward={forward}
            picked={line}
            onPick={(key) => {
              keepWalk(id, { line: key })
              stay()
            }}
          />
        ) : (
          <WalkOverview
            change={change}
            stops={stops}
            seen={seen}
            onOpen={(opened) => go(stops.indexOf(opened))}
          />
        )}
      </div>
      <WalkFoot
        look={look}
        change={change}
        stops={stops}
        takesKeyboard={takesKeyboard}
        onGo={go}
        onOut={out}
        onLookAgain={() => {
          keepWalk(id, { near: false })
          void again()
        }}
      />
    </div>
  )
}

/** Two fingers on a trackpad, which arrives as a turn of the wheel with Ctrl down. */
function usePinch(
  view: React.RefObject<HTMLDivElement | null>,
  onPinch: (inwards: boolean, target: Element) => void
): void {
  const act = useRef(onPinch)
  useEffect(() => {
    act.current = onPinch
  })
  useEffect(() => {
    const element = view.current
    if (!element) {
      return undefined
    }
    let turned = 0
    let restsUntil = 0
    const turn = (event: WheelEvent): void => {
      if (!event.ctrlKey) {
        return
      }
      event.preventDefault()
      if (event.timeStamp < restsUntil) {
        return
      }
      turned += event.deltaY
      if (Math.abs(turned) >= PINCH && event.target instanceof Element) {
        act.current(turned < 0, event.target)
        turned = 0
        restsUntil = event.timeStamp + REST_AFTER_PINCH_MS
      }
    }
    element.addEventListener('wheel', turn, { passive: false })
    return () => element.removeEventListener('wheel', turn)
  })
}
