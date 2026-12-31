import { useMemo, useRef } from 'react'
import { FolderTree } from 'lucide-react'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useShortcutKeyDetails } from '@/lib/keyboard/useShortcutLabel'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProjectGroup } from '#shared/project/groups/project-group-types'
import type { Repo } from '#shared/repository/repo-types'
import {
  askToRemoveProject,
  handleOpenRepoSettings,
  handleOpenWorktreeVisibility
} from '../../sidebar/worktree-list/rows/project-header-commands'
import {
  RepoHeaderMenuScope,
  RepoHeaderProjectActionsMenu
} from '../../sidebar/worktree-list/rows/repo-header-project-actions'
import type { ProjectGroupDialogs } from '../../sidebar/worktree-list/rows/use-project-group-dialogs'
import { useRepoHeaderProjectActions } from '../../sidebar/worktree-list/viewport/use-repo-header-project-actions'
import { openHeaderCreateComposer } from '@/lib/workspace/creation/header-create-workspace-target'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { worstThreadMark } from '../../sidebar/threads/unified/thread-mark'
import { ThreadMarkGlyph } from '../../sidebar/threads/unified/ThreadMarkGlyph'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'
import { useUnfoldNow } from '../connection/use-unfold'
import { ProjectMark } from './ProjectMark'
import { FolderlessRowMenu } from './FolderlessRowMenu'
import { listUnfoldProject } from './listed-in-unfold'
import { MoreInUnfold } from './MoreInUnfold'
import { projectNameOf, withoutFolder, type SidebarProject } from './project-rows'
import { useProjectSelection } from './project-selection'
import { ROW_MENU_CLASS } from './row-menu-class'
import { useRowGlide } from './use-row-glide'

const NUMBER_KEYS = 9

/** The question names the project as its row does, not as its folder. */
const askByItsShownName = (repo: Repo): void =>
  askToRemoveProject(
    repo,
    useProjectSelection.getState().listed.find(({ repoIds }) => repoIds.has(repo.id))?.title ??
      repo.displayName
  )

/** Every project on one line, with the one thing in it that asks for the user. */
export function ProjectList({
  projects,
  more,
  selectedKey,
  records,
  projectGroups,
  groupDialogs,
  onOpen
}: {
  projects: readonly SidebarProject[]
  more: readonly SidebarProject[]
  selectedKey: string | undefined
  records: ThreadRecords
  projectGroups: readonly ProjectGroup[]
  groupDialogs: ProjectGroupDialogs
  onOpen: (project: SidebarProject) => void
}): React.JSX.Element {
  const t = useTranslate()
  const root = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => {
    const seen = new Set<string>()
    const shared = new Set<string>()
    for (const { unfold } of projects) {
      if (!unfold) {
        continue
      }
      if (seen.has(unfold.id)) {
        shared.add(unfold.id)
      }
      seen.add(unfold.id)
    }
    return projects.map(({ unfold, key }) => ({
      line: unfold && !shared.has(unfold.id) ? withoutFolder(unfold).key : key,
      shared: unfold && shared.has(unfold.id)
    }))
  }, [projects])
  useRowGlide(root, lines.map(({ line }) => line).join('\n'))
  const modifiers = useShortcutKeyDetails('workspace.selectByIndex').keys.slice(0, -1)
  const settings = useAppStoreKey(
    'settings',
    useShallow((value) => ({ worktreeVisibilityDefaults: value?.worktreeVisibilityDefaults }))
  )
  const actions = useRepoHeaderProjectActions(
    {
      handleOpenRepoSettings,
      handleOpenWorktreeVisibility,
      handleCreateGroupFromRepo: groupDialogs.handleCreateGroupFromRepo,
      handleMoveProjectToGroup: groupDialogs.handleMoveProjectToGroup,
      handleRemoveProjectFromGroup: groupDialogs.handleRemoveProjectFromGroup,
      handleRemoveProject: askByItsShownName,
      handleCreateForRepo: openHeaderCreateComposer
    },
    settings
  )
  const grouped = projects.some((row) => row.unfold?.server)
  const waitingIn = useUnfoldNow(({ state }) => state?.projects)
  const waitingById = useMemo(
    () => new Map(waitingIn?.map(({ id, waiting }) => [id, waiting])),
    [waitingIn]
  )
  return (
    <div
      ref={root}
      data-project-list=""
      className="worktree-sidebar-scrollbar max-h-2/5 shrink-0 overflow-x-hidden overflow-y-auto px-1.5 pb-1.5"
    >
      {projects.map((project, index) => {
        const { heading, group, key, unfold } = project
        const label = projectNameOf(project) ?? t('startPage.noProject', 'No project')
        const { line, shared } = lines[index]!
        const folder = shared ? heading?.label : undefined
        const waiting = unfold ? (waitingById.get(unfold.id) ?? 0) : 0
        const mark = worstThreadMark(
          project.threads.map(({ thread }) => thread),
          records
        )
        const selected = key === selectedKey
        const hasMenu = heading?.repo !== undefined || unfold !== undefined
        const row = (
          <button
            type="button"
            data-project-row={key}
            aria-current={selected || undefined}
            onClick={() => onOpen(project)}
            className={cn(
              'active:bg-worktree-sidebar-accent',
              'flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[13px] outline-none',
              'transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring motion-reduce:transition-none',
              selected
                ? 'bg-worktree-sidebar-accent font-semibold text-foreground'
                : 'text-foreground/85 hover:bg-worktree-sidebar-accent/60 hover:text-foreground'
            )}
          >
            <ProjectMark project={project} />
            <span className="min-w-0 flex-1 truncate">
              {label}
              {folder ? (
                <span className="ml-1.5 font-normal text-muted-foreground">{folder}</span>
              ) : null}
            </span>
            <span
              className={cn(
                'flex items-center gap-1.5 group-hover/project-row:hidden',
                'group-has-[[data-state=open]]/project-row:hidden'
              )}
            >
              {waiting > 0 ? (
                <span
                  className="text-2xs font-normal text-status-warning-text tabular-nums"
                  title={t('unfold.projects.waiting', 'Waits for you: {{count}}', {
                    count: waiting
                  })}
                >
                  {waiting}
                </span>
              ) : null}
              {mark ? <ThreadMarkGlyph mark={mark} quiet /> : null}
            </span>
            {index < NUMBER_KEYS && modifiers.length > 0 ? (
              <span className={cn('hidden group-hover/project-row:inline-flex', hasMenu && 'mr-6')}>
                <ShortcutKeyCombo size="chip" keys={[...modifiers, String(index + 1)]} />
              </span>
            ) : null}
          </button>
        )
        return (
          <div key={line} data-glide-key={line} className="group/project-row relative">
            {grouped && (index === 0 || unfold?.server !== projects[index - 1]?.unfold?.server) ? (
              <div className="px-2 pt-2 pb-1 text-2xs font-medium text-muted-foreground wrap-anywhere">
                {unfold?.server
                  ? new URL(unfold.server).host
                  : t('unfold.localProjects', 'Local projects')}
              </div>
            ) : null}
            {group && group.key !== projects[index - 1]?.group?.key ? (
              <div className="flex h-6 items-center gap-1.5 px-2 text-2xs font-medium text-muted-foreground">
                <FolderTree className="size-3" />
                <span className="truncate">{group.label}</span>
              </div>
            ) : null}
            {heading?.repo ? (
              <RepoHeaderMenuScope
                repo={heading.repo}
                hostRepos={heading.hostRepos}
                label={label}
                projectGroups={projectGroups}
                actions={actions}
              >
                {row}
                <span className={ROW_MENU_CLASS}>
                  <RepoHeaderProjectActionsMenu
                    repo={heading.repo}
                    hostRepos={heading.hostRepos}
                    label={label}
                    projectGroups={projectGroups}
                    actions={actions}
                  />
                </span>
              </RepoHeaderMenuScope>
            ) : unfold ? (
              <FolderlessRowMenu unfold={unfold}>{row}</FolderlessRowMenu>
            ) : (
              row
            )}
          </div>
        )
      })}
      <MoreInUnfold
        projects={more}
        onOpen={(project) => {
          if (project.unfold) {
            listUnfoldProject(project.unfold, true)
          }
          onOpen(project)
        }}
      />
    </div>
  )
}
