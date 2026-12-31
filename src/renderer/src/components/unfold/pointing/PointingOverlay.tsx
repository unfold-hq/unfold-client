import { useTranslate } from '@/i18n/use-translate'
import { useShallow } from '@/store/shallow'
import type { PageOnScreen } from './at-element'
import { ChangeNote } from './ChangeNote'
import { usePointed, type PointedChange } from './pointed-changes'
import { SayWhat } from './SayWhat'
import { usePointer, type OtherTools } from './use-pointer'

export type PointingOverlayProps = {
  browserPageId: string
  worktreeId: string
  page: PageOnScreen
  otherTools: OtherTools
  /** The page stands there and takes a press. */
  ready: boolean
  /** The page is the one in front. */
  shown: boolean
}

/** Notes at one element would lie on top of each other; the list has them all. */
const lastPerElement = (changes: readonly PointedChange[]): PointedChange[] => [
  ...new Map(changes.map((one) => [`${one.spot?.index} ${one.spot?.selector}`, one])).values()
]

export default function PointingOverlay({
  browserPageId,
  worktreeId,
  page,
  otherTools,
  ready,
  shown
}: PointingOverlayProps): React.JSX.Element | null {
  const t = useTranslate()
  const { pointing, pressed, problem, next } = usePointer(
    browserPageId,
    page.containerRef,
    otherTools,
    ready
  )
  const pressedAt = pressed?.target.selector
  const notes = usePointed(
    useShallow(({ changes }) =>
      lastPerElement(
        changes.filter(
          ({ spot, noted }) =>
            noted && spot?.browserPageId === browserPageId && spot.selector !== pressedAt
        )
      )
    )
  )
  if (!shown) {
    return null
  }
  return (
    <>
      {notes.map((change) => (
        <ChangeNote key={change.id} change={change} page={page} />
      ))}
      {pressed ? (
        <SayWhat
          key={pressed.page.selectionId ?? pressed.page.capturedAt}
          browserPageId={browserPageId}
          worktreeId={worktreeId}
          payload={pressed}
          page={page}
          onNext={next}
        />
      ) : null}
      {pointing && !pressed && notes.length === 0 ? (
        <p
          role="status"
          className="pointer-events-none absolute bottom-4 left-1/2 z-30 max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-full border border-border bg-popover px-3.5 py-1.5 text-center text-xs text-popover-foreground shadow-floating motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
        >
          {problem || t('unfold.pointing.pressAny', 'Press what should be different. Esc stops.')}
        </p>
      ) : null}
    </>
  )
}
