import { ReviewsButton } from '../../reviews/ReviewsHost'
import { openNativeChatSubagent } from '@/lib/agent-session/navigation/native-chat-open-subagent'
import { useSessionScroll, useSessionSwitch } from './use-session-list'
import { desktopAction } from '../desktop-measurements'
import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref
} from 'react'
import { useChatSources } from './chat-sources'
import type { ChatSeed } from './ChatFrom'
import { ProjectChatSources, SelectChat } from './ProjectChatSources'
import { useLeadConnection } from './ProjectLeadConversation'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { ProjectChatToolbar } from './ProjectChatToolbar'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { ListChecks, ChevronRight } from 'lucide-react'
import { CollapsePresence } from '@/components/ui/collapse'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { ThreadListWorkspaceRow } from '../../sidebar/threads/unified/UnifiedThreadListLines'
import { ThreadPlace } from '../../sidebar/threads/unified/ThreadRowLines'
import { UnifiedThreadRow } from '../../sidebar/threads/unified/UnifiedThreadRow'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'
import {
  ARCHIVED_GROUP_KEY,
  SNOOZED_GROUP_KEY
} from '../../sidebar/threads/unified/unified-thread-rows'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { PendingWorktreeRow } from '../../sidebar/worktree-list/rows/PendingWorktreeRow'
import { ticketOfSession } from '../session-tickets'
import { FolderMenuItems } from './FolderMenuItems'
import { NoFolderYet } from './NoFolderYet'
import { renderSessionAgentActivity } from './SidebarAgentActivity'
import { ProjectFolderSection } from './ProjectFolderSection'
import { ProjectActivity } from './ProjectActivity'
import { startInFolder } from './start-in-folder'
import {
  ancestry,
  moveProjectFolder,
  addProjectFolder,
  NO_PROJECT_FOLDERS,
  placeSession
} from './project-folders'
import {
  lacksFolder,
  NO_PROJECT,
  projectNameOf,
  sessionKeysOf,
  projectSessionTree,
  threadsByFolder,
  type SidebarProject,
  type ThreadLine
} from './project-rows'
import { SessionTicketMark } from './SessionTicketMark'
import { useSessionDrag, useSessionDrop } from './session-drag'
import { useRowGlide } from './use-row-glide'
import { useSessionTicketKeys } from './use-session-ticket-keys'

export const belongsTo =
  (project: SidebarProject) =>
  ({ thread }: ThreadLine): boolean =>
    project.key === NO_PROJECT
      ? thread.repo === null || thread.repo === undefined
      : project.repoIds.has(thread.worktree.repoId)

export { ScopedProjectSessions as ProjectSessions }

function ScopedProjectSessions(props: Omit<Parameters<typeof ProjectSessions>[0], 'scope'>) {
  const profile = useAppStoreKey('activeOrcaProfileId')
  const connection = useLeadConnection(props.project.unfold?.id)
  const scope = JSON.stringify([
    'chat-sources',
    profile,
    props.project.key,
    props.project.unfold?.id,
    connection?.server,
    connection?.phase === 'ready' ? connection.user : null
  ])
  return <ProjectSessions key={scope} {...props} scope={scope} />
}

function matchingChats(search: string | null, threads: readonly ThreadLine[], t: Translate) {
  const query = search?.trim().toLocaleLowerCase()
  return query
    ? threads.filter(({ thread }) =>
        threadRowTitle(thread, thread.worktree.displayName, t).toLocaleLowerCase().includes(query)
      )
    : null
}

function ProjectSessions({
  continueRef,
  scope,
  project,
  snoozed,
  done,
  records,
  view,
  visible,
  folds,
  namesHomeHosts,
  actions,
  frontKey,
  revealedKey,
  scrollPositions,
  scrollerRef
}: {
  continueRef: Ref<(seed: ChatSeed) => void>
  scope: string
  project: SidebarProject
  /** Of every project; only this one's are drawn. */
  snoozed: readonly ThreadLine[]
  done: readonly ThreadLine[]
  records: ThreadRecords
  view: UnifiedSidebarView
  visible: boolean
  folds: ReadonlySet<string>
  namesHomeHosts: boolean
  actions: UnifiedThreadActions
  /** Undefined while the start page covers the session behind it. */
  frontKey: string | undefined
  revealedKey: string | null
  scrollPositions: Map<string, number>
  scrollerRef: Ref<HTMLDivElement>
}): React.JSX.Element {
  const t = useTranslate()
  const [search, setSearch] = useState<string | null>(null)
  const [seed, from] = useState<ChatSeed | null>(null)
  const [selection, select] = useState<string[] | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  const listRef = useSessionScroll(project.key, scrollPositions)
  const own = useAppStoreKey(
    'settings',
    (settings) => settings?.projectFolders?.[project.key] ?? NO_PROJECT_FOLDERS
  )
  const tickets = useAppStoreKey('settings', (settings) => settings?.sessionTickets)
  const { byFolder, loose } = useMemo(
    () => threadsByFolder(project.threads, own, records),
    [project.threads, own, records]
  )
  const aside = useMemo(
    () => ({
      snoozed: snoozed.filter(belongsTo(project)),
      done: done.filter(belongsTo(project))
    }),
    [snoozed, done, project]
  )
  useImperativeHandle(continueRef, () => from, [from])
  const contextProject = {
    ...project,
    threads: [...project.threads, ...aside.snoozed, ...aside.done]
  }
  const links = useChatSources(scope, contextProject.threads, records, frontKey)
  const tree = useMemo(
    () => projectSessionTree(own.folders, { byFolder, loose }),
    [own.folders, byFolder, loose]
  )
  const matches = matchingChats(search, contextProject.threads, t)
  useRowGlide(listRef, tree.order)
  const beginSwitch = useSessionSwitch(frontKey, project.unfold?.server)
  useSessionTicketKeys(project.key, project.threads, records)
  const label = projectNameOf(project) ?? t('startPage.noProject', 'No project')
  const place = (keys: readonly string[], folderId: string | null): void =>
    placeSession(project.key, keys, folderId)
  const newFolder = (keys?: readonly string[], parentId?: string): void => {
    setSearch(null)
    desktopAction('folder_create', project.unfold?.server)()
    setNaming(
      addProjectFolder(project.key, t('unfold.folders.untitled', 'New folder'), keys?.[0], parentId)
    )
  }
  const drop = useSessionDrop(project.key, (keys) => place(keys, null))
  // The project's own checkout goes without saying; only a copy of it is worth a second line.
  const shortView = useMemo(() => ({ ...view, workspaceName: false }), [view])

  const renderThread = (line: ThreadLine): ReactNode => {
    const keys = sessionKeysOf(line.thread, records)
    const folderId = keys.map((key) => own.placed[key]).find(Boolean) ?? null
    const folderPath =
      (line.archived || matches) && folderId
        ? ancestry(own.folders, folderId)
            .map((folder) => folder.name)
            .join(' / ')
        : undefined
    if (selection && !line.archived && !line.snoozed && !line.thread.plainTerminal) {
      return <SelectChat key={line.key} selection={selection} select={select} line={line} />
    }
    const open = (target: ThreadLine['thread']) => {
      beginSwitch(line.key)
      setSearch(null)
      actions.open(target)
    }
    const ticket = ticketOfSession(tickets, keys, line.thread.worktree.id)
    return (
      <SessionRow key={line.key} rowKey={line.key} projectKey={project.key} sessionKeys={keys}>
        <UnifiedThreadRow
          dense
          thread={line.thread}
          archived={line.archived}
          folderPath={folderPath}
          snoozed={line.snoozed}
          namesHomeHosts={namesHomeHosts}
          actions={actions}
          onSelectThread={() => {
            openNativeChatSubagent(line.thread.paneKey, null)
            open(line.thread)
          }}
          selected={line.key === frontKey}
          revealed={line.key === revealedKey}
          view={line.thread.worktree.isMainWorktree ? shortView : view}
          renderActivity={(thread, title, disclosure) =>
            renderSessionAgentActivity(thread, title, disclosure, open)
          }
          about={
            ticket && {
              mark: <SessionTicketMark ticket={ticket} />,
              title: ticket.title,
              place: ticket.identifier ? <ThreadPlace name={ticket.identifier} /> : undefined
            }
          }
          moreMenuItems={
            line.archived || line.snoozed ? undefined : (
              <>
                {!line.thread.plainTerminal && project.key !== NO_PROJECT && (
                  <ContextMenuItem onSelect={() => select([line.key])}>
                    <ListChecks />
                    {t('unfold.from.select', 'Select chats')}
                  </ContextMenuItem>
                )}
                <FolderMenuItems
                  folders={own.folders}
                  folderId={folderId}
                  onMove={(id) => place(keys, id)}
                  onNewFolder={() => newFolder(keys)}
                />
              </>
            )
          }
        />
      </SessionRow>
    )
  }

  const renderFolders = (parentId?: string): ReactNode =>
    (tree.children.get(parentId) ?? []).map((folder) => (
      <ProjectFolderSection
        server={project.unfold?.server}
        key={folder.id}
        projectKey={project.key}
        folder={folder}
        threads={tree.subtree.get(folder.id) ?? []}
        folders={own.folders}
        hasChildren={tree.children.has(folder.id)}
        onStart={(surface) => void startInFolder(project, folder.id, surface)}
        onNew={() => newFolder(undefined, folder.id)}
        onMove={(target) => moveProjectFolder(project.key, folder.id, target)}
        records={records}
        showActivity={view.status}
        onOpen={actions.open}
        naming={naming === folder.id}
        onNamingChange={(on) => setNaming(on ? folder.id : null)}
        onDropSession={(keys) => place(keys, folder.id)}
      >
        {() => (
          <>
            {renderFolders(folder.id)}
            {(byFolder.get(folder.id) ?? []).map(renderThread)}
          </>
        )}
      </ProjectFolderSection>
    ))
  const isEmpty =
    project.threads.length === 0 &&
    own.folders.length === 0 &&
    !project.others.some(({ kind }) => kind === 'pending' || project.key === NO_PROJECT)
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-project-sessions={project.key}>
      <ProjectChatToolbar
        project={project}
        label={label}
        search={search}
        setSearch={setSearch}
        first={matches?.[0]}
        open={actions.open}
        newFolder={newFolder}
        select={select}
        from={from}
      />
      <ProjectChatSources
        key={seed ? JSON.stringify([seed.question, seed.sources.map((row) => row.key)]) : 'closed'}
        links={links}
        project={contextProject}
        frontKey={frontKey}
        actions={actions}
        seed={seed}
        from={from}
        selection={selection}
        select={select}
        own={own}
        records={records}
      />
      <div
        ref={scrollerRef}
        data-unified-thread-list=""
        data-thread-workspaces=""
        className="worktree-sidebar-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-1.5 pb-2"
      >
        <div ref={listRef}>
          {matches ? (
            matches.length ? (
              matches.map(renderThread)
            ) : (
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t('unfold.sessions.noMatches', 'No matching chats')}
              </p>
            )
          ) : (
            <>
              {renderFolders()}
              <div
                {...drop.handlers}
                data-unfold-sessions=""
                className={cn(
                  'rounded-lg transition-colors duration-150 motion-reduce:transition-none',
                  own.folders.length > 0 && 'min-h-6 pt-1',
                  drop.over && 'bg-worktree-sidebar-accent/60'
                )}
              >
                {project.others.map((line) =>
                  line.kind === 'pending' ? (
                    <div key={line.key} className="pb-1">
                      <PendingWorktreeRow
                        layout="threads"
                        creationId={line.creationId}
                        repoName={label}
                      />
                    </div>
                  ) : line.kind === 'workspace' && project.key === NO_PROJECT ? (
                    <ThreadListWorkspaceRow
                      wslMark={null}
                      key={line.key}
                      worktree={line.worktree}
                      repo={undefined}
                      namesHomeHosts={namesHomeHosts}
                      selected={false}
                      revealed={line.key === revealedKey}
                      ungrouped
                    />
                  ) : null
                )}
                {own.folders.length > 0 && loose.length > 0 && (
                  <h3 className="px-2 pt-3 pb-1.5 text-xs font-medium text-muted-foreground">
                    {t('unfold.sessions.other', 'Other chats')}
                  </h3>
                )}
                {loose.map(renderThread)}
              </div>
            </>
          )}
        </div>
        {!matches && (
          <>
            {lacksFolder(project) && project.unfold ? (
              <NoFolderYet unfold={project.unfold} />
            ) : isEmpty ? (
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t('unfold.sessions.none', 'No sessions in this project yet.')}
              </p>
            ) : null}
            <AsideSection
              foldKey={SNOOZED_GROUP_KEY}
              title={t('threads.snooze.section', 'Snoozed')}
              open={visible && folds.has(SNOOZED_GROUP_KEY)}
              lines={aside.snoozed}
              renderThread={renderThread}
            />
            <AsideSection
              foldKey={ARCHIVED_GROUP_KEY}
              title={t('threads.done', 'Resolved')}
              open={visible && folds.has(ARCHIVED_GROUP_KEY)}
              lines={aside.done}
              renderThread={renderThread}
            />
          </>
        )}
      </div>
      {project.key === NO_PROJECT ? (
        <ReviewsButton />
      ) : (
        <ProjectActivity
          name={label}
          repoIds={project.repoIds}
          onOpen={actions.open}
          folderPath={(thread) => {
            const id = sessionKeysOf(thread, records)
              .map((key) => own.placed[key])
              .find(Boolean)
            return ancestry(own.folders, id)
              .map((folder) => folder.name)
              .join(' / ')
          }}
        />
      )}
    </div>
  )
}

let warmed = false
function warmReopener() {
  if (warmed) {
    return
  }
  warmed = true
  void import('../../sidebar/threads/reopen-thread').catch(() => {
    warmed = false
  })
}

function SessionRow({
  rowKey,
  projectKey,
  sessionKeys,
  children
}: {
  rowKey: string
  projectKey: string
  sessionKeys: readonly string[]
  children: ReactNode
}): React.JSX.Element {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancelWarm = () => clearTimeout(timer.current)
  const warmOnIntent = () => {
    cancelWarm()
    timer.current = setTimeout(warmReopener, 75)
  }
  useLayoutEffect(() => () => clearTimeout(timer.current), [])
  const drag = useSessionDrag(projectKey, sessionKeys)
  return (
    <div
      data-thread-list-row={rowKey}
      data-glide-key={rowKey}
      onPointerEnter={warmOnIntent}
      onPointerLeave={cancelWarm}
      onPointerDown={warmReopener}
      onFocus={warmReopener}
      className={cn(
        'active:bg-worktree-sidebar-accent rounded-lg transition-opacity duration-150 motion-reduce:transition-none',
        drag.dragging && 'opacity-40'
      )}
      {...drag.handlers}
    >
      {children}
    </div>
  )
}

export function AsideSection({
  foldKey,
  title,
  open,
  lines,
  renderThread
}: {
  foldKey: string
  title: string
  open: boolean
  lines: readonly ThreadLine[]
  renderThread: (line: ThreadLine) => ReactNode
}): React.JSX.Element | null {
  if (lines.length === 0) {
    return null
  }
  return (
    <div className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => appStoreActions.toggleCollapsedGroup(foldKey)}
        className="flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
      >
        <ChevronRight
          className={cn(
            'size-3 transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-90'
          )}
        />
        <span className="flex-1 text-left">{title}</span>
        <span className="text-3xs tabular-nums">{lines.length}</span>
      </button>
      <CollapsePresence value={open ? lines : null}>
        {(shown) => shown.map(renderThread)}
      </CollapsePresence>
    </div>
  )
}
