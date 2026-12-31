import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

/** In the middle, small beside it, or only its name where there is no room. */
export type Place = 'middle' | 'beside' | 'bar'

export const BESIDE: Record<Place, string> = {
  middle: '',
  beside: 'group/stage-pane rounded-xl border border-border shadow-xs',
  bar: 'group/stage-pane border-t border-border'
}

/** The name of a talk beside the middle. A press anywhere on that talk brings it to the middle. */
export function PlaceBeside({
  title,
  mark,
  state,
  place,
  onBring,
  onPutAway
}: {
  title: string
  mark: ReactNode
  state: ReactNode
  place: Place
  onBring: () => void
  onPutAway?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const bring = t('unfold.agents.bring', 'Bring {{title}} to the middle', { title })
  return (
    <>
      <div
        className={cn(
          'relative z-10 flex h-(--app-header-height) shrink-0 items-center gap-2 bg-chat-pane px-3 text-xs',
          place === 'beside' && 'border-b border-border/60'
        )}
      >
        {mark}
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{title}</span>
        <span
          className={cn(
            'flex text-2xs text-muted-foreground',
            onPutAway &&
              'can-hover:group-focus-within/stage-pane:opacity-0 can-hover:group-hover/stage-pane:opacity-0'
          )}
        >
          {state}
        </span>
      </div>
      <button
        type="button"
        aria-label={bring}
        title={bring}
        onClick={onBring}
        className="absolute inset-0 z-20 cursor-pointer rounded-[inherit] outline-none right-sidebar-header-no-drag hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      />
      {onPutAway ? (
        <span className="absolute top-1.5 right-1.5 z-30 right-sidebar-header-no-drag can-hover:opacity-0 can-hover:group-focus-within/stage-pane:opacity-100 can-hover:group-hover/stage-pane:opacity-100">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.agents.putAway', 'Put it away. The agent goes on')}
            title={t('unfold.agents.putAway', 'Put it away. The agent goes on')}
            onClick={onPutAway}
          >
            <X />
          </Button>
        </span>
      ) : null}
    </>
  )
}
