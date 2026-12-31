import { useMemo, useRef, useState } from 'react'
import { Search, Send } from 'lucide-react'
import {
  RailPage,
  RailPageBody,
  RailPageNotice,
  RailPageScroll
} from '@/components/rail-page/RailPage'
import { RailPageHeader, RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { RailPageToolbar, RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { getSourceOptions } from '../task-page-localized-options'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ProjectRow } from '#shared/unfold/unfold-contract'
import { signInToUnfold } from '@/components/unfold/connection/unfold-panel-route'
import { useUnfoldFollowed, useUnfoldNow } from '@/components/unfold/connection/use-unfold'
import { readAnswer, useKeptAnswers } from '@/components/unfold/connection/use-unfold-answer'
import { PanelNotice, PanelProblem } from '@/components/unfold/project-panel/PanelNotice'
import { withoutFolder, type UnfoldProject } from '@/components/unfold/project-sidebar/project-rows'
import {
  useProjectSelection,
  type ListedProject,
  type ShownProject
} from '@/components/unfold/project-sidebar/project-selection'
import { ProjectTickets } from '@/components/unfold/tasks/ProjectTickets'
import { showTasksOf } from '@/components/unfold/tasks/tasks-from'
import { countIn, narrowed, type TicketView } from '@/components/unfold/tasks/ticket-views'
import { taskSourceClass, UnfoldTasksSource } from '@/components/unfold/tasks/UnfoldTasksSource'

type ProjectWithTickets = { project: ShownProject; unfold: UnfoldProject }

const NO_PROJECTS: readonly ProjectRow[] = []

/** The projects as they stand on the left, or all of Unfold's while that list is not there. */
function projectsWithTickets(
  listed: readonly ListedProject[],
  inUnfold: readonly ProjectRow[]
): ProjectWithTickets[] {
  const onLeft = listed.flatMap((project) =>
    project.unfold ? [{ project, unfold: project.unfold }] : []
  )
  return onLeft.length > 0
    ? onLeft
    : inUnfold.map(({ id, name }) => ({
        project: { key: withoutFolder({ id, name }).key, name, repoId: null, path: null },
        unfold: { id, name }
      }))
}

/** Every ticket of the user's projects, by project and by List. */
export function UnfoldTasksPage(): React.JSX.Element {
  const t = useTranslate()
  useUnfoldFollowed()
  const phase = useUnfoldNow(({ state }) => state?.connection.phase)
  const inUnfold = useUnfoldNow(({ state }) => state?.projects ?? NO_PROJECTS)
  const listed = useProjectSelection((selection) => selection.listed)
  const projects = useMemo(() => projectsWithTickets(listed, inUnfold), [listed, inUnfold])
  const [view, setView] = useState<TicketView>('all')
  const [search, setSearch] = useState('')
  const [opened, setOpened] = useState<{ projectId: string; ticket: string } | null>(null)
  const [reading, setReading] = useState(false)
  const words = search.trim().toLowerCase()
  const answers = useKeptAnswers(
    'project-tickets',
    projects.map(({ unfold: { id } }) => ({ id }))
  )
  const lists = answers.flatMap((answer) => answer?.lists ?? [])
  const isRead = answers.every((answer) => answer !== undefined)
  const found = narrowed(lists, view, words).some(({ tickets }) => tickets.length > 0)
  const readAgain = async (): Promise<void> => {
    setReading(true)
    await Promise.allSettled(
      projects.map(({ unfold: { id } }) => readAnswer('project-tickets', { id }))
    )
    setReading(false)
  }
  return (
    <RailPage data-unfold-tasks="">
      <RailPageHeader
        title={t('worktreeJumpPalette.tasksHeader', 'Tasks')}
        close={{
          label: t('auto.components.TaskPage.1a06219d5c', 'Close tasks'),
          tooltip: t('auto.components.TaskPage.4826fd1ad8', 'Close · Esc'),
          onClose: appStoreActions.closeTaskPage
        }}
        scope={<TaskSources />}
        actions={
          phase === 'ready' ? (
            <RailPageRefreshButton
              label={t('unfold.tasks.refresh', 'Read the tickets again')}
              busy={reading}
              onRefresh={() => void readAgain()}
            />
          ) : null
        }
      />
      {phase === 'ready' ? (
        <>
          <RailPageToolbar
            start={
              <RailPageViews
                label={t('unfold.tasks.views', 'Tickets')}
                value={view}
                onValueChange={setView}
                items={[
                  {
                    value: 'all',
                    label: t('unfold.tasks.all', 'All'),
                    count: isRead ? countIn('all', lists) : null
                  },
                  {
                    value: 'start',
                    label: t('unfold.tasks.start', 'Can start'),
                    count: isRead ? countIn('start', lists) : null
                  },
                  {
                    value: 'busy',
                    label: t('unfold.tasks.busy', 'Under way'),
                    count: isRead ? countIn('busy', lists) : null
                  }
                ]}
              />
            }
            end={<TicketSearch value={search} onChange={setSearch} />}
          />
          <RailPageBody>
            <RailPageScroll className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
              {projects.map(({ project, unfold }) => (
                <ProjectTickets
                  key={unfold.id}
                  project={project}
                  unfold={unfold}
                  view={view}
                  words={words}
                  openTicket={opened?.projectId === unfold.id ? opened.ticket : null}
                  onOpenTicket={(ticket) =>
                    setOpened(ticket ? { projectId: unfold.id, ticket } : null)
                  }
                />
              ))}
              {isRead && !found && (words || view !== 'all') ? (
                <PanelNotice title={t('unfold.tasks.noneFound', 'No ticket fits')}>
                  {words
                    ? t('unfold.tickets.noMatch', 'No ticket has these words.')
                    : t('unfold.tasks.noneInView', 'The tickets stand under All.')}
                </PanelNotice>
              ) : null}
              {projects.length === 0 ? (
                <PanelNotice title={t('unfold.choice.none', 'Unfold has no project yet')}>
                  {t(
                    'unfold.tasks.noProjectHint',
                    'Make a project in Unfold and connect a list to it. Its tickets stand here.'
                  )}
                </PanelNotice>
              ) : null}
            </RailPageScroll>
          </RailPageBody>
        </>
      ) : (
        <NotSignedIn waits={phase === undefined} />
      )}
    </RailPage>
  )
}

function NotSignedIn({ waits }: { waits: boolean }): React.JSX.Element | null {
  const t = useTranslate()
  const problem = useUnfoldNow((now) => now.problem)
  if (waits) {
    return problem ? (
      <RailPageNotice>
        <PanelProblem>{problem}</PanelProblem>
      </RailPageNotice>
    ) : null
  }
  return (
    <PanelNotice
      title={t('unfold.signIn', 'Sign in to Unfold')}
      action={
        <Button size="xs" onClick={signInToUnfold}>
          <Send />
          {t('unfold.signInDo', 'Sign in')}
        </Button>
      }
    >
      {t('unfold.tasks.signInHint', 'The tickets of all your projects stand here then.')}
    </PanelNotice>
  )
}

function TaskSources(): React.JSX.Element {
  const visible = useAppStoreKey('settings', (settings) => settings?.visibleTaskProviders)
  return (
    <div className="flex shrink-0 items-center rounded-md border border-border p-0.5">
      <UnfoldTasksSource active />
      {getSourceOptions()
        .filter(({ id }) => visible?.includes(id) ?? true)
        .map(({ id, label, Icon }) => (
          <Tooltip key={id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => showTasksOf(id)}
                data-task-source={id}
                aria-label={label}
                aria-pressed={false}
                className={taskSourceClass(false)}
              >
                <Icon className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {label}
            </TooltipContent>
          </Tooltip>
        ))}
    </div>
  )
}

function TicketSearch({
  value,
  onChange
}: {
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const input = useRef<HTMLInputElement>(null)
  const label = t('unfold.tickets.search', 'Search tickets')
  return (
    <RailPageSearch inputRef={input} hasValue={value !== ''}>
      <div className="relative w-full min-w-0">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={input}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && value) {
              event.stopPropagation()
              onChange('')
            }
          }}
          aria-label={label}
          placeholder={label}
          density="compact"
          surface="background"
          inset="leadingIcon"
        />
      </div>
    </RailPageSearch>
  )
}
