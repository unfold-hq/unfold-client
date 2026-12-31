import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { TicketList, TicketRow } from '#shared/unfold/unfold-contract'
import { useWorkRevision } from '../connection/use-unfold'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import type { ShownProject } from '../project-sidebar/project-selection'
import { TalkItOut } from '../talk/TalkItOut'
import { ChatAsTicket } from '../ticket-sheet/ChatAsTicket'
import { PanelNotice, PanelProblem } from './PanelNotice'
import { TicketListSection } from './TicketListSection'

const SEARCH_FROM = 8

const matches = (ticket: TicketRow, words: string): boolean =>
  `${ticket.identifier} ${ticket.title}`.toLowerCase().includes(words)

export function TicketsTab({
  project,
  projectId
}: {
  project: ShownProject
  projectId: string
}): React.JSX.Element {
  const t = useTranslate()
  const [search, setSearch] = useState('')
  const [openTicket, setOpenTicket] = useState<string | null>(null)
  const { output, problem, again } = useUnfoldAnswer(
    'project-tickets',
    { id: projectId },
    useWorkRevision()
  )
  const words = search.trim().toLowerCase()
  const lists = useMemo<readonly TicketList[]>(
    () =>
      (output?.lists ?? []).map((list) =>
        words ? { ...list, tickets: list.tickets.filter((one) => matches(one, words)) } : list
      ),
    [output, words]
  )
  if (!output) {
    return problem ? (
      <PanelNotice title={t('unfold.tickets.unread', 'The tickets could not be read')}>
        {problem}
      </PanelNotice>
    ) : (
      <DelayedLoadingStatus
        label={t('unfold.tickets.reading', 'Reading the tickets')}
        className="mx-4 my-5"
      />
    )
  }
  if (output.lists.length === 0) {
    return (
      <PanelNotice title={t('unfold.tickets.noList', 'This project has no list yet')}>
        {t(
          'unfold.tickets.noListHint',
          'Connect a list to the project in Unfold, and its tickets stand here.'
        )}
      </PanelNotice>
    )
  }
  const count = output.lists.reduce((sum, list) => sum + list.tickets.length, 0)
  const found = lists.some((list) => list.tickets.length > 0)
  return (
    <div className="flex flex-col gap-3 px-1 py-2">
      {problem ? <PanelProblem>{problem}</PanelProblem> : null}
      <div className="flex flex-col gap-1.5">
        <TalkItOut projectId={projectId} />
        <ChatAsTicket project={project} projectId={projectId} lists={output.lists} />
      </div>
      {count > SEARCH_FROM ? (
        <div className="relative px-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            density="compact"
            inset="leadingIcon"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && search) {
                event.stopPropagation()
                setSearch('')
              }
            }}
            aria-label={t('unfold.tickets.search', 'Search tickets')}
            placeholder={t('unfold.tickets.search', 'Search tickets')}
          />
        </div>
      ) : null}
      {words && !found ? (
        <p className="px-3 text-xs text-muted-foreground">
          {t('unfold.tickets.noMatch', 'No ticket has these words.')}
        </p>
      ) : (
        lists
          .filter((list) => !words || list.tickets.length > 0)
          .map((list) => (
            <TicketListSection
              key={list.id}
              list={list}
              project={project}
              projectId={projectId}
              searching={words !== ''}
              openTicket={openTicket}
              onOpenTicket={setOpenTicket}
              onChanged={again}
            />
          ))
      )}
    </div>
  )
}
