import { useCallback, type CSSProperties } from 'react'
import { Compass } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { BESIDE, PlaceBeside, type Place } from '../agents/PlaceBeside'
import { bringToMiddle, leadProjectOf, putAway } from '../agents/stage'
import { mountLead } from './lead-session'

export function LeadPane({ id, place, style }: { id: string; place: Place; style: CSSProperties }) {
  const t = useTranslate()
  const title = t('unfold.lead.title', 'Project lead')
  const mount = useCallback(
    (node: HTMLDivElement | null) => mountLead(leadProjectOf(id), node),
    [id]
  )
  return (
    <section
      data-stage-pane={id}
      aria-label={title}
      style={style}
      className={cn(
        'native-chat-appearance relative flex min-h-0 min-w-0 flex-col overflow-clip bg-chat-pane text-chat-foreground',
        BESIDE[place]
      )}
    >
      {place === 'middle' ? (
        <div ref={mount} className="flex min-h-0 flex-1 flex-col" />
      ) : (
        <PlaceBeside
          title={title}
          mark={<Compass className="size-3" />}
          state={null}
          place={place}
          onBring={() => bringToMiddle(id)}
          onPutAway={() => putAway(id)}
        />
      )}
    </section>
  )
}
