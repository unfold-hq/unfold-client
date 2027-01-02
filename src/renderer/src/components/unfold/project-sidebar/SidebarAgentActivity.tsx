import { openNativeChatSubagent } from '@/lib/agent-session/navigation/native-chat-open-subagent'
import { ArrowUpRight, ChevronRight, CornerUpLeft } from 'lucide-react'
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

type OpenActivityAgent = (destination: NonNullable<SidebarAgentActivity['destination']>) => void

function AgentDetails({
  agent,
  onOpen
}: {
  agent: SidebarAgentActivity
  onOpen?: OpenActivityAgent
}): React.JSX.Element {
  const t = useTranslate()
  const status = leadingStatus(agent) ?? agent.state
  const state = activityLabel(status, t)
  const line = (
    <>
      <span className="min-w-0 flex-[1_1_min-content] wrap-anywhere">{agent.name || state}</span>
      {agent.name && (
        <span
          className={cn(
            'ml-auto text-muted-foreground',
            agentListStatusNeedsYou(status) && 'text-agent-question-text',
            status !== agent.state && '[[open]>summary>&]:hidden'
          )}
        >
          {state}
        </span>
      )}
      {agent.name && status !== agent.state && (
        <span className="ml-auto hidden text-muted-foreground [[open]>summary>&]:inline">
          {activityLabel(agent.state, t)}
        </span>
      )}
    </>
  )
  const lineClass = 'flex min-h-6 flex-wrap items-center gap-x-1.5 rounded-sm px-1 py-0.5 text-xs'
  const destination = agent.destination
  const open = destination && onOpen ? () => onOpen(destination) : undefined
  const openLabel = agent.name
    ? t('unfold.activity.openAgent', 'Open {{name}}', { name: agent.name })
    : t('unfold.activity.openUnnamedAgent', 'Open agent')
  return (
    <li className="relative">
      {agent.children.length ? (
        <details>
          <summary
            className={cn(
              lineClass,
              'cursor-pointer list-none hover:bg-accent [&::-webkit-details-marker]:hidden',
              open && 'pe-7'
            )}
          >
            <ChevronRight
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground [[open]>summary>&]:rotate-90"
            />
            {line}
          </summary>
          <ul className="ms-2 border-s border-worktree-sidebar-section-divider ps-1">
            {agent.children.map((child) => (
              <AgentDetails key={child.id} agent={child} onOpen={onOpen} />
            ))}
          </ul>
        </details>
      ) : open ? (
        <button
          type="button"
          className={cn(lineClass, 'w-full ps-2 text-start hover:bg-accent')}
          onClick={open}
        >
          {line}
        </button>
      ) : (
        <div className={cn(lineClass, 'ps-2')}>{line}</div>
      )}
      {open && agent.children.length > 0 && (
        <button
          type="button"
          aria-label={openLabel}
          title={openLabel}
          onClick={open}
          className="absolute end-0 top-0 flex size-6 items-center justify-center rounded-sm hover:bg-accent"
        >
          <ArrowUpRight className="size-3" aria-hidden />
        </button>
      )}
    </li>
  )
}

function SessionAgentBranches({
  agents,
  id,
  expanded,
  onOpen
}: {
  agents: readonly SidebarAgentActivity[]
  id: string
  expanded: boolean
  onOpen: OpenActivityAgent
}): React.JSX.Element {
  const t = useTranslate()
  const finished = agents.filter((agent) => agent.state === 'done' && !agent.children.length)
  return (
    <div
      id={id}
      hidden={!expanded}
      className="ms-2 border-s border-worktree-sidebar-section-divider ps-1 pt-0.5"
    >
      <ul>
        {agents
          .filter((agent) => !finished.includes(agent))
          .map((agent) => (
            <AgentDetails key={agent.id} agent={agent} onOpen={onOpen} />
          ))}
      </ul>
      {finished.length > 0 && (
        <details className="group/finished">
          <summary className="flex min-h-6 cursor-pointer list-none items-center gap-2 rounded-sm px-1 text-xs text-muted-foreground hover:bg-accent">
            <ChevronRight className="size-3 group-open/finished:rotate-90" aria-hidden />
            {t('unfold.activity.finishedAgents', 'Finished agents ({{value0}})', {
              value0: finished.length
            })}
          </summary>
          <ul className="ms-2 border-s border-worktree-sidebar-section-divider ps-1">
            {finished.map((agent) => (
              <AgentDetails key={agent.id} agent={agent} onOpen={onOpen} />
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

type Disclosure = { id: string; expanded: boolean; toggle: () => void }

function ActivityLabel({
  name,
  agents,
  status,
  label,
  disclosure,
  onOpen
}: {
  name: string
  agents: readonly SidebarAgentActivity[]
  status: AgentListStatus
  label: string
  disclosure?: Disclosure
  onOpen?: () => void
}) {
  const t = useTranslate()
  const attention = agentListStatusNeedsYou(status)
  const button = (
    <button
      type="button"
      onClick={onOpen ?? disclosure?.toggle}
      aria-expanded={disclosure?.expanded}
      aria-controls={disclosure?.id}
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
      {disclosure && (
        <ChevronRight
          className={cn('size-3 shrink-0', disclosure.expanded && 'rotate-90')}
          aria-hidden
        />
      )}
    </button>
  )
  if (onOpen || disclosure) {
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

function SessionIndicator({
  thread,
  agent,
  status,
  disclosure
}: {
  thread: SidebarThread
  agent: SidebarAgentActivity
  status: AgentListStatus | undefined
  disclosure?: Disclosure
}) {
  const t = useTranslate()
  const tool =
    agent.state === 'working' ? (thread.currentAgentEntry ?? thread.paneEntry)?.toolName : undefined
  const count = agent.children.length
  const shown = disclosure?.expanded && status !== undefined ? agent.state : status
  const label = shown
    ? activityLabel(shown, t, tool)
    : t('unfold.activity.agents', '{{count}} agents', {
        count,
        defaultValue_one: '{{count}} agent'
      })
  return (
    <ActivityLabel
      name={agent.name}
      agents={[agent]}
      status={shown ?? agent.state}
      label={label}
      disclosure={disclosure}
    />
  )
}

export function renderSessionAgentActivity(
  thread: SidebarThread,
  title: string,
  disclosure: Disclosure,
  open: (thread: SidebarThread) => void
) {
  const agent = threadAgentActivity(thread, title)
  if (!agent) {
    return undefined
  }
  const status = leadingStatus(agent)
  if (!status && !agent.children.length) {
    return undefined
  }
  return {
    indicator: (
      <SessionIndicator
        thread={thread}
        agent={agent}
        status={status}
        disclosure={agent.children.length ? disclosure : undefined}
      />
    ),
    details: agent.children.length ? (
      <SessionAgentBranches
        agents={agent.children}
        id={disclosure.id}
        expanded={disclosure.expanded}
        onOpen={({ paneKey, agentId }) => {
          const target =
            paneKey === thread.paneKey
              ? thread
              : thread.waitingWorkers?.find((worker) => worker.paneKey === paneKey)
          if (target) {
            open(target)
            openNativeChatSubagent(paneKey, agentId)
          }
        }}
      />
    ) : undefined
  }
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
