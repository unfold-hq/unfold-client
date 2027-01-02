import { desktopAction } from '../desktop-measurements'
import { useRef, type ReactNode } from 'react'
import {
  Plus,
  MessageSquare,
  SquareTerminal,
  FolderPlus,
  ChevronRight,
  Folder,
  FolderOpen,
  Pencil,
  Trash2
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu'
import { FolderMenuItems } from './FolderMenuItems'
import { CollapsePresence } from '@/components/ui/collapse'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProjectFolder } from '#shared/unfold/project-view-settings'
import type { SidebarThread } from '../../sidebar/threads/thread-record'
import { worstThreadMark } from '../../sidebar/threads/unified/thread-mark'
import { ThreadMarkGlyph } from '../../sidebar/threads/unified/ThreadMarkGlyph'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'
import { foldProjectFolder, removeProjectFolder, renameProjectFolder } from './project-folders'
import { useSessionDrop } from './session-drag'
import { ThreadGroupActivity } from './SidebarAgentActivity'

export function ProjectFolderSection({
  server,
  projectKey,
  folder,
  folders,
  onMove,
  onOpen,
  onStart,
  onNew,
  threads,
  records,
  showActivity,
  naming,
  onNamingChange,
  onDropSession,
  hasChildren,
  children
}: {
  server: string | undefined
  projectKey: string
  folder: ProjectFolder
  folders: readonly ProjectFolder[]
  onOpen: (thread: SidebarThread) => void
  onMove: (target: string | null) => void
  onStart: (surface: 'chat' | 'terminal') => void
  onNew: () => void
  threads: readonly SidebarThread[]
  records: ThreadRecords
  showActivity: boolean
  naming: boolean
  onNamingChange: (naming: boolean) => void
  onDropSession: (sessionKeys: readonly string[]) => void
  hasChildren: boolean
  children: () => ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const creating = useRef(false)
  const keepNewFocus = (event: Event): void => {
    if (creating.current) {
      event.preventDefault()
      creating.current = false
    }
  }
  const actions = [
    {
      label: t('unfold.folders.start', 'Start chat'),
      icon: MessageSquare,
      run: () => onStart('chat')
    },
    {
      label: t('unfold.folders.cli', 'Start CLI'),
      icon: SquareTerminal,
      run: () => onStart('terminal')
    },
    { label: t('unfold.folders.child', 'New subfolder'), icon: FolderPlus, run: onNew }
  ]

  const drop = useSessionDrop(projectKey, onDropSession)
  // The menu gives focus back to its trigger on closing, which would end the naming it just began.
  const renameOnClose = useRef(false)
  const open = folder.folded !== true
  const Icon = open ? FolderOpen : Folder
  const mark = open ? undefined : worstThreadMark(threads, records)
  const showMark =
    mark && (!showActivity || mark === 'unread' || mark === 'woke' || mark === 'limited')
  const finish = (name: string): void => {
    onNamingChange(false)
    const next = name.trim()
    if (next && next !== folder.name) {
      renameProjectFolder(projectKey, folder.id, next)
    }
  }
  return (
    <div
      {...drop.handlers}
      data-project-folder={folder.id}
      className={cn(
        'rounded-lg transition-[background-color,box-shadow] duration-150 motion-reduce:transition-none',
        drop.over && 'bg-worktree-sidebar-accent ring-1 ring-inset ring-worktree-sidebar-ring'
      )}
    >
      <ContextMenu
        onOpenChange={(shown) => {
          if (shown) {
            desktopAction('folder_menu', server)()
          }
        }}
      >
        <ContextMenuTrigger asChild>
          <div
            data-glide-key={folder.id}
            className="@container/folder group/folder flex min-h-8 flex-wrap items-center gap-x-1 rounded-md pr-2 pl-1.5 hover:bg-worktree-sidebar-accent/60 text-[13px] text-foreground/85 hover:text-foreground"
          >
            {naming ? (
              <>
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <Input
                  autoFocus
                  defaultValue={folder.name}
                  aria-label={t('unfold.folders.name', 'Folder name')}
                  surface="inline"
                  className="flex-1"
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={(event) => finish(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) {
                      return
                    }
                    if (event.key === 'Enter') {
                      finish(event.currentTarget.value)
                    } else if (event.key === 'Escape') {
                      event.stopPropagation()
                      finish(folder.name)
                    }
                  }}
                />
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => {
                    desktopAction(open ? 'folder_close' : 'folder_open', server)()
                    foldProjectFolder(projectKey, folder.id, open)
                  }}
                  onDoubleClick={() => onNamingChange(true)}
                  className="active:bg-worktree-sidebar-accent flex min-h-8 min-w-0 flex-[1_1_5rem] cursor-pointer items-center gap-1.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-worktree-sidebar-ring"
                >
                  <ChevronRight
                    className={cn(
                      'size-3 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none',
                      open && 'rotate-90'
                    )}
                  />
                  <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 wrap-anywhere font-medium">{folder.name}</span>
                  {showMark ? <ThreadMarkGlyph mark={mark} quiet /> : null}
                </button>
                <DropdownMenu
                  onOpenChange={(shown) => {
                    if (shown) {
                      desktopAction('folder_menu', server)()
                    }
                  }}
                >
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t('unfold.folders.actions', 'Create in {{name}}', {
                        name: folder.name
                      })}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-worktree-sidebar-accent focus-visible:ring-2 [@media(hover:hover)]:opacity-0 group-hover/folder:opacity-100 group-focus-within/folder:opacity-100 data-[state=open]:opacity-100"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onCloseAutoFocus={keepNewFocus}>
                    {actions.map(({ label, icon: Glyph, run }) => (
                      <DropdownMenuItem
                        key={label}
                        onSelect={() => {
                          creating.current = true
                          run()
                        }}
                      >
                        <Glyph />
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {!open && showActivity && (
                  <ThreadGroupActivity name={folder.name} threads={threads} onOpen={onOpen} />
                )}
              </>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent
          onCloseAutoFocus={(event) => {
            keepNewFocus(event)
            if (renameOnClose.current) {
              renameOnClose.current = false
              event.preventDefault()
              onNamingChange(true)
            }
          }}
        >
          {actions.map(({ label, icon: Glyph, run }) => (
            <ContextMenuItem
              key={label}
              onSelect={() => {
                creating.current = true
                run()
              }}
            >
              <Glyph />
              {label}
            </ContextMenuItem>
          ))}
          {folder.parentId || folders.some((f) => f.id !== folder.id && !f.parentId) ? (
            <FolderMenuItems
              folders={folders}
              movingId={folder.id}
              folderId={folder.parentId ?? null}
              onMove={onMove}
            />
          ) : null}
          <ContextMenuItem
            onSelect={() => {
              renameOnClose.current = true
            }}
          >
            <Pencil />
            {t('unfold.folders.rename', 'Rename folder')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => removeProjectFolder(projectKey, folder.id)}>
            <Trash2 />
            {t('unfold.folders.remove', 'Remove folder, keep sessions')}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <CollapsePresence value={open ? children : null}>
        {(render) => (
          <div
            className={cn(
              'border-l border-worktree-sidebar-section-divider',
              folder.parentId ? 'ml-3 pl-1' : 'ml-7 pl-3'
            )}
          >
            {!hasChildren && threads.length === 0 ? (
              <p className="px-2 pb-1.5 text-xs text-muted-foreground">
                {t('unfold.folders.empty', 'Drag a session here.')}
              </p>
            ) : (
              render()
            )}
          </div>
        )}
      </CollapsePresence>
    </div>
  )
}
