import { useRef, type ReactNode } from 'react'
import { ChevronRight, Folder, FolderOpen, Pencil, Trash2 } from 'lucide-react'
import { Collapse } from '@/components/ui/collapse'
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

export function ProjectFolderSection({
  projectKey,
  folder,
  threads,
  records,
  naming,
  onNamingChange,
  onDropSession,
  children
}: {
  projectKey: string
  folder: ProjectFolder
  threads: readonly SidebarThread[]
  records: ThreadRecords
  naming: boolean
  onNamingChange: (naming: boolean) => void
  onDropSession: (sessionKeys: readonly string[]) => void
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const drop = useSessionDrop(projectKey, onDropSession)
  // The menu gives focus back to its trigger on closing, which would end the naming it just began.
  const renameOnClose = useRef(false)
  const open = folder.folded !== true
  const Icon = open ? FolderOpen : Folder
  const mark = open ? undefined : worstThreadMark(threads, records)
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
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            data-glide-key={folder.id}
            className="flex h-6.5 items-center gap-1.5 rounded-lg px-2 text-[13px] text-foreground/85 hover:text-foreground"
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
              <button
                type="button"
                aria-expanded={open}
                onClick={() => foldProjectFolder(projectKey, folder.id, open)}
                onDoubleClick={() => onNamingChange(true)}
                className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-worktree-sidebar-ring"
              >
                <ChevronRight
                  className={cn(
                    'size-3 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none',
                    open && 'rotate-90'
                  )}
                />
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                {mark ? <ThreadMarkGlyph mark={mark} quiet /> : null}
                <span className="text-3xs tabular-nums text-muted-foreground">
                  {threads.length || null}
                </span>
              </button>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent
          onCloseAutoFocus={(event) => {
            if (renameOnClose.current) {
              renameOnClose.current = false
              event.preventDefault()
              onNamingChange(true)
            }
          }}
        >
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
      <Collapse open={open}>
        <div className="ml-3.25 border-l border-worktree-sidebar-section-divider pl-1.5">
          {threads.length === 0 ? (
            <p className="px-2 pb-1.5 text-xs text-muted-foreground">
              {t('unfold.folders.empty', 'Drag a session here.')}
            </p>
          ) : (
            children
          )}
        </div>
      </Collapse>
    </div>
  )
}
