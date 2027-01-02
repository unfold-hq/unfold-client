import { ProjectContext } from './ProjectContext'
import { useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import type { UnfoldTab } from '#shared/unfold/unfold-tabs'
import type { ConnectionView } from '#shared/unfold/unfold-contract'
import { useUnfoldFollowed, useUnfoldNow } from '../connection/use-unfold'
import { signInToUnfold } from '../connection/unfold-panel-route'
import { AddFolderButton } from '../project-sidebar/AddFolderButton'
import { useProjectSelection, type ShownProject } from '../project-sidebar/project-selection'
import { ChangesTab } from '../pointing/ChangesTab'
import { ContextTab } from './ContextTab'
import { PanelNotice } from './PanelNotice'
import { ProjectChoice } from './ProjectChoice'
import { TicketsTab } from './TicketsTab'
import { chooseUnfoldProject, useUnfoldProjectOf } from './unfold-project-of'
import { DesktopChats } from '../desktop-chats/DesktopChats'
import { WorkTab } from './WorkTab'

export default function ProjectPanel({ tab }: { tab: UnfoldTab }): React.JSX.Element {
  return tab === 'unfold-changes' ? <ChangesTab /> : <PanelOfUnfold tab={tab} />
}

type ProjectTab = Exclude<UnfoldTab, 'unfold-changes'>

/** The work, the tickets or the context of the project selected on the left. */
function PanelOfUnfold({ tab }: { tab: ProjectTab }): React.JSX.Element {
  const t = useTranslate()
  useUnfoldFollowed()
  const project = useProjectSelection(({ shown }) => shown)
  const hasProjects = useAppStoreKey('repos', (repos) => repos.length > 0)
  const phase = useUnfoldNow(({ state }) => state?.connection.phase)
  const problem = useUnfoldNow((now) => now.problem)
  if (tab === 'unfold-context' && project && phase !== 'ready') {
    return (
      <ProjectContext key={project.key}>
        {phase ? (
          <SignInNotice phase={phase} />
        ) : problem ? (
          <PanelNotice title={t('unfold.noAnswer', 'Unfold does not answer')}>
            {problem}
          </PanelNotice>
        ) : null}
      </ProjectContext>
    )
  }
  if (!phase) {
    return problem ? (
      <PanelNotice title={t('unfold.noAnswer', 'Unfold does not answer')}>{problem}</PanelNotice>
    ) : (
      <DelayedLoadingStatus label={t('unfold.reading', 'Reading Unfold')} className="mx-4 my-5" />
    )
  }
  if (phase !== 'ready') {
    return <SignInNotice phase={phase} />
  }
  if (!project || (!project.path && !project.unfold)) {
    return (
      <PanelNotice
        title={
          hasProjects
            ? t('unfold.noProject', 'Choose a project on the left')
            : t('unfold.noProjectYet', 'No project yet')
        }
        action={hasProjects ? undefined : <AddFolderButton />}
      >
        {hasProjects
          ? t('unfold.noProjectHint', 'Its work, tickets and context stand here.')
          : t(
              'unfold.noProjectYetHint',
              'Add a folder with your code. Its work, tickets and context stand here.'
            )}
      </PanelNotice>
    )
  }
  return <PanelOfProject key={project.key} project={project} tab={tab} />
}

function SignInNotice({ phase }: { phase: ConnectionView['phase'] }): React.JSX.Element {
  const t = useTranslate()
  const busy = phase === 'connecting' || phase === 'approving'
  return (
    <PanelNotice
      title={
        busy
          ? t('unfold.signingIn', 'Signing in to Unfold')
          : t('unfold.signIn', 'Sign in to Unfold')
      }
      action={
        <Button size="xs" onClick={signInToUnfold}>
          <Send />
          {busy ? t('unfold.signInContinue', 'Continue') : t('unfold.signInDo', 'Sign in')}
        </Button>
      }
    >
      {t(
        'unfold.signInHint',
        'The work, the tickets and the context of your project come from Unfold.'
      )}
    </PanelNotice>
  )
}

function PanelOfProject({
  project,
  tab
}: {
  project: ShownProject
  tab: ProjectTab
}): React.JSX.Element {
  const t = useTranslate()
  const { output: here, problem, alone } = useUnfoldProjectOf(project)
  const [choosing, setChoosing] = useState(false)
  // A folder without a repository, such as one with only notes, is seldom a project of Unfold.
  const cannotBe =
    here?.id === '' &&
    here.repository === '' &&
    here.choices.length > 0 &&
    !here.choices.some((choice) => choice.server)
  const wrap = (content: React.JSX.Element) =>
    tab === 'unfold-context' ? (
      <ProjectContext projectId={choosing ? undefined : here?.id}>{content}</ProjectContext>
    ) : (
      content
    )
  if (alone || (cannotBe && !choosing)) {
    return wrap(
      <PanelNotice
        title={t('unfold.alone', '{{name}} is not in Unfold', { name: project.name })}
        action={
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setChoosing(true)
              if (alone) {
                chooseUnfoldProject(project.key, '')
              }
            }}
          >
            {t('unfold.aloneChoose', 'Choose its project')}
          </Button>
        }
      >
        {t('unfold.aloneHint', 'You can work in it here. Tickets and agents come with a project.')}
      </PanelNotice>
    )
  }
  if (!here) {
    return wrap(
      problem ? (
        <PanelNotice title={t('unfold.noAnswer', 'Unfold does not answer')}>{problem}</PanelNotice>
      ) : (
        <DelayedLoadingStatus label={t('unfold.reading', 'Reading Unfold')} className="mx-4 my-5" />
      )
    )
  }
  if (!here.id || choosing) {
    return wrap(
      <ProjectChoice
        name={project.name}
        here={here}
        onChoose={(id) => {
          chooseUnfoldProject(project.key, id)
          setChoosing(false)
        }}
        onCancel={here.id ? () => setChoosing(false) : undefined}
      />
    )
  }
  if (tab === 'unfold-context') {
    return wrap(
      <ContextTab
        projectId={here.id}
        onChooseProject={project.path ? () => setChoosing(true) : undefined}
      />
    )
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
      <DesktopChats id={here.id} repo={project.repoId} />
      {tab === 'unfold-work' ? (
        <WorkTab
          projectId={here.id}
          onShowTickets={() => appStoreActions.setRightSidebarTab('unfold-tickets')}
        />
      ) : (
        <TicketsTab project={project} projectId={here.id} />
      )}
    </div>
  )
}
