import { useMemo, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Collapse } from '@/components/ui/collapse'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { TicketList, TicketRow } from '#shared/unfold/unfold-contract'
import { BotPanelSection } from '../../bots/panel/BotPanelSection'
import type { ShownProject } from '../project-sidebar/project-selection'
import { useRowGlide } from '../project-sidebar/use-row-glide'
import { PanelProblem } from './PanelNotice'
import { useFreshTickets } from '../aside/fresh-tickets'
import { FreshTicketRow } from './FreshTicketRow'
import { TicketItem } from './TicketItem'

export const ticketKey = ({ source, id }: Pick<TicketRow, 'source' | 'id'>): string =>
  `${source}:${id}`

/** A List as the tracker has it: what can start first, and what still lacks something folded below. */
export function TicketListSection({
  list,
  project,
  projectId,
  searching,
  openTicket,
  onOpenTicket,
  onChanged
}: {
  list: TicketList
  project: ShownProject
  projectId: string
  searching: boolean
  openTicket: string | null
  onOpenTicket: (key: string | null) => void
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(true)
  const [showsUnready, setShowsUnready] = useState(false)
  const rows = useRef<HTMLDivElement>(null)
  const fresh = useFreshTickets(list.id)
  const { made, making, ready, unready } = useMemo(() => {
    const waits = ({ ready: state, taken }: TicketRow): boolean => state !== 'missing' || !!taken
    const keys = new Map(
      fresh.flatMap(({ ref, landedAt }) => (ref ? [[ticketKey(ref), landedAt] as const] : []))
    )
    const listed = new Map(list.tickets.map((ticket) => [ticketKey(ticket), ticket]))
    const others = list.tickets.filter((ticket) => !keys.has(ticketKey(ticket)))
    return {
      made: [...keys].flatMap(([key, landedAt]) => {
        const ticket = listed.get(key)
        return ticket ? [{ ticket, landedAt }] : []
      }),
      making: fresh.filter(({ ref }) => !ref || !listed.has(ticketKey(ref))),
      ready: others.filter(waits),
      unready: others.filter((ticket) => !waits(ticket))
    }
  }, [list.tickets, fresh])
  // With nothing ready there is nothing to fold it away for.
  const unreadyOpen = showsUnready || searching || ready.length === 0
  useRowGlide(
    rows,
    [
      ...making.map(({ key }) => key),
      ...[...made.map(({ ticket }) => ticket), ...ready].map(ticketKey)
    ].join('\n')
  )
  const draw = (ticket: TicketRow, landedAt?: number): React.JSX.Element => {
    const key = ticketKey(ticket)
    return (
      <TicketItem
        key={key}
        ticket={ticket}
        landedAt={landedAt}
        project={project}
        projectId={projectId}
        open={openTicket === key}
        onOpenChange={(next) => onOpenTicket(next ? key : null)}
        onChanged={onChanged}
      />
    )
  }
  return (
    <BotPanelSection
      title={list.name}
      summary={`${list.tickets.length + making.length}${list.more ? '+' : ''}`}
      fold={{ open: open || searching, onOpenChange: setOpen }}
    >
      <div ref={rows} className="flex flex-col">
        <div data-unfold-list={list.id} />
        {list.problem ? <PanelProblem>{list.problem}</PanelProblem> : null}
        {searching
          ? null
          : making.map(({ key, title, ref }) => (
              <FreshTicketRow key={key} glideKey={key} title={title} made={ref !== null} />
            ))}
        {made.map(({ ticket, landedAt }) => draw(ticket, landedAt))}
        {list.tickets.length + making.length === 0 && !list.problem ? (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            {t('unfold.tickets.empty', 'Nothing open here.')}
          </p>
        ) : null}
        {ready.map((ticket) => draw(ticket))}
        {unready.length > 0 && ready.length > 0 && !searching ? (
          <button
            type="button"
            aria-expanded={unreadyOpen}
            onClick={() => setShowsUnready(!showsUnready)}
            className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ChevronRight
              className={cn(
                'size-3 shrink-0 transition-transform duration-150 motion-reduce:transition-none',
                unreadyOpen && 'rotate-90'
              )}
            />
            {t('unfold.tickets.unready', 'Not ready yet')}
            <span className="tabular-nums">{unready.length}</span>
          </button>
        ) : null}
        <Collapse open={unreadyOpen}>
          <div className="flex flex-col">{unready.map((ticket) => draw(ticket))}</div>
        </Collapse>
      </div>
    </BotPanelSection>
  )
}
