import { ReviewsButton } from '../../reviews/ReviewsHost'
import type { Transfer } from './LeadLibrary'
import { useVisibleThreadReviews } from '../../sidebar/threads/unified/use-visible-thread-reviews'
import { useDesktopChatSync } from '../desktop-chats/sync'
import {
  useDesktopMeasurements,
  useDesktopFrameSamples,
  desktopAction
} from '../desktop-measurements'
import { appStoreActions } from '@/store/actions'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectMark } from './ProjectMark'
import { ProjectSplit } from './ProjectSplit'
import HiddenProjectsSection from '../../sidebar/hidden-projects/HiddenProjectsSection'
import { SidebarLoadingStatus } from '../../sidebar/SidebarLoadingStatus'
import { setVisibleWorktreeShortcutTargets } from '../../sidebar/worktree-list/listing/visible-worktrees'
import { SidebarWorktreeListDialogs } from '../../sidebar/worktree-list/rows/ProjectGroupDialogs'
import { handleOpenWorktreeVisibility } from '../../sidebar/worktree-list/rows/project-header-commands'
import { useProjectGroupDialogs } from '../../sidebar/worktree-list/rows/use-project-group-dialogs'
import { CustomSnoozeDialogHost } from '../../sidebar/threads/snooze/CustomSnoozeDialog'
import { finishCustomSnooze } from '../../sidebar/threads/snooze/custom-snooze-request'
import { useAdvanceAfterSnooze } from '../../sidebar/threads/snooze/use-advance-after-snooze'
import {
  EVERY_HEADING_OPEN,
  splitSectionRows
} from '../../sidebar/threads/unified/unified-thread-rows'
import {
  useUnifiedThreadActions,
  type UnifiedThreadActions
} from '../../sidebar/threads/unified/unified-threads-store'
import { useListedThreads } from '../../sidebar/threads/unified/use-listed-threads'
import { useThreadListReveal } from '../../sidebar/threads/unified/use-thread-list-reveal'
import { useThreadListRows } from '../../sidebar/threads/unified/use-thread-list-rows'
import {
  useThreadFocus,
  useThreadListShortcuts
} from '../../sidebar/threads/unified/use-thread-list-shortcuts'
import { takeAddedFolder, useAddedFolder } from './find-folder'
import { LeftSessions } from './LeftSessions'
import { followRemovedFolders } from './listed-in-unfold'
import { NoProjectYet } from './NoProjectYet'
import { RunningSessions } from './RunningSessions'
import { ProjectList } from './ProjectList'
import { MyAttention } from './MyAttention'
import type { ChatSeed } from './ChatFrom'
import { LeadButton, ProjectLead } from './ProjectLead'
import { leadProjectOf, useStage, putAway } from '../agents/stage'
import { useLeadSession } from './lead-session'
import { ProjectSessions, belongsTo } from './ProjectSessions'
import {
  keepListed,
  rememberSession,
  selectProject,
  showProject,
  useProjectSelection,
  type ListedProject
} from './project-selection'
import {
  NO_PROJECT,
  projectNameOf,
  sidebarProjects,
  type SidebarProject,
  type ThreadLine
} from './project-rows'
import { openProjectsWith } from './show-in-project'
import { useOpenProject } from './use-open-project'
import { useProjectsOfUnfold } from './use-projects-of-unfold'

const noInboxActions = new Map<string, never>()
const nothing = (): void => {}
const isThreadLine = (row: { kind: string }): row is ThreadLine => row.kind === 'thread'

export default function ProjectSidebar({
  visible,
  onRevealReady
}: {
  visible: boolean
  onRevealReady?: () => void
}): React.JSX.Element {
  const actions = useUnifiedThreadActions()
  const saved = useAppStoreKey('settings', useShallow(unifiedSidebarView))
  const view = useMemo<UnifiedSidebarView | null>(
    () => saved && { ...saved, threadGroupBy: 'repo', projectName: false },
    [saved]
  )
  return actions && view ? (
    <Projects actions={actions} view={view} visible={visible} onRevealReady={onRevealReady} />
  ) : (
    <SidebarLoadingStatus section="workspaces" />
  )
}

function asListed(project: SidebarProject): ListedProject {
  const { key, heading, unfold, repoIds } = project
  return {
    key,
    name: heading?.label ?? unfold?.name ?? '',
    title: projectNameOf(project) ?? '',
    repoId: heading?.repo?.id ?? null,
    path: heading?.repo?.path ?? null,
    unfold,
    repoIds
  }
}

function useFollowedProject(
  projects: readonly SidebarProject[],
  frontKey: string | undefined,
  showsFront: boolean
): SidebarProject | undefined {
  const selectedKey = useProjectSelection((state) => state.projectKey)
  const activeRepoId = useAppStoreFields(
    ['activeWorktreeId', 'worktreesByRepo'],
    ({ activeWorktreeId, worktreesByRepo }) =>
      activeWorktreeId
        ? (Object.entries(worktreesByRepo).find(([, own]) =>
            own.some(({ id }) => id === activeWorktreeId)
          )?.[0] ?? null)
        : null
  )
  const front = useMemo(
    () =>
      projects.find(({ threads }) => threads.some((line) => line.key === frontKey)) ??
      projects.find(({ repoIds }) => activeRepoId !== null && repoIds.has(activeRepoId)),
    [projects, frontKey, activeRepoId]
  )
  const openedKey = frontKey ?? activeRepoId
  const followed = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    // While the start page covers it, the project the user picked stays; leaving the page follows again.
    if (!showsFront) {
      followed.current = undefined
    } else if (front && followed.current !== openedKey) {
      followed.current = openedKey
      selectProject(front.key)
    }
  }, [front, openedKey, showsFront])
  useEffect(() => {
    if (front && frontKey) {
      rememberSession(front.key, frontKey)
    }
  }, [front, frontKey])
  const project = projects.find(({ key }) => key === selectedKey) ?? projects[0]
  useEffect(() => {
    if (project) {
      const { title: _title, repoIds: _repoIds, ...shown } = asListed(project)
      showProject(shown)
    }
  }, [project])
  return project
}

function Projects({
  actions,
  view,
  visible,
  onRevealReady
}: {
  actions: UnifiedThreadActions
  view: UnifiedSidebarView
  visible: boolean
  onRevealReady?: () => void
}): React.JSX.Element {
  const [choosing, setChoosing] = useState(false)
  useDesktopMeasurements()
  useDesktopFrameSamples()
  const profile = useAppStoreKey('activeOrcaProfileId')
  useDesktopChatSync(profile)
  useLayoutEffect(() => () => finishCustomSnooze(null), [profile])
  const [offer, setOffer] = useState<Transfer>()
  const continueRef = useRef<((seed: ChatSeed) => void) | null>(null)
  const [scrollPositions] = useState(() => new Map<string, number>())
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const list = useListedThreads('repo', false)
  const { build, folded, frontKey } = useThreadListRows(list, view)
  const { repos, projectGroups, repoMap, records, namesHomeHosts } = list
  const rows = useMemo(() => build(EVERY_HEADING_OPEN, { uncapped: true }), [build])
  const {
    projects: inApp,
    left,
    snoozed,
    done
  } = useMemo(() => {
    const sections = splitSectionRows(rows)
    return {
      ...sidebarProjects(sections.listed),
      snoozed: sections.snoozed.filter(isThreadLine),
      done: sections.done.filter(isThreadLine)
    }
  }, [rows])
  const { projects, more } = useProjectsOfUnfold(inApp)
  useVisibleThreadReviews(scroller, null, null, visible && view.reviews ? projects : null)
  const addedFolder = useAddedFolder()
  useEffect(() => takeAddedFolder(addedFolder, projects), [projects, addedFolder])
  useEffect(() => {
    const listed = projects.map(asListed)
    followRemovedFolders(useProjectSelection.getState().listed, listed)
    keepListed(listed)
  }, [projects])
  const { revealedKey } = useThreadListReveal({
    visibleRows: rows,
    build,
    groupBy: 'repo',
    folded: EVERY_HEADING_OPEN,
    frontKey,
    scroller,
    snoozedScroller: scroller,
    doneScroller: scroller,
    list
  })
  useEffect(() => onRevealReady?.(), [onRevealReady])
  const startCoversWorkspace = useAppStoreFields(
    ['activeView', 'activePendingCreationId', 'pendingWorktreeCreations', 'startPages'],
    selectWorktreeCreationSurfaceShown
  )
  const marksCurrent =
    useAppStoreKey('activeView', (activeView) => activeView === 'terminal') && !startCoversWorkspace
  const project = useFollowedProject(projects, frontKey, marksCurrent)
  const steppable = useMemo(
    () => (project?.threads ?? []).flatMap(({ thread }) => (thread.saved ? [] : [thread])),
    [project]
  )
  useThreadListShortcuts({
    scroller,
    threads: steppable,
    selectedKey: frontKey,
    open: actions.open
  })
  const visited = useLeadSession((state) => state.visited)
  const active = useStage((state) => leadProjectOf(state.order[0] ?? ''))
  const openThread: UnifiedThreadActions['open'] = (thread) => {
    const id = useStage.getState().order[0]
    if (id && leadProjectOf(id)) {
      putAway(id)
    }
    return actions.open(thread)
  }
  const rowActions = useThreadFocus(
    rows,
    useAdvanceAfterSnooze(
      { ...actions, open: openThread },
      steppable,
      marksCurrent ? frontKey : undefined
    )
  )
  const openProject = useOpenProject(actions)
  useEffect(
    () =>
      openProjectsWith((projectKey) => {
        const target = projects.find(({ key }) => key === projectKey)
        if (target) {
          openProject(target)
        }
      }),
    [projects, openProject]
  )
  useLayoutEffect(() => {
    setVisibleWorktreeShortcutTargets(
      projects.map((target) => ({ id: target.key, open: () => openProject(target) }))
    )
  }, [projects, openProject, steppable])
  const groupDialogs = useProjectGroupDialogs({ repos, repoMap, projectGroups })
  return (
    <>
      <CustomSnoozeDialogHost />
      <SidebarWorktreeListDialogs
        dialogs={groupDialogs}
        repos={repos}
        suppressExternalWorktreeInboxRepoKey={null}
        setSuppressExternalWorktreeInboxRepoKey={nothing}
        newExternalWorktreeInboxActionState={noInboxActions}
        onConfirmSuppressExternalWorktreeInbox={nothing}
        onOpenWorktreeVisibility={handleOpenWorktreeVisibility}
      />
      {projects
        .filter((item) => visited.includes(item.key))
        .map((item) => (
          <ProjectLead
            offer={offer}
            setOffer={setOffer}
            peers={projects}
            from={(seed) => {
              if (project?.key === item.key) {
                continueRef.current?.(seed)
              }
            }}
            key={JSON.stringify([profile, item.key])}
            project={{
              ...item,
              threads: [
                ...item.threads,
                ...snoozed.filter(belongsTo(item)),
                ...done.filter(belongsTo(item))
              ]
            }}
            actions={rowActions}
          />
        ))}
      {project && (
        <ProjectHeader
          project={project}
          choosing={choosing}
          onToggle={() => setChoosing(!choosing)}
        />
      )}
      <ProjectSplit
        enabled={!!project && choosing}
        projects={
          (!project || choosing) && (
            <>
              <ProjectList
                projects={projects}
                more={more}
                selectedKey={project?.key}
                snoozed={snoozed}
                showActivity={view.status}
                records={records}
                projectGroups={projectGroups}
                groupDialogs={groupDialogs}
                onOpen={(target) => {
                  const done = desktopAction('project', target.unfold?.server)
                  setChoosing(false)
                  openProject(target)
                  done()
                }}
              >
                <RunningSessions
                  projects={projects}
                  onOpen={(thread) => {
                    setChoosing(false)
                    openThread(thread)
                  }}
                />
                <MyAttention
                  projects={projects}
                  actions={rowActions}
                  onOpen={(target) => {
                    setChoosing(false)
                    selectProject(target.key)
                    appStoreActions.setRightSidebarOpen(true)
                    appStoreActions.setRightSidebarTab('unfold-work')
                  }}
                />
              </ProjectList>
              <HiddenProjectsSection />
            </>
          )
        }
      >
        {project ? (
          <ProjectSessions
            continueRef={continueRef}
            key={project.key}
            project={project}
            snoozed={snoozed}
            done={done}
            records={records}
            view={view}
            visible={visible}
            folds={folded}
            namesHomeHosts={namesHomeHosts}
            actions={rowActions}
            frontKey={!active && marksCurrent ? frontKey : undefined}
            revealedKey={revealedKey}
            scrollerRef={setScroller}
            scrollPositions={scrollPositions}
          />
        ) : (
          <>
            <NoProjectYet />
            <ReviewsButton />
          </>
        )}
      </ProjectSplit>
      <LeftSessions
        lines={left}
        view={view}
        folds={folded}
        namesHomeHosts={namesHomeHosts}
        actions={rowActions}
      />
    </>
  )
}

function ProjectHeader({
  project,
  choosing,
  onToggle
}: {
  project: SidebarProject
  choosing: boolean
  onToggle: () => void
}) {
  const t = useTranslate()
  return (
    <div className="@container/project-header flex shrink-0 items-center gap-1 px-2 py-1.5">
      <Button
        variant="ghost-inset"
        size="sm"
        className="h-auto min-h-8 min-w-0 flex-1 justify-start text-left whitespace-normal"
        aria-expanded={choosing}
        data-project-switcher=""
        onClick={onToggle}
      >
        <ProjectMark project={project} />
        <span className="min-w-0 text-sm font-semibold wrap-anywhere">
          {projectNameOf(project) ?? t('startPage.noProject', 'No project')}
        </span>
        <ChevronDown className={choosing ? 'rotate-180' : ''} />
      </Button>
      {project.key !== NO_PROJECT && <LeadButton project={project} />}
    </div>
  )
}
