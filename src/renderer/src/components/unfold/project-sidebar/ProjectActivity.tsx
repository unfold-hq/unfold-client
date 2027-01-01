import { ChevronRight, LayoutGrid } from 'lucide-react'
import { Trigger as SheetTrigger } from 'radix-ui/dialog'
import { useId, useState } from 'react'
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
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import {
  activityStatusLabel,
  activityThreadStatusId
} from '@/components/activity/threads/activity-thread-presentation'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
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
  onOpen: (thread: SidebarThread) => void
}

function SessionTile({
  thread,
  status,
  onOpen
}: Pick<Props, 'onOpen'> & { thread: SidebarThread; status: AgentListStatus }) {
  const t = useTranslate()
  const contentId = useId()
  const { title, agent, workspace, host } = useThreadRowFacts(thread, false, true)
  const entry = thread.currentAgentEntry ?? thread.paneEntry
  const tool = status === 'working' ? agentToolDisplayName(entry?.toolName) : ''
  const message =
    projectAgentMessagePreview(
      entry?.lastAssistantMessageIsToolOutput ? null : entry?.lastAssistantMessage
    ) || projectAgentMessagePreview(entry?.lastCompletedAssistantMessage)
  const attention = agentListStatusNeedsYou(status)
  const updatedAt = entry?.updatedAt || thread.latestTimestamp
  const place = [agent, workspace, host].filter(Boolean).join(' · ')

  return (
    <Card size="sm" className="group relative h-full min-h-44">
      <Button
        variant="ghost-inset"
        className="absolute inset-0 size-full"
        aria-label={t('unfold.projectActivity.open', 'Open {{session}}', { session: title })}
        aria-describedby={contentId}
        onClick={() => onOpen(thread)}
      />
      <div id={contentId} className="pointer-events-none relative flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 px-4 pt-1.5">
          <Badge
            variant={attention ? 'warning' : 'compactMuted'}
            className="max-w-full whitespace-normal"
          >
            <span aria-hidden="true">
              <AgentStateDot state={status} title={null} />
            </span>
            {activityStatusLabel(status, t)}
          </Badge>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
          />
        </div>
        <p className="mt-2 px-4 wrap-anywhere text-base font-semibold leading-snug">{title}</p>
        {(tool || (message && message !== title)) && (
          <div className="mx-3 mt-3 mb-3 rounded-lg bg-background/70 px-3 py-2.5">
            {tool && (
              <p className="mb-1 wrap-anywhere font-mono text-2xs text-muted-foreground">
                {t('unfold.projectActivity.tool', 'Using {{tool}}', { tool })}
              </p>
            )}
            {message && message !== title && (
              <p className="line-clamp-3 wrap-anywhere text-sm leading-relaxed">{message}</p>
            )}
          </div>
        )}
        <span className="mt-auto flex flex-wrap justify-between gap-x-2 gap-y-1 border-t border-border/70 px-4 pt-2.5 text-2xs text-muted-foreground">
          {place && <span className="wrap-anywhere">{place}</span>}
          {updatedAt > 0 && (
            <RelativeTimeLabel at={new Date(updatedAt).toISOString()}>
              {(time) => t('unfold.projectActivity.updated', 'Updated {{time}}', { time })}
            </RelativeTimeLabel>
          )}
        </span>
      </div>
    </Card>
  )
}

function ProjectActivityGrid({ name, repoIds, onOpen }: Props) {
  const t = useTranslate()
  const threads = useUnifiedThreads(
    useShallow(({ threads, snoozed, present }) =>
      [...threads, ...snoozed.map(({ thread }) => thread)]
        .filter((thread) => !thread.plainTerminal && repoIds.has(thread.worktree.repoId))
        .map(present)
    )
  )
  const rows = threads
    .map((thread) => {
      const status = activityThreadStatusId(thread)
      return { thread, status, group: projectAgentActivityGroup(status) }
    })
    .filter(({ group }) => group !== null)
    .sort(
      (a, b) =>
        AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status] ||
        a.thread.paneTitle.localeCompare(b.thread.paneTitle) ||
        a.thread.paneKey.localeCompare(b.thread.paneKey)
    )
  const working = rows.filter(({ status }) => status === 'working').length
  const monitoring = rows.filter(({ status }) => status === 'monitoring').length
  const attention = rows.filter(({ group }) => group === 'attention').length
  const unknown = rows.filter(({ group }) => group === 'unknown').length
  const counts = [
    {
      status: 'waiting',
      total: attention,
      label: t('unfold.projectActivity.attention', 'Awaiting input')
    },
    { status: 'working', total: working, label: t('unfold.projectActivity.working', 'Working') },
    {
      status: 'monitoring',
      total: monitoring,
      label: t('unfold.projectActivity.monitoring', 'Monitoring')
    },
    {
      status: 'unverifiable',
      total: unknown,
      label: t('unfold.projectActivity.unknown', 'No recent update')
    }
  ] as const

  return (
    <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto bg-background">
      <header className="border-b border-border bg-linear-to-b from-foreground/5 to-transparent">
        <div className="mx-auto max-w-[100rem] px-5 pt-9 pb-6 sm:px-8">
          <div className="flex items-center gap-2 text-muted-foreground">
            <LayoutGrid aria-hidden="true" className="size-4" />
            <SheetTitle>{t('unfold.projectActivity.title', 'Live activity')}</SheetTitle>
          </div>
          <p className="mt-2 pr-7 wrap-anywhere text-3xl font-semibold leading-tight">{name}</p>
          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
            {counts.map(({ status, total, label }) => (
              <div key={status} className="flex min-w-0 flex-col gap-1.5 bg-card px-3 py-3 sm:px-4">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span aria-hidden="true">
                    <AgentStateDot state={status} title={null} />
                  </span>
                  {label}
                </dt>
                <dd
                  className={cn(
                    'text-2xl leading-none font-semibold tabular-nums',
                    status === 'waiting' && total > 0 && 'text-agent-question-text'
                  )}
                >
                  {total}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </header>
      <div className="mx-auto max-w-[100rem] px-5 pt-5 pb-8 sm:px-8">
        {rows.length ? (
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
            {rows.map(({ thread, status }) => (
              <li key={thread.paneKey} className="min-w-0">
                <SessionTile thread={thread} status={status} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t('unfold.projectActivity.empty', 'No active sessions in this project.')}
          </p>
        )}
      </div>
    </div>
  )
}

export function ProjectActivity({ name, repoIds, onOpen }: Props) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const title = t('unfold.projectActivity.title', 'Live activity')
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost-inset" size="menu-row" className="mx-1.5 shrink-0">
          <LayoutGrid aria-hidden="true" className="size-4" />
          {title}
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        className="w-full max-w-none sm:w-[calc(100%_-_3rem)] sm:max-w-none"
      >
        <ProjectActivityGrid
          name={name}
          repoIds={repoIds}
          onOpen={(thread) => {
            setOpen(false)
            onOpen(thread)
          }}
        />
      </SheetContent>
    </Sheet>
  )
}
