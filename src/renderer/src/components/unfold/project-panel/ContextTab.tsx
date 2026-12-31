import { useEffect, type ReactNode } from 'react'
import { ExternalLink, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectView } from '#shared/unfold/unfold-contract'
import { BotPanelSection } from '../../bots/panel/BotPanelSection'
import { seeWords } from '../agents/tell-all'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { PanelNotice } from './PanelNotice'
import { formatFileSize } from '#shared/text/format-bytes'

/** What every agent of the project reads before it starts. */
export function ContextTab({
  projectId,
  onChooseProject
}: {
  projectId: string
  /** Absent while no folder is linked to it. */
  onChooseProject?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { output: project, problem } = useUnfoldAnswer('project', { id: projectId })
  useEffect(seeWords, [])
  if (!project) {
    return problem ? (
      <PanelNotice title={t('unfold.context.unread', 'The project could not be read')}>
        {problem}
      </PanelNotice>
    ) : (
      <DelayedLoadingStatus
        label={t('unfold.context.reading', 'Reading the project')}
        className="mx-4 my-5"
      />
    )
  }
  const { about } = project
  const says = about.brief.trim() || project.goal.trim()
  return (
    <div className="flex flex-col gap-3 px-1 py-2">
      <BotPanelSection title={t('unfold.context.brief', 'What every agent reads')}>
        <Body>
          {says ? (
            <CommentMarkdownAsync content={says} className="text-xs text-foreground/90" />
          ) : (
            t(
              'unfold.context.noBrief',
              'Nothing yet. Write in Unfold what an agent has to know about this project.'
            )
          )}
        </Body>
      </BotPanelSection>
      {project.notes.length > 0 ? (
        <BotPanelSection
          title={t('unfold.context.notes', 'Remembered')}
          summary={project.notes.length}
        >
          <Body>
            <ul className="flex list-disc flex-col gap-1 pl-4 marker:text-muted-foreground">
              {project.notes.map((note) => (
                <li key={note} className="text-foreground/90">
                  {note}
                </li>
              ))}
            </ul>
          </Body>
        </BotPanelSection>
      ) : null}
      {about.files.length > 0 ? (
        <BotPanelSection title={t('unfold.context.files', 'Files')} summary={about.files.length}>
          {about.files.map(({ name, bytes }) => (
            <div key={name} className="flex h-7 items-center gap-2 px-2 text-xs">
              <FileText className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-foreground">{name}</span>
              <span className="text-2xs tabular-nums text-muted-foreground">
                {formatFileSize(bytes)}
              </span>
            </div>
          ))}
        </BotPanelSection>
      ) : null}
      <InUnfold project={project} onChooseProject={onChooseProject} />
    </div>
  )
}

const Body = ({ children }: { children: ReactNode }): React.JSX.Element => (
  <div className="px-2 text-xs leading-relaxed text-muted-foreground">{children}</div>
)

function InUnfold({
  project,
  onChooseProject
}: {
  project: ProjectView
  onChooseProject?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const facts = [
    { name: t('unfold.context.project', 'Project'), value: project.name },
    { name: t('unfold.ticket.team', 'Team'), value: project.about.team },
    {
      name: t('unfold.context.repositories', 'Repositories'),
      value: project.about.repositories.join(', ')
    }
  ].filter(({ value }) => value)
  return (
    <BotPanelSection title={t('unfold.context.inUnfold', 'In Unfold')}>
      <dl className="flex flex-col gap-1 px-2 text-xs">
        {facts.map(({ name, value }) => (
          <div key={name} className="flex gap-3">
            <dt className="w-20 shrink-0 text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-1.5 px-2 pt-2">
        <Button
          variant="outline"
          size="xs"
          onClick={(event) => openAppHttpLink(project.page, { event })}
        >
          <ExternalLink />
          {t('unfold.context.open', 'Open in Unfold')}
        </Button>
        {onChooseProject ? (
          <Button variant="ghost" size="xs" onClick={onChooseProject}>
            {t('unfold.context.other', 'Another project')}
          </Button>
        ) : null}
      </div>
    </BotPanelSection>
  )
}
