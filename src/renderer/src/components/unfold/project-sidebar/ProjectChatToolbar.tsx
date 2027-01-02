import { useRef, type Ref, type ReactNode } from 'react'
import { FolderPlus, Plus, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { ChatFromMenu } from './ProjectChatSources'
import type { ChatSeed } from './ChatFrom'
import { lacksFolder, NO_PROJECT, type SidebarProject, type ThreadLine } from './project-rows'
import { startInProject } from './use-open-project'

export function ProjectChatToolbar({
  project,
  label,
  search,
  setSearch,
  first,
  open,
  newFolder,
  select,
  from
}: {
  project: SidebarProject
  label: string
  search: string | null
  setSearch: (value: string | null) => void
  first: ThreadLine | undefined
  open: (thread: ThreadLine['thread']) => void
  newFolder: () => void
  select: (keys: string[] | null) => void
  from: (seed: ChatSeed) => void
}) {
  const t = useTranslate()
  const searchButton = useRef<HTMLButtonElement>(null)
  return (
    <div className="group/project-sessions flex min-h-9 shrink-0 items-center gap-0.5 pr-2 pl-3.5">
      {search === null ? (
        <span className="min-w-0 flex-1 text-xs font-medium text-muted-foreground">
          {t('unfold.sessions.chats', 'Chats')}
        </span>
      ) : (
        <Input
          autoFocus
          type="search"
          surface="inline"
          className="min-w-0 flex-1"
          aria-label={t('unfold.sessions.search', 'Search chats')}
          placeholder={t('unfold.sessions.search', 'Search chats')}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) {
              return
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              setSearch(null)
              searchButton.current?.focus()
            } else if (event.key === 'Enter' && first) {
              open(first.thread)
              setSearch(null)
            }
          }}
        />
      )}
      <HeadingButton
        buttonRef={searchButton}
        label={
          search === null
            ? t('unfold.sessions.search', 'Search chats')
            : t('unfold.sessions.closeSearch', 'Close search')
        }
        onClick={() => setSearch(search === null ? '' : null)}
        icon={search === null ? <Search className="size-3.5" /> : <X className="size-3.5" />}
      />
      {lacksFolder(project) || search !== null ? null : (
        <>
          {project.key === NO_PROJECT && (
            <HeadingButton
              label={t('unfold.folders.new', 'New folder')}
              onClick={() => newFolder()}
              icon={<FolderPlus className="size-3.5" />}
            />
          )}
          <HeadingButton
            label={t('unfold.sessions.new', 'New session in {{project}}', { project: label })}
            onClick={() => startInProject(project)}
            icon={<Plus className="size-3.5" />}
          />
          {project.key !== NO_PROJECT && (
            <ChatFromMenu select={select} from={from} newFolder={newFolder} />
          )}
        </>
      )}
    </div>
  )
}

function HeadingButton({
  buttonRef,
  label,
  icon,
  onClick
}: {
  buttonRef?: Ref<HTMLButtonElement>
  label: string
  icon: ReactNode
  onClick: () => void
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={buttonRef}
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={label}
          onClick={onClick}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
