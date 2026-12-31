import { useState, type RefObject } from 'react'
import { Check, Circle, ExternalLink, FolderOpen, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { errorMessage } from '#shared/errors/error-message'
import type { TicketRow, TicketView } from '#shared/unfold/unfold-contract'
import { askUnfold } from '../connection/unfold-client'
import { openUnfoldPanel } from '../connection/unfold-panel-route'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { flyPlane, flyRow } from '../flight'
import { addFolder } from '../project-sidebar/find-folder'
import { selectProject, type ShownProject } from '../project-sidebar/project-selection'
import { showInProject } from '../project-sidebar/show-in-project'
import { useWorkSession } from '../work-session'
import { GiveToAgents } from './GiveToAgents'
import { PanelProblem } from './PanelNotice'
import { takeTicketYourself } from './ticket-actions'

type Doing = 'taking' | 'giving' | null

const sessionsOfProject = (): Element | null => document.querySelector('[data-unfold-sessions]')

/** Why the work did not happen, or nothing when it did. */
const problemOf = (work: () => Promise<void>): Promise<string> =>
  work().then(() => '', errorMessage)

/** A ticket opened in its list: what it says, what is missing, and who does it. */
export function TicketDetails({
  ticket,
  project,
  projectId,
  row,
  onDone,
  onChanged
}: {
  ticket: TicketRow
  project: ShownProject
  projectId: string
  row: RefObject<HTMLDivElement | null>
  onDone: () => void
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const { source, id, taken } = ticket
  const folderless = project.path ? undefined : project.unfold
  const { output: view, problem } = useUnfoldAnswer('ticket', { source, id })
  const { output: offer } = useUnfoldAnswer(
    'ticket-teams',
    taken ? null : { source, id, project: projectId }
  )
  const openSession = useWorkSession(taken?.by === 'you' ? taken.workItemId : '')
  const [doing, setDoing] = useState<Doing>(null)
  const [refused, setRefused] = useState('')

  const act = async (what: Exclude<Doing, null>, work: () => Promise<void>): Promise<void> => {
    setDoing(what)
    setRefused('')
    setRefused(await problemOf(work))
    setDoing(null)
  }
  const take = (): Promise<void> =>
    act('taking', async () => {
      selectProject(project.key)
      const flown = flyRow(row.current?.querySelector('button') ?? null, sessionsOfProject())
      await takeTicketYourself(project, projectId, ticket)
      await flown
      onDone()
      void onChanged()
    })
  const give = (team: string, doneWhen: string, from: Element | null): Promise<void> =>
    act('giving', async () => {
      await askUnfold('ticket-give', {
        source,
        id,
        project: projectId,
        team,
        revision: view?.revision ?? '',
        doneWhen
      })
      await flyPlane(from, row.current?.querySelector('[data-ticket-holder]') ?? null)
      onDone()
      void onChanged()
    })

  if (!view) {
    return (
      <div className="pr-2 pb-2.5 pl-7.5">
        {problem ? (
          <p className="text-xs text-muted-foreground">{problem}</p>
        ) : (
          <DelayedLoadingStatus label={t('unfold.ticket.reading', 'Reading the ticket')} />
        )}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2.5 pr-2 pb-2.5 pl-7.5 text-xs">
      {view.text.trim() ? (
        <div className="max-h-64 overflow-y-auto scrollbar-sleek">
          <CommentMarkdownAsync
            content={view.text}
            variant="document"
            className="text-xs text-foreground/90 [&_:is(h1,h2,h3,h4)]:mt-2 [&_:is(h1,h2,h3,h4)]:mb-1 [&_:is(h1,h2,h3,h4)]:text-xs"
          />
        </div>
      ) : null}
      <TicketFacts view={view} />
      {refused ? <PanelProblem>{refused}</PanelProblem> : null}
      {taken ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {openSession ? (
            <Button size="xs" onClick={openSession}>
              {t('unfold.ticket.session', 'Go on with it')}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="xs"
            onClick={() =>
              taken.by === 'agents'
                ? showInProject(project.key, taken.workItemId)
                : void openUnfoldPanel(taken.workItemId).catch(() => undefined)
            }
          >
            <Send />
            {t('unfold.ticket.follow', 'Follow it')}
          </Button>
          <TicketLink ticket={ticket} />
        </div>
      ) : (
        <GiveToAgents
          teams={offer?.teams}
          problem={offer?.problem ?? ''}
          asksWhenDone={ticket.ready === 'missing' && view.conditions.length === 0}
          busy={doing !== null}
          giving={doing === 'giving'}
          onGive={(team, doneWhen, from) => void give(team, doneWhen, from)}
          self={
            folderless ? (
              <Button variant="outline" size="xs" onClick={() => addFolder(folderless)}>
                <FolderOpen />
                {t('unfold.ticket.selfFolder', 'Do it yourself: choose its folder')}
              </Button>
            ) : (
              <Button
                size="xs"
                disabled={doing !== null}
                onClick={() => void take()}
                data-ticket-self=""
              >
                {doing === 'taking' ? <LoadingSpinner className="size-3" /> : null}
                {t('unfold.ticket.self', 'I’ll do it')}
              </Button>
            )
          }
          link={<TicketLink ticket={ticket} />}
        />
      )}
    </div>
  )
}

function TicketLink({ ticket }: { ticket: TicketRow }): React.JSX.Element | null {
  const t = useTranslate()
  return ticket.url ? (
    <Button
      variant="ghost-muted"
      size="icon-xs"
      className="ml-auto"
      aria-label={t('unfold.ticket.openTracker', 'Open the ticket in its tracker')}
      title={t('unfold.ticket.openTracker', 'Open the ticket in its tracker')}
      onClick={(event) => openAppHttpLink(ticket.url, { event })}
    >
      <ExternalLink />
    </Button>
  ) : null
}

/** The Definition of Ready, for as long as the ticket misses part of it. */
function TicketFacts({ view }: { view: TicketView }): React.JSX.Element | null {
  if (view.facts.every(({ ok }) => ok)) {
    return null
  }
  return (
    <ul className="flex flex-col gap-0.5 text-2xs text-muted-foreground">
      {view.facts.map(({ ok, text }) => (
        <li key={text} className="flex items-start gap-1.5">
          {ok ? (
            <Check className="mt-0.5 size-3 shrink-0 text-status-success" />
          ) : (
            <Circle className="mt-0.5 size-3 shrink-0 text-status-warning-text" />
          )}
          <span className={ok ? undefined : 'text-foreground'}>{text}</span>
        </li>
      ))}
    </ul>
  )
}
