import { Send } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { SessionTicket } from '#shared/unfold/project-view-settings'

/** Unfold's plane on a session that works on a ticket. */
export function SessionTicketMark({ ticket }: { ticket: SessionTicket }): React.JSX.Element {
  const t = useTranslate()
  return (
    <span
      role="img"
      aria-label={t('unfold.ticket.onSession', 'Works on ticket {{ticket}}', {
        ticket: ticket.identifier ?? ticket.title
      })}
      className="flex size-3.5 items-center justify-center text-muted-foreground"
    >
      <Send className="size-3" />
    </span>
  )
}
