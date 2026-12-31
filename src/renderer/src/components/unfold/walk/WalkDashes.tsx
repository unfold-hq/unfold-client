import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { nameOf, type WalkStop } from './walk-stops'

/** A dash for every place of the walk: filled once it was seen, and wide where the person stands. */
export function WalkDashes({
  stops,
  seen,
  at,
  onGo
}: {
  stops: readonly WalkStop[]
  seen: readonly string[]
  at: number
  onGo: (at: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <nav
      aria-label={t('unfold.walk.places', 'Places of this change')}
      className="flex min-w-0 shrink-0 justify-center px-6 pt-1"
    >
      {stops.map(({ id, file }, index) => (
        <button
          key={id}
          type="button"
          tabIndex={-1}
          aria-current={index === at ? 'step' : undefined}
          aria-label={t('unfold.walk.place', 'Place {{number}} of {{count}}: {{file}}', {
            number: index + 1,
            count: stops.length,
            file: file.path
          })}
          title={nameOf(file.path)}
          onClick={() => onGo(index)}
          className={cn(
            'group/dash flex h-6 max-w-16 min-w-1.5 cursor-pointer items-center px-0.5 outline-none motion-safe:transition-[flex-grow] motion-safe:duration-300',
            index === at ? 'grow-[2]' : 'grow',
            file.path !== stops[index - 1]?.file.path && index > 0 && 'ml-2'
          )}
        >
          <span
            className={cn(
              'h-0.75 w-full rounded-full motion-safe:transition-colors motion-safe:duration-300',
              index === at
                ? 'bg-foreground'
                : seen.includes(id)
                  ? 'bg-foreground/40 group-hover/dash:bg-foreground/60'
                  : 'bg-foreground/12 group-hover/dash:bg-foreground/30'
            )}
          />
        </button>
      ))}
    </nav>
  )
}
