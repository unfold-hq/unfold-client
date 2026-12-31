import { useEffect, useState } from 'react'
import { Send, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProjectWorkGroup, ProjectWorkRow } from '#shared/unfold/unfold-contract'
import { BotPanelSection } from '../../bots/panel/BotPanelSection'
import { keepAnswer, useUnfoldAnswer } from '../connection/use-unfold-answer'
import { onUnfoldProject, useWorkRevision } from '../connection/use-unfold'
import { openUnfoldPanel } from '../connection/unfold-panel-route'
import { landingWords } from '../landing/landing-copy'
import { useLanding } from '../landing/landings'
import { useBringBack, useGivenTicket } from '../ticket-sheet/bring-back'
import { useWorkSession } from '../work-session'
import { closePeek, leavePeek, peekAt } from '../agents/peek'
import { bringToMiddle, landingPaneOf } from '../agents/stage'
import { useJustReached } from '../agents/tell-all'
import { TellEveryAgent } from '../agents/TellEveryAgent'
import { useWorkGlance } from '../agents/use-work-look'
import { PanelNotice, PanelProblem } from './PanelNotice'
import { ShortAgo } from './ShortAgo'
import { WorkMark } from './WorkMark'

export function WorkTab({
  projectId,
  onShowTickets
}: {
  projectId: string
  onShowTickets: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { output: project, problem } = useUnfoldAnswer(
    'project',
    { id: projectId },
    useWorkRevision()
  )
  useEffect(() => onUnfoldProject((next) => keepAnswer('project', { id: next.id }, next)), [])
  useEffect(() => closePeek, [])
  if (!project) {
    return problem ? (
      <PanelNotice title={t('unfold.work.unread', 'The work could not be read')}>
        {problem}
      </PanelNotice>
    ) : (
      <DelayedLoadingStatus
        label={t('unfold.work.reading', 'Reading the work')}
        className="mx-4 my-5"
      />
    )
  }
  const unread = problem || project.problem
  if (project.groups.length === 0) {
    return (
      <>
        {unread ? <PanelProblem>{unread}</PanelProblem> : null}
        <PanelNotice
          title={t('unfold.work.none', 'No work in Unfold yet')}
          action={
            <Button variant="outline" size="xs" onClick={onShowTickets}>
              {t('unfold.work.toTickets', 'Look at the tickets')}
            </Button>
          }
        >
          {t(
            'unfold.work.noneHint',
            'What you or the agents take from the tickets stands here, with what waits for you on top.'
          )}
        </PanelNotice>
      </>
    )
  }
  return (
    <div data-tell-all-panel="" className="flex min-h-full flex-col">
      <div className="flex flex-1 flex-col gap-3 px-1 py-2">
        {unread ? <PanelProblem>{unread}</PanelProblem> : null}
        {project.groups.map((group) => (
          <WorkGroup key={group.key} group={group} projectId={projectId} />
        ))}
      </div>
      <div className="sticky bottom-0 bg-sidebar px-2 pt-1 pb-2">
        <TellEveryAgent projectId={projectId} name={project.name} />
      </div>
    </div>
  )
}

function WorkGroup({
  group,
  projectId
}: {
  group: ProjectWorkGroup
  projectId: string
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(group.key !== 'done')
  return (
    <BotPanelSection
      title={group.title}
      summary={group.rows.length}
      fold={{ open, onOpenChange: setOpen }}
      live={
        group.key === 'review' ? (
          <Button
            variant="ghost-muted"
            size="xs"
            onClick={() => bringToMiddle(landingPaneOf(projectId))}
          >
            <Send />
            {t('unfold.landing.open', 'Let them in')}
          </Button>
        ) : null
      }
    >
      {group.rows.map((row) => (
        <WorkRow key={row.id} row={row} group={group.key} />
      ))}
    </BotPanelSection>
  )
}

function WorkRow({
  row,
  group
}: {
  row: ProjectWorkRow
  group: ProjectWorkGroup['key']
}): React.JSX.Element {
  const t = useTranslate()
  const { by, name, chip } = row.holder
  const openSession = useWorkSession(by === 'you' ? row.id : '')
  const back = useBringBack(useGivenTicket(by === 'agents' ? row.id : ''))
  const follow = (): void => void openUnfoldPanel(row.id).catch(() => undefined)
  const talks = by === 'agents' && group !== 'done'
  const glance = useWorkGlance(talks && (group === 'working' || group === 'review') ? row.id : '')
  const doesNow = group === 'working' ? glance?.now : ''
  const reached = useJustReached(row.id)
  const landing = useLanding(row.id)
  const who = {
    you: t('unfold.tickets.you', 'You'),
    person: name || t('unfold.tickets.colleague', 'A colleague'),
    agents: group === 'working' ? chip : ''
  }[by]
  const peek = talks
    ? {
        onPointerEnter: ({ currentTarget, pointerType }: React.PointerEvent<HTMLElement>) => {
          if (pointerType !== 'touch') {
            peekAt(currentTarget, row.id, row.title)
          }
        },
        onPointerLeave: leavePeek,
        onFocus: ({ currentTarget, target }: React.FocusEvent<HTMLElement>) => {
          if (target.matches(':focus-visible')) {
            peekAt(currentTarget, row.id, row.title)
          }
        },
        onBlur: leavePeek
      }
    : {}
  return (
    <div data-unfold-work={row.id} className="group/work relative rounded-md" {...peek}>
      <button
        type="button"
        onClick={
          openSession ??
          (talks
            ? () => {
                closePeek()
                bringToMiddle(row.id)
              }
            : follow)
        }
        className="flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring"
      >
        <WorkMark group={group} byPerson={by !== 'agents'} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13px] leading-4.5 text-foreground">{row.title}</span>
          <span
            key={reached ? 'reached' : 'now'}
            className={cn(
              'block truncate text-2xs leading-4 text-muted-foreground',
              reached &&
                'text-foreground motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1'
            )}
          >
            {(reached && t('unfold.agents.reached', 'Has what you said')) ||
              (landing && landingWords(landing, t)) ||
              row.waitsFor ||
              doesNow ||
              [who, row.where].filter(Boolean).join(' · ')}
          </span>
        </span>
        {row.at ? (
          <span
            className={cn(
              'shrink-0 text-2xs leading-4.5 tabular-nums text-muted-foreground',
              (openSession || back) &&
                'can-hover:group-focus-within/work:opacity-0 can-hover:group-hover/work:opacity-0'
            )}
          >
            <ShortAgo at={row.at} />
          </span>
        ) : null}
      </button>
      {openSession ? (
        <span className="absolute top-1 right-1 can-hover:opacity-0 can-hover:group-focus-within/work:opacity-100 can-hover:group-hover/work:opacity-100">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.ticket.follow', 'Follow it')}
            title={t('unfold.ticket.follow', 'Follow it')}
            onClick={follow}
          >
            <Send />
          </Button>
        </span>
      ) : back ? (
        <span
          className={cn(
            'absolute top-1 right-1',
            !back.busy &&
              'can-hover:opacity-0 can-hover:group-focus-within/work:opacity-100 can-hover:group-hover/work:opacity-100'
          )}
        >
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.sheet.bringBack', 'Bring it back')}
            title={t('unfold.sheet.bringBack', 'Bring it back')}
            disabled={back.busy}
            onClick={back.bring}
          >
            {back.busy ? <LoadingSpinner className="size-3" /> : <Undo2 />}
          </Button>
        </span>
      ) : null}
    </div>
  )
}
