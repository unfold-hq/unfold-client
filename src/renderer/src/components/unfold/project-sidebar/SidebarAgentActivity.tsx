import { ChevronRight, CornerUpLeft } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { nativeChatToolCategory } from '#shared/native-chat/tools/native-chat-tool-icon'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { agentStateLabel } from '@/lib/agent-status/presentation/agent-state-label'
import { cn } from '@/lib/class-names'
import { useShallow } from '@/store/shallow'
import {
  AGENT_LIST_STATUS_RANK,
  agentListStatusNeedsYou,
  type AgentListStatus
} from '#shared/agent-status/presentation/agent-list-status'
import type { SidebarThread } from '../../sidebar/threads/thread-record'
import {
  currentThread,
  useUnifiedThreads
} from '../../sidebar/threads/unified/unified-threads-store'
import {
  leadingStatus,
  threadAgentActivity,
  type SidebarAgentActivity
} from './sidebar-agent-activity'

function activityLabel(status: AgentListStatus, t: Translate, tool?: string): string {
  switch (status) {
    case 'waiting':
      return t('unfold.activity.reply', 'Reply')
    case 'blocked':
    case 'permission':
      return t('unfold.activity.review', 'Review')
    case 'monitoring':
      return t('unfold.projectActivity.monitoring', 'Monitoring')
    case 'unverifiable':
      return t('unfold.activity.stale', 'No update')
    case 'working': {
      const category = nativeChatToolCategory(tool ?? '')
      if (category === 'read') {
        return t('unfold.activity.reading', 'Reading')
      }
      if (category === 'fileChange') {
        return t('unfold.activity.editing', 'Editing')
      }
      if (category === 'search' || category === 'webSearch' || category === 'listFiles') {
        return t('unfold.activity.searching', 'Searching')
      }
      return t('unfold.projectActivity.working', 'Working')
    }
    case 'failed':
    case 'unconfirmed':
    case 'idle':
    case 'interrupted':
    case 'done':
      return agentStateLabel(status, t)
  }
}

export function inputCount(count: number, t: Translate): string {
  return t('unfold.activity.needsInput', '{{count}} need input', {
    count,
    defaultValue_one: '{{count}} needs input'
  })
}

function AgentDetails({ agent }: { agent: SidebarAgentActivity }): React.JSX.Element {
  const t = useTranslate()
  const state = agentStateLabel(agent.state, t)
  const line = (
    <>
      <span className="min-w-0 flex-1 wrap-anywhere">{agent.name || state}</span>
      {agent.name && <span className="text-muted-foreground">{state}</span>}
    </>
  )
  const lineClass = 'flex min-h-6 items-center gap-2 rounded-sm px-1 py-0.5 text-xs'
  return (
    <li>
      {agent.children.length ? (
        <details className="group/agent-details">
          <summary className={cn(lineClass, 'cursor-pointer [&::-webkit-details-marker]:hidden')}>
            <ChevronRight
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground group-open/agent-details:rotate-90"
            />
            {line}
          </summary>
          <ul className="ml-2 border-l border-border pl-2">
            {agent.children.map((child) => (
              <AgentDetails key={child.id} agent={child} />
            ))}
          </ul>
        </details>
      ) : (
        <div className={cn(lineClass, 'pl-6')}>{line}</div>
      )}
    </li>
  )
}

function ActivityLabel({
  name,
  agents,
  status,
  label,
  onOpen
}: {
  name: string
  agents: readonly SidebarAgentActivity[]
  status: AgentListStatus
  label: string
  onOpen?: () => void
}) {
  const t = useTranslate()
  const attention = agentListStatusNeedsYou(status)
  const button = (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        onOpen
          ? t('unfold.projectActivity.open', 'Open {{session}}', { session: label })
          : `${t('unfold.activity.label', 'Agent activity in {{name}}', { name })} · ${label}`
      }
      className={cn(
        'pointer-events-auto relative ml-auto inline-flex min-h-5 min-w-0 cursor-pointer items-center gap-1 rounded-sm text-xs text-muted-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-worktree-sidebar-ring',
        attention && 'text-agent-question-text',
        status === 'failed' && 'text-destructive',
        status === 'unconfirmed' && 'text-status-warning-text',
        onOpen && 'max-w-1/2 text-left wrap-anywhere'
      )}
    >
      {attention && <CornerUpLeft aria-hidden className="size-3 shrink-0" />}
      {onOpen ? (
        <>
          <span className="hidden min-w-0 @min-[16rem]/folder:inline">{label}</span>
          <span className="@min-[16rem]/folder:hidden">{activityLabel(status, t)}</span>
        </>
      ) : (
        <span className="whitespace-nowrap">{label}</span>
      )}
    </button>
  )
  if (onOpen) {
    return button
  }
  return (
    <Popover>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        aria-label={name}
        scrollable
        tone="menu"
        className="w-72 max-w-[var(--radix-popover-content-available-width)]"
      >
        <ul className="p-2">
          {agents.map((agent) => (
            <AgentDetails key={agent.id} agent={agent} />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

export function sessionActivity(thread: SidebarThread, name: string, t: Translate) {
  const agent = threadAgentActivity(thread, name)
  if (!agent) {
    return null
  }
  const status = leadingStatus(agent)
  if (!status) {
    return null
  }
  const tool =
    agent.state === 'working' ? (thread.currentAgentEntry ?? thread.paneEntry)?.toolName : undefined
  return (
    <ActivityLabel
      name={name}
      agents={[agent]}
      status={status}
      label={activityLabel(status, t, tool)}
    />
  )
}

export function ThreadGroupActivity({
  name,
  threads,
  onOpen
}: {
  name: string
  threads: readonly SidebarThread[]
  onOpen?: (thread: SidebarThread) => void
}) {
  const t = useTranslate()
  const current = useUnifiedThreads(
    useShallow((state) => threads.map((thread) => currentThread(state, thread)))
  )
  const rows = current
    .flatMap((thread) => {
      const agent = threadAgentActivity(thread)
      const status = agent && leadingStatus(agent)
      return agent && status ? [{ thread, agent, status }] : []
    })
    .sort((a, b) => AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status])
  const first = rows[0]
  if (!first) {
    return null
  }
  const { thread, status } = first
  const waiting = rows.filter((row) => agentListStatusNeedsYou(row.status)).length
  const agents = rows.map((row) => row.agent)
  if (waiting === 1 && onOpen) {
    return (
      <ActivityLabel
        name={name}
        agents={agents}
        status={status}
        label={threadRowTitle(thread, thread.worktree.displayName, t)}
        onOpen={() => onOpen(thread)}
      />
    )
  }
  const running = rows.filter((row) => row.status === 'working').length
  const label = waiting
    ? inputCount(waiting, t)
    : status === 'working'
      ? t('unfold.activity.running', '{{total}} running', { total: running })
      : activityLabel(status, t)
  return <ActivityLabel name={name} agents={agents} status={status} label={label} />
}
