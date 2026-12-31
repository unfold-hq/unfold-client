import { useEffect, useId, useRef } from 'react'
import { CircleDot, Send, User } from 'lucide-react'
import { Collapse } from '@/components/ui/collapse'
import { useTranslate } from '@/i18n/use-translate'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { cn } from '@/lib/class-names'
import type { TicketRow } from '#shared/unfold/unfold-contract'
import type { ShownProject } from '../project-sidebar/project-selection'
import { TicketDetails } from './TicketDetails'

const LANDED_MS = 3000

export function TicketItem({
  ticket,
  landedAt = 0,
  project,
  projectId,
  open,
  onOpenChange,
  onChanged
}: {
  ticket: TicketRow
  /** When it came from a chat, for a ticket made since the app started. */
  landedAt?: number
  project: ShownProject
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const bodyId = useId()
  const row = useRef<HTMLDivElement>(null)
  const { taken } = ticket
  useEffect(() => {
    if (Date.now() - landedAt < LANDED_MS && !readPrefersReducedMotion()) {
      row.current?.animate(
        [
          { backgroundColor: 'var(--accent)' },
          { backgroundColor: 'var(--accent)', offset: 0.5 },
          {}
        ],
        LANDED_MS
      )
    }
  }, [landedAt])
  const who = taken
    ? {
        you: t('unfold.tickets.you', 'You'),
        person: taken.name || t('unfold.tickets.colleague', 'A colleague'),
        agents: taken.chip || t('unfold.tickets.agents', 'Agents')
      }[taken.by]
    : ''
  return (
    <div
      ref={row}
      data-glide-key={`${ticket.source}:${ticket.id}`}
      className={cn(
        'rounded-lg transition-colors duration-150 motion-reduce:transition-none',
        open && 'bg-accent/60'
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className={cn(
          'flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring',
          !open && 'hover:bg-accent'
        )}
      >
        <span className="flex h-4.5 w-3.5 shrink-0 items-center justify-center text-muted-foreground">
          {taken?.by === 'agents' ? <Send className="size-3" /> : <CircleDot className="size-3" />}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn('text-[13px] leading-4.5 text-foreground', open ? '' : 'line-clamp-2')}
          >
            {ticket.title}
          </span>
          {ticket.identifier || ticket.missing.length > 0 ? (
            <span className="block truncate text-2xs leading-4 text-muted-foreground">
              {[ticket.identifier, taken ? '' : ticket.missing[0]].filter(Boolean).join(' · ')}
            </span>
          ) : null}
        </span>
        <span
          data-ticket-holder=""
          className="flex h-4.5 shrink-0 items-center gap-1 text-2xs text-muted-foreground"
        >
          {taken ? (
            <>
              {taken.by === 'agents' ? null : <User className="size-3" />}
              {who}
            </>
          ) : null}
        </span>
      </button>
      <Collapse open={open} id={bodyId}>
        <TicketDetails
          ticket={ticket}
          project={project}
          projectId={projectId}
          row={row}
          onDone={() => onOpenChange(false)}
          onChanged={onChanged}
        />
      </Collapse>
    </div>
  )
}
