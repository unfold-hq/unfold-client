import { useMemo } from 'react'
import { Mic, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { RAIL_PAGE_GUTTER_X } from '@/components/rail-page/RailPage'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { talkPaneOf } from '../agents/stage'
import { useWorkRevision } from '../connection/use-unfold'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { PanelProblem } from '../project-panel/PanelNotice'
import { TicketListSection } from '../project-panel/TicketListSection'
import { UnfoldProjectMark } from '../project-sidebar/ProjectMark'
import type { UnfoldProject } from '../project-sidebar/project-rows'
import type { ShownProject } from '../project-sidebar/project-selection'
import { openProject, showInProject } from '../project-sidebar/show-in-project'
import { narrowed, type TicketView } from './ticket-views'

/** The Lists of one project next to each other, under its name. */
export function ProjectTickets({
  project,
  unfold,
  view,
  words,
  openTicket,
  onOpenTicket
}: {
  project: ShownProject
  unfold: UnfoldProject
  view: TicketView
  words: string
  openTicket: string | null
  onOpenTicket: (key: string | null) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { output, problem, again } = useUnfoldAnswer(
    'project-tickets',
    { id: unfold.id },
    useWorkRevision()
  )
  const narrow = words !== '' || view !== 'all'
  const lists = useMemo(
    () =>
      narrowed(output?.lists ?? [], view, words).filter(({ tickets }) => !narrow || tickets.length),
    [output, view, words, narrow]
  )
  if (output && narrow && lists.length === 0) {
    return null
  }
  return (
    <section aria-label={unfold.name} data-tickets-of={unfold.id} className="pb-5">
      <div
        className={cn(
          'sticky top-0 z-10 flex h-11 items-center gap-2 bg-background',
          RAIL_PAGE_GUTTER_X
        )}
      >
        <UnfoldProjectMark unfold={unfold} />
        <h2 className="min-w-0 truncate text-[13px] font-semibold">{unfold.name}</h2>
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost-muted"
            size="xs"
            onClick={() => showInProject(project.key, talkPaneOf(unfold.id))}
          >
            <Mic />
            {t('unfold.talk.open', 'Talk it out')}
          </Button>
          <Button variant="ghost-muted" size="xs" onClick={() => openProject(project.key)}>
            {t('unfold.tasks.openProject', 'Open project')}
          </Button>
        </span>
      </div>
      <div className="px-[calc(var(--rail-page-gutter)-8px)]">
        {problem ? (
          <div className="flex items-center gap-2 pb-2">
            <PanelProblem>{problem}</PanelProblem>
            <Button variant="outline" size="xs" onClick={() => void again()}>
              <RotateCw />
              {t('unfold.tasks.again', 'Try again')}
            </Button>
          </div>
        ) : null}
        {output ? (
          output.lists.length === 0 ? (
            <p className="px-2 text-xs text-muted-foreground">
              {t(
                'unfold.tickets.noListHint',
                'Connect a list to the project in Unfold, and its tickets stand here.'
              )}
            </p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] items-start gap-x-5 gap-y-3">
              {lists.map((list) => (
                <TicketListSection
                  key={list.id}
                  list={list}
                  project={project}
                  projectId={unfold.id}
                  searching={narrow}
                  openTicket={openTicket}
                  onOpenTicket={onOpenTicket}
                  onChanged={again}
                />
              ))}
            </div>
          )
        ) : problem ? null : (
          <DelayedLoadingStatus
            label={t('unfold.tickets.reading', 'Reading the tickets')}
            className="mx-2 my-2"
          />
        )}
      </div>
    </section>
  )
}
