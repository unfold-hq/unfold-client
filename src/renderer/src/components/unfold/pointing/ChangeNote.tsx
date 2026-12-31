import { useEffect, useRef, useState } from 'react'
import { Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useAtElement, type PageOnScreen } from './at-element'
import { askToUndo, markBusy, undoChange } from './change-it'
import { LineCounts } from './FileChange'
import { openHelper } from './open-helper'
import { keepPointed, isUnderWay, type PointedChange } from './pointed-changes'
import { changesIt, StepLine } from './StepLine'

const SHOWN_MS = 8_000
const MARK_AGAIN_MS = 1_000

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** What became of a change, at the element itself. */
export function ChangeNote({
  change,
  page
}: {
  change: PointedChange
  page: PageOnScreen
}): React.JSX.Element {
  const t = useTranslate()
  const card = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState(false)
  const { id, step, helper, changes, said, problem, spot, undoing, tangled, worktreeId } = change
  useAtElement(card, page, spot, null)
  const goes = step === 'done' && !undoing && !problem && !tangled
  useEffect(() => {
    if (!goes || held) {
      return
    }
    const timer = setTimeout(() => keepPointed(id, { noted: false }), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [goes, held, id])
  const works = undoing || isUnderWay(change)
  useEffect(() => {
    if (!works) {
      return
    }
    // A page that draws itself again loses the mark.
    return installWindowVisibilityInterval({
      run: () => markBusy(spot),
      intervalMs: MARK_AGAIN_MS
    })
  }, [works, spot])
  const files = changes?.files ?? []
  const [first] = files
  const paneKey = helper?.paneKey
  const words =
    problem ||
    (tangled && t('unfold.pointing.tangled', 'Later changes touch the same lines.')) ||
    (step === 'nothing' && said) ||
    ''
  return (
    <div
      ref={card}
      role="status"
      data-change-note={step}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto absolute z-30 flex max-w-[min(24rem,calc(100%-1.5rem))] flex-col gap-1 rounded-xl border border-border bg-popover py-1 pr-1 pl-2.5 text-xs text-popover-foreground shadow-floating motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1"
    >
      <span className="flex min-h-6 min-w-0 items-center gap-1.5">
        <StepLine step={step} helper={helper} doing={changesIt(helper, t)} />
        {step === 'done' ? (
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className={cn('min-w-0 truncate', first && 'font-mono')}>
              {first && files.length === 1
                ? nameOf(first.path)
                : first
                  ? t('unfold.pointing.files', '{{count}} files', {
                      count: files.length,
                      defaultValue_one: '{{count}} file'
                    })
                  : t('unfold.pointing.changed', 'Changed')}
            </span>
            <LineCounts files={files} />
          </span>
        ) : null}
        {step === 'failed' ? (
          <span className="min-w-0 truncate text-destructive">
            {t('unfold.pointing.failed', 'It did not work out')}
          </span>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center pl-1">
          {step === 'done' && first ? (
            <Button
              variant="ghost"
              size="xs"
              disabled={undoing}
              onClick={() => (tangled ? askToUndo(change) : undoChange(id))}
            >
              {undoing ? <LoadingSpinner className="size-3" /> : <Undo2 />}
              {tangled
                ? t('unfold.pointing.askUndo', 'Let the agent undo it')
                : t('unfold.pointing.undo', 'Undo')}
            </Button>
          ) : null}
          {paneKey && step !== 'done' ? (
            <Button variant="ghost" size="xs" onClick={() => openHelper(worktreeId, paneKey)}>
              {step === 'asks'
                ? t('unfold.pointing.answer', 'Answer')
                : t('unfold.pointing.openChat', 'Open')}
            </Button>
          ) : null}
          {works ? null : (
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('unfold.pointing.close', 'Close')}
              onClick={() => keepPointed(id, { noted: false })}
            >
              <X />
            </Button>
          )}
        </span>
      </span>
      {words ? (
        <p className="line-clamp-4 pr-2 pb-1 leading-relaxed wrap-anywhere text-muted-foreground">
          {words}
        </p>
      ) : null}
    </div>
  )
}
