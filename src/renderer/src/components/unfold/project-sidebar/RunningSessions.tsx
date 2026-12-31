import { Activity, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import {
  getWorktreeExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import { useTranslate } from '@/i18n/use-translate'
import { useShallow } from '@/store/shallow'
import { Button } from '../../ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover'
import type { SidebarThread } from '../../sidebar/threads/thread-record'
import { useThreadRowFacts } from '../../sidebar/threads/unified/thread-row-facts'
import { useUnifiedThreads } from '../../sidebar/threads/unified/unified-threads-store'
import { projectNameOf, type SidebarProject } from './project-rows'

type Props = {
  projects: readonly SidebarProject[]
  onOpen: (thread: SidebarThread) => void
}

function local(thread: SidebarThread): boolean {
  return (
    getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined) ===
    LOCAL_EXECUTION_HOST_ID
  )
}

function Session({
  thread,
  projects,
  onOpen
}: Props & { thread: SidebarThread }): React.JSX.Element {
  const t = useTranslate()
  const { title, workspace, host, agent } = useThreadRowFacts(thread, false, true)
  const project = projects.find(({ repoIds }) => repoIds.has(thread.worktree.repoId))
  const place = (project && projectNameOf(project)) || thread.repo?.displayName || workspace
  const computer = local(thread)
    ? t('unfold.running.here', 'This computer')
    : host || t('unfold.running.remote', 'Remote computer')
  return (
    <Button
      type="button"
      variant="ghost-inset"
      onClick={() => onOpen(thread)}
      size="menu-row"
      className="h-auto w-full text-left whitespace-normal [overflow-wrap:anywhere]"
    >
      <span className="flex flex-col gap-0.5 py-2">
        <span className="font-medium">{title}</span>
        <span className="text-xs font-normal text-muted-foreground">
          {[place, computer, agent].filter(Boolean).join(' · ')}
        </span>
      </span>
    </Button>
  )
}

export function RunningSessions({ projects, onOpen }: Props): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const running = useUnifiedThreads(
    useShallow(({ threads, snoozed, present }) =>
      [...threads, ...snoozed.map(({ thread }) => thread)]
        .map((thread) => present(thread))
        .filter((thread) => thread.currentAgentState === 'working')
    )
  )
  const here = running.filter(local)
  const count = running.length
  const label = count
    ? t('unfold.running.count', '{{count}} agents running', {
        count,
        defaultValue_one: '{{count}} agent running'
      })
    : t('unfold.running.none', 'No agents running')
  return (
    <div className="shrink-0 px-1.5 pb-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost-inset"
            size="menu-row"
            className="h-auto w-full text-left whitespace-normal"
          >
            <Activity
              aria-hidden="true"
              className={count ? 'size-4 text-agent-working-text' : 'size-4 text-muted-foreground'}
            />
            <span className="min-w-0 flex-1 py-1.5" role="status">
              <span
                className={
                  count ? 'font-semibold tabular-nums' : 'font-normal text-muted-foreground'
                }
              >
                {label}
              </span>
              {here.length > 0 && (
                <span className="block text-xs font-normal text-status-warning-text">
                  {t('unfold.running.warning', 'Quitting may interrupt local work.')}
                </span>
              )}
            </span>
            <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="right"
          align="start"
          aria-label={label}
          scrollable
          tone="menu"
          className="max-h-[var(--radix-popover-content-available-height)] w-80"
        >
          <div className="space-y-1 px-2 py-2">
            <p className="text-sm font-semibold">{label}</p>
            <p className="text-xs text-muted-foreground">
              {here.length
                ? t(
                    'unfold.running.detail',
                    'Some local agents can keep working after you quit. To avoid interruptions, wait for local work to finish.'
                  )
                : t(
                    'unfold.running.scope',
                    'Only agents actively working are counted. Agents waiting for you and ordinary terminal commands are excluded.'
                  )}
            </p>
          </div>
          {[...here, ...running.filter((thread) => !local(thread))].map((thread) => (
            <Session
              key={thread.paneKey}
              thread={thread}
              projects={projects}
              onOpen={(target) => {
                setOpen(false)
                onOpen(target)
              }}
            />
          ))}
        </PopoverContent>
      </Popover>
    </div>
  )
}
