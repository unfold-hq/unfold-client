import { ChatFrom, type ChatSeed } from './ChatFrom'
import type { useChatSources } from './chat-sources'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu'
import { ChevronDown, MessagesSquare, ListChecks, FolderPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

import { ancestry } from './project-folders'
import type { ProjectFolders } from '#shared/unfold/project-view-settings'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'
import { sessionKeysOf, type SidebarProject, type ThreadLine } from './project-rows'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { useRef, useState } from 'react'

type Selection = { selection: string[] | null; select: (keys: string[] | null) => void }
export function SelectChat({
  selection,
  select,
  line
}: Selection & { line: ThreadLine; selection: string[] }) {
  const t = useTranslate()
  const checked = selection.includes(line.key)
  return (
    <label
      key={line.key}
      className="flex items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-worktree-sidebar-accent"
    >
      <Checkbox
        checked={checked}
        disabled={!checked && selection.length >= 6}
        onCheckedChange={() =>
          select(checked ? selection.filter((key) => key !== line.key) : [...selection, line.key])
        }
      />
      <span className="break-words">{threadRowTitle(line.thread, undefined, t)}</span>
    </label>
  )
}
export function ChatFromMenu({
  newFolder,
  select,
  from
}: Pick<Selection, 'select'> & { newFolder: () => void; from: (seed: ChatSeed) => void }) {
  const t = useTranslate()
  const creatingFolder = useRef(false)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={t('unfold.sessions.moreActions', 'More chat actions')}
        >
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(event) => {
          if (creatingFolder.current) {
            event.preventDefault()
            creatingFolder.current = false
          }
        }}
      >
        <DropdownMenuItem
          onSelect={() => {
            creatingFolder.current = true
            newFolder()
          }}
        >
          <FolderPlus />
          {t('unfold.folders.new', 'New folder')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => from({ sources: [] })}>
          <MessagesSquare />
          {t('unfold.from.title', 'New chat from…')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => select([])}>
          <ListChecks />
          {t('unfold.from.select', 'Select chats')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
export function ProjectChatSources({
  links,
  project,
  frontKey,
  actions,
  seed,
  from,
  selection,
  select,
  own,
  records
}: Selection & {
  links: ReturnType<typeof useChatSources>
  project: SidebarProject
  frontKey?: string
  actions: UnifiedThreadActions
  seed: ChatSeed | null
  from: (seed: ChatSeed | null) => void
  own: ProjectFolders
  records: ThreadRecords
}) {
  const t = useTranslate()
  const [visiting, setVisiting] = useState(false)
  const pick = (lines: (ThreadLine | undefined)[], target?: string) => {
    from({
      target,
      sources: lines.flatMap((line) =>
        line ? [{ key: line.key, title: threadRowTitle(line.thread, undefined, t) }] : []
      )
    })
    select(null)
  }

  return (
    <>
      {selection && (
        <div className="flex flex-wrap gap-1 px-2 pb-2">
          <Button
            size="sm"
            disabled={!selection.length}
            onClick={() =>
              pick(selection.map((key) => project.threads.find((line) => line.key === key)))
            }
          >
            {t('unfold.from.selection', 'New chat ({{count}})', { count: selection.length })}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => select(null)}>
            {t('unfold.from.cancel', 'Cancel')}
          </Button>
        </div>
      )}
      {links.sources && !selection && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="mx-2 mb-2 justify-start" variant="secondary">
              <MessagesSquare />
              {t('unfold.from.links', 'Chat sources')}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {links.sources.map(({ line, id }) => (
              <DropdownMenuItem
                key={id}
                disabled={!line}
                onSelect={() => line && actions.open(line.thread)}
              >
                {line
                  ? threadRowTitle(line.thread, undefined, t)
                  : t('unfold.consult.gone', 'Chat no longer available')}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              disabled={!links.sources.some((row) => row.line)}
              onSelect={() => pick(links.sources?.map((row) => row.line) ?? [], frontKey)}
            >
              {t('unfold.from.again', 'Ask these sources…')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {visiting && seed && (
        <Button size="sm" className="mx-2 mb-2" onClick={() => setVisiting(false)}>
          {t('unfold.from.resume', 'Resume context review')}
        </Button>
      )}
      {seed && (
        <ChatFrom
          project={project}
          seed={seed}
          close={() => from(null)}
          remember={links.remember}
          visit={(line) => {
            setVisiting(true)
            actions.open(line.thread)
          }}

          folder={(line) => {
            const id = sessionKeysOf(line.thread, records)
              .map((key) => own.placed[key])
              .find(Boolean)
            return id
              ? ancestry(own.folders, id)
                  .map((f) => f.name)
                  .join(' / ')
              : ''
          }}

          hidden={visiting}
          frontKey={frontKey}
        />
      )}
    </>
  )
}
