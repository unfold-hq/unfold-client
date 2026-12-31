import { useRef, useState, type CSSProperties } from 'react'
import { ChevronsLeftRight, Maximize2, Minimize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { ChangeShown } from '#shared/unfold/unfold-contract'
import { useWorkPicture } from './use-work-picture'

const STEP = 5
const STARTS_AT = 50

const clamp = (part: number): number => Math.max(0, Math.min(100, part))
const cut = (part: number): CSSProperties & Record<'--cut', string> => ({ '--cut': `${part}%` })

/** The page before and after the change on top of each other, with a line to draw across. `picture` stands there instead while it is set. */
export function BeforeAfter({
  id,
  shown,
  picture,
  large,
  onLarge
}: {
  id: string
  shown: ChangeShown
  picture: string
  large: boolean
  /** Leave it out where the picture has all the width already. */
  onLarge: ((large: boolean) => void) | undefined
}): React.JSX.Element | null {
  const t = useTranslate()
  const box = useRef<HTMLDivElement>(null)
  const [part, setPart] = useState(STARTS_AT)
  const before = useWorkPicture(id, shown.commit, shown.before)
  const after = useWorkPicture(id, shown.commit, shown.after)
  const proof = useWorkPicture(id, shown.commit, picture)
  const drawTo = (clientX: number): void => {
    const { left = 0, width = 1 } = box.current?.getBoundingClientRect() ?? {}
    setPart(clamp(((clientX - left) / width) * 100))
  }
  if (!after && !proof) {
    return null
  }
  return (
    <div
      ref={box}
      data-walk-pictures=""
      style={cut(part)}
      className="relative w-full touch-none overflow-hidden rounded-xl border border-border bg-background select-none motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0"
      onPointerDown={(event) => {
        if (event.button === 0 && before && !proof) {
          event.currentTarget.setPointerCapture(event.pointerId)
          drawTo(event.clientX)
        }
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          drawTo(event.clientX)
        }
      }}
    >
      <img
        src={after || proof}
        alt={t('unfold.walk.afterPicture', 'The page after the change')}
        draggable={false}
        className="block w-full"
      />
      {before ? (
        <img
          src={before}
          alt={t('unfold.walk.beforePicture', 'The page before the change')}
          draggable={false}
          data-walk-before=""
          className="absolute inset-0 size-full object-cover object-top"
        />
      ) : null}
      {before ? (
        <>
          <Label side="left">{t('unfold.walk.before', 'Before')}</Label>
          <Label side="right">{t('unfold.walk.after', 'After')}</Label>
          <span
            role="slider"
            tabIndex={0}
            aria-label={t('unfold.walk.compare', 'Before and after')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(part)}
            data-walk-cut=""
            onKeyDown={(event) => {
              const by = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key]
              if (by) {
                event.preventDefault()
                event.stopPropagation()
                setPart(clamp(part + by))
              }
            }}
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 cursor-ew-resize bg-foreground outline-none after:absolute after:inset-y-0 after:-inset-x-4 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="absolute bottom-10 left-1/2 grid size-8 -translate-x-1/2 place-items-center rounded-full bg-foreground text-background shadow-floating">
              <ChevronsLeftRight className="size-4" />
            </span>
          </span>
        </>
      ) : null}
      {proof ? (
        <img
          key={proof}
          src={proof}
          alt={t('unfold.walk.proofPicture', 'What a browser saw when it tried this')}
          draggable={false}
          className="absolute inset-0 size-full object-cover object-top motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0"
        />
      ) : null}
      {onLarge ? (
        <span className="absolute top-2 right-2 hidden @2xl:block">
          <Button
            variant="secondary"
            size="icon-xs"
            aria-pressed={large}
            aria-label={t('unfold.walk.large', 'Large picture')}
            title={t('unfold.walk.large', 'Large picture')}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onLarge(!large)}
          >
            {large ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </span>
      ) : null}
    </div>
  )
}

function Label({
  side,
  children
}: {
  side: 'left' | 'right'
  children: string
}): React.JSX.Element {
  return (
    <span
      className={
        side === 'left'
          ? 'absolute bottom-2.5 left-2.5 rounded-full bg-foreground px-2.5 py-0.5 text-2xs font-medium text-background'
          : 'absolute right-2.5 bottom-2.5 rounded-full bg-foreground px-2.5 py-0.5 text-2xs font-medium text-background'
      }
    >
      {children}
    </span>
  )
}
