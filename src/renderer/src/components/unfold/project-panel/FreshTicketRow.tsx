import { CircleDot } from 'lucide-react'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'

/** A ticket that came from a chat and that the tracker does not list yet. */
export function FreshTicketRow({
  glideKey,
  title,
  made
}: {
  glideKey: string
  title: string
  made: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      data-glide-key={glideKey}
      className="flex items-start gap-2 rounded-lg bg-accent/60 px-2 py-1.5"
    >
      <span className="flex h-4.5 w-3.5 shrink-0 items-center justify-center text-muted-foreground">
        {made ? <CircleDot className="size-3" /> : <LoadingSpinner className="size-3" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[13px] leading-4.5 text-foreground">{title}</span>
        <span className="block truncate text-2xs leading-4 text-muted-foreground">
          {made
            ? t('unfold.aside.justMade', 'Made just now, from your session')
            : t('unfold.aside.making', 'On its way')}
        </span>
      </span>
    </div>
  )
}
