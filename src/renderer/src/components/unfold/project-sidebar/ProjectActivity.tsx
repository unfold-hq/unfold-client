import { agentStatusTone, workStatusTone } from '../../activity/work-status-tone'
import { ReviewsButton } from '../../reviews/ReviewsHost'
import { ChevronRight, Activity } from 'lucide-react'
import { Trigger as SheetTrigger } from 'radix-ui/dialog'
import { useId, useState, useMemo } from 'react'
import {
  AGENT_LIST_STATUS_RANK,
  agentListStatusNeedsYou,
  type AgentListStatus
} from '#shared/agent-status/presentation/agent-list-status'
import { agentToolDisplayName } from '#shared/agent-status/presentation/agent-tool-preview'
import {
  projectAgentActivityGroup,
  projectAgentMessagePreview
} from '#shared/agent-status/presentation/project-agent-activity'
import { sessionStatus } from './sidebar-agent-activity'
import { inputCount } from './SidebarAgentActivity'
import { activityStatusLabel } from '@/components/activity/threads/activity-thread-presentation'
import { Button } from '@/components/ui/button'
import { RelativeTimeLabel } from '@/components/relative-time-label'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useShallow } from '@/store/shallow'
import type { SidebarThread } from '../../sidebar/threads/thread-record'
import { useThreadRowFacts } from '../../sidebar/threads/unified/thread-row-facts'
import { useUnifiedThreads } from '../../sidebar/threads/unified/unified-threads-store'

type Props = {
  name: string
  repoIds: ReadonlySet<string>
  folderPath: (thread: SidebarThread) => string
  onOpen: (thread: SidebarThread) => void
}

function SessionRow({
  thread,
  status,
  folderPath,
  onOpen
}: Pick<Props, 'onOpen' | 'folderPath'> & { thread: SidebarThread; status: AgentListStatus }) {
  const t = useTranslate()
  const contentId = useId()
  const { title, agent, workspace, host } = useThreadRowFacts(thread, false, true)
  const entry = thread.currentAgentEntry ?? thread.paneEntry
  const tool = status === 'working' ? agentToolDisplayName(entry?.toolName) : ''
  const message =
    projectAgentMessagePreview(
      entry?.lastAssistantMessageIsToolOutput ? null : entry?.lastAssistantMessage
    ) || projectAgentMessagePreview(entry?.lastCompletedAssistantMessage)
  const updatedAt = entry?.updatedAt || thread.latestTimestamp
  const place = [folderPath(thread), agent, workspace, host].filter(Boolean).join(' · ')

  return (
    <Button
      variant="ghost-inset"
      size="choice-row"
      aria-label={t('unfold.projectActivity.open', 'Open {{session}}', { session: title })}
      aria-describedby={contentId}
      onClick={() => onOpen(thread)}
    >
      <span id={contentId} className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
        <span className="font-medium">{title}</span>
        {tool && (
          <span className="text-xs text-muted-foreground">
            {t('unfold.projectActivity.tool', 'Using {{tool}}', { tool })}
          </span>
        )}
        {message && message !== title && <span className="line-clamp-3 text-sm">{message}</span>}
        <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span>{place}</span>
          {updatedAt > 0 && (
            <RelativeTimeLabel at={new Date(updatedAt).toISOString()}>
              {(time) => t('unfold.projectActivity.updated', 'Updated {{time}}', { time })}
            </RelativeTimeLabel>
          )}
        </span>
      </span>
      <span className={cn('max-w-1/3 text-xs', agentStatusTone(status))}>
        {activityStatusLabel(status, t)}
      </span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Button>
  )
}

export function ProjectActivity({ name, repoIds, onOpen, folderPath }: Props) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const threads = useUnifiedThreads(
    useShallow(({ threads, snoozed, present }) =>
      [...threads, ...snoozed.map(({ thread }) => thread)]
        .filter((thread) => !thread.plainTerminal && repoIds.has(thread.worktree.repoId))
        .map(present)
    )
  )
  const rows = useMemo(
    () =>
      threads
        .flatMap((thread) => {
          const status = sessionStatus(thread)
          if (!status || !projectAgentActivityGroup(status)) {
            return []
          }
          return [{ thread, status }]
        })
        .sort(
          (a, b) =>
            AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status] ||
            a.thread.paneTitle.localeCompare(b.thread.paneTitle)
        ),
    [threads]
  )
  const waiting = rows.filter((row) => agentListStatusNeedsYou(row.status))
  const groups = [
    { label: t('unfold.projectActivity.attention', 'Awaiting input'), items: waiting },
    {
      label: t('unfold.projectActivity.working', 'Working'),
      items: rows.filter((row) => row.status === 'working')
    },
    {
      label: t('unfold.projectActivity.monitoring', 'Monitoring'),
      items: rows.filter((row) => row.status === 'monitoring')
    },
    {
      label: t('unfold.projectActivity.unknown', 'No recent update'),
      items: rows.filter((row) => row.status === 'unverifiable')
    }
  ]
  const title = t('unfold.projectActivity.title', 'Activity')
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <div className="@container/tools flex shrink-0 flex-wrap items-center justify-between border-t border-worktree-sidebar-section-divider p-1.5">
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="ghost-inset"
            size="menu-row"
            className="min-w-0 gap-1.5 px-1.5"
          >
            <Activity aria-hidden className="size-4 text-muted-foreground" />
            {title}
            {waiting.length > 0 && (
              <span className={cn('text-xs tabular-nums', workStatusTone.attention)}>
                <span aria-hidden className="@min-[17rem]/tools:hidden">
                  {waiting.length}
                </span>
                <span className="sr-only @min-[17rem]/tools:not-sr-only">
                  {inputCount(waiting.length, t)}
                </span>
              </span>
            )}
          </Button>
        </SheetTrigger>
        <ReviewsButton compact />
      </div>
      <SheetContent aria-describedby={undefined} className="w-full sm:max-w-xl">
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-5">
          <SheetTitle className="mr-7 wrap-anywhere">
            {title} · {name}
          </SheetTitle>
          {groups.map(({ label, items }) =>
            items.length ? (
              <section key={label} className="mt-5">
                <h3 className="px-3 text-xs font-medium text-muted-foreground">
                  {label} ({items.length})
                </h3>
                {items.map(({ thread, status }) => (
                  <SessionRow
                    key={thread.paneKey}
                    thread={thread}
                    status={status}
                    folderPath={folderPath}
                    onOpen={(target) => {
                      setOpen(false)
                      onOpen(target)
                    }}
                  />
                ))}
              </section>
            ) : null
          )}
          {!rows.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('unfold.projectActivity.empty', 'No active sessions in this project.')}
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
