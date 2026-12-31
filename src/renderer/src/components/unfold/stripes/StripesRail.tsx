import { useMemo, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { cn } from '@/lib/class-names'
import { useNativeChatTranscriptInteractive } from '@/components/native-chat/conversation/projection/NativeChatContextClearFade'
import { nativeChatRailItemLabel } from '@/components/native-chat/viewport/rail/native-chat-rail-item-label'
import type {
  NativeChatRailItem,
  NativeChatRailTurnRows
} from '@/components/native-chat/viewport/rail/native-chat-message-rail-items'
import { projectionBesideStreamedText } from '#shared/agent-session/view/structured-agent-session-streamed-text-rows'
import { momentsOf, turnsThatFailed } from './moments'
import type { Fold, Stripes } from './stripes-types'

const STRIPE_PX = 20
const REST_PX = 14
const NOW_PX = 30
const AWAY_PX = 9
/** How much wider a stripe gets right under the pointer, and how many of its neighbours follow. */
const SWELL_PX = 14
const SWELL_REACH = 1.4
const TIME: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }

const swell = (distance: number): number =>
  SWELL_PX * Math.exp(-(distance * distance) / (2 * SWELL_REACH * SWELL_REACH))

/** The stripes where the chat can go back to an earlier moment, and otherwise its own rail. */
export function StripesOrRail({
  stripes,
  rail,
  children,
  ...beside
}: {
  stripes: Stripes | null
  rail: { items: readonly NativeChatRailItem[]; visible: boolean }
  turnRows: NativeChatRailTurnRows
  foldTo: (fold: Fold | null) => void
  /** While the chat can't go back, a stripe takes you to its message instead. */
  jumpTo: (item: NativeChatRailItem) => void
  children: React.ReactNode
}): React.ReactNode {
  return stripes && rail.visible ? (
    <StripesRail stripes={stripes} items={rail.items} {...beside} otherwise={children} />
  ) : (
    children
  )
}

/** A stripe for every moment of the chat: drag or press one, and what came after folds away. */
function StripesRail({
  stripes,
  items,
  turnRows,
  foldTo,
  jumpTo,
  otherwise
}: {
  stripes: Stripes
  items: readonly NativeChatRailItem[]
  turnRows: NativeChatRailTurnRows
  foldTo: (fold: Fold | null) => void
  jumpTo: (item: NativeChatRailItem) => void
  /** Stands here while there is no earlier moment to go to. */
  otherwise: React.ReactNode
}): React.ReactNode {
  const t = useTranslate()
  const interactive = useNativeChatTranscriptInteractive()
  const rail = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [focused, setFocused] = useState(false)
  const messages = projectionBesideStreamedText(turnRows.messages)
  const { turnKeys } = turnRows
  const failed = useMemo(() => turnsThatFailed({ messages, turnKeys }), [messages, turnKeys])
  const { fold, heldBack, goingBack, reaches } = stripes
  const moments = useMemo(() => momentsOf(items, reaches, failed), [items, reaches, failed])
  const last = moments.length - 1
  const folded = fold ? moments.findIndex((moment) => moment.fold?.firstId === fold.firstId) : -1
  const now = folded === -1 ? last : folded
  if (moments.length < 2) {
    return otherwise
  }

  const stripeAt = (clientY: number): number => {
    const box = rail.current?.getBoundingClientRect()
    return box ? ((clientY - box.top) / box.height) * moments.length - 0.5 : last
  }
  const goTo = (index: number): void => {
    const moment = moments[Math.max(0, Math.min(last, Math.round(index)))]
    if (!moment || goingBack) {
      return
    }
    if (heldBack === null) {
      foldTo(moment.fold)
    }
  }
  const steps: Record<string, number> = {
    ArrowUp: now - 1,
    ArrowLeft: now - 1,
    ArrowDown: now + 1,
    ArrowRight: now + 1,
    Home: 0,
    End: last,
    Escape: last
  }
  const pointed =
    near === null ? (focused ? now : null) : Math.max(0, Math.min(last, Math.round(near)))
  const told = pointed === null ? undefined : moments[pointed]
  const timeOf = ({ timestamp }: NativeChatRailItem): string =>
    timestamp === null ? '' : uiDateTimeFormat(TIME).format(timestamp)
  const current = moments[now]
  return (
    <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center">
      <div
        ref={rail}
        role="slider"
        tabIndex={interactive ? 0 : -1}
        aria-orientation="vertical"
        aria-label={t('unfold.stripes.name', 'Moments in this chat')}
        aria-valuemin={1}
        aria-valuemax={moments.length}
        aria-valuenow={now + 1}
        aria-valuetext={
          now === last || !current
            ? t('unfold.stripes.now', 'Now')
            : t('unfold.stripes.after', 'After {{message}}', {
                message: nativeChatRailItemLabel(current.item, t)
              })
        }
        aria-disabled={heldBack !== null || undefined}
        data-unfold-stripes
        className={cn(
          'pointer-events-auto relative flex w-10 cursor-ns-resize touch-none flex-col rounded-md pl-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          heldBack !== null && 'cursor-pointer'
        )}
        style={{ height: `min(70%, ${moments.length * STRIPE_PX}px)` }}
        onPointerDown={(event) => {
          if (event.button !== 0 || !interactive) {
            return
          }
          const index = stripeAt(event.clientY)
          const moment = moments[Math.max(0, Math.min(last, Math.round(index)))]
          if (heldBack !== null && moment) {
            jumpTo(moment.item)
            return
          }
          event.currentTarget.setPointerCapture(event.pointerId)
          setDragging(true)
          goTo(index)
        }}
        onPointerMove={(event) => {
          const index = stripeAt(event.clientY)
          setNear(index)
          if (dragging) {
            goTo(index)
          }
        }}
        onLostPointerCapture={() => setDragging(false)}
        onPointerLeave={() => !dragging && setNear(null)}
        onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          const to = steps[event.key]
          if (to === undefined || (event.key === 'Escape' && now === last)) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          setFocused(true)
          goTo(to)
        }}
      >
        {moments.map((moment, index) => (
          <span key={moment.item.id} aria-hidden className="flex min-h-0 flex-1 items-center">
            <span
              className={cn(
                'h-[2.5px] rounded-full transition-[width,background-color,opacity] duration-200 ease-out motion-reduce:transition-none',
                moment.failed
                  ? 'bg-destructive'
                  : index === now
                    ? 'bg-foreground'
                    : 'bg-muted-foreground/60',
                index > now && 'opacity-40',
                heldBack !== null && index !== now && 'opacity-50'
              )}
              style={{
                width:
                  (index === now ? NOW_PX : index > now ? AWAY_PX : REST_PX) +
                  (near === null || index === now ? 0 : swell(index - near))
              }}
            />
          </span>
        ))}
        {told && pointed !== null ? (
          <span
            aria-hidden
            className="pointer-events-none absolute left-full z-20 flex max-w-72 -translate-y-1/2 items-baseline gap-2 rounded-md border border-border bg-popover px-1.5 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-floating"
            style={{ top: `${((pointed + 0.5) / moments.length) * 100}%` }}
          >
            <span className="text-muted-foreground tabular-nums">{timeOf(told.item)}</span>
            {pointed === now ? null : (
              <span className="truncate">{nativeChatRailItemLabel(told.item, t)}</span>
            )}
          </span>
        ) : null}
      </div>
    </div>
  )
}
