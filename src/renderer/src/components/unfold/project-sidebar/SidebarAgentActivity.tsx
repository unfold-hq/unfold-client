import { openNativeChatSubagent } from '@/lib/agent-session/navigation/native-chat-open-subagent'
import { useMemo } from 'react'
import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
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
  activityDots,
  threadAgentActivity,
  type SidebarAgentActivity
} from './sidebar-agent-activity'

const VISIBLE_DOTS = 8

function AgentDot({ state }: { state: AgentListStatus }): React.JSX.Element {
  return (
    <span
      aria-hidden
      data-agent-dot={state}
      className={cn(
        'relative inline-flex size-1.5 shrink-0 rounded-full bg-current',
        state === 'working'
          ? 'text-status-success'
          : agentListStatusNeedsYou(state) || state === 'unconfirmed'
            ? 'text-status-warning-text'
            : state === 'failed'
              ? 'text-destructive'
              : 'text-muted-foreground/60'
      )}
    >
      {state === 'working' && (
        <span className="absolute -inset-0.5 rounded-full bg-current text-status-success/30 motion-safe:animate-pulse" />
      )}
    </span>
  )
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
  const state = agentStateLabel(agent.state, t)
  const line = (
    <>
      <AgentDot state={agent.state} />
      <span className="min-w-0 flex-1 wrap-anywhere">{agent.name || state}</span>
      {agent.name && <span className="text-muted-foreground">{state}</span>}
    </>
  )
  const lineClass = 'flex min-h-6 items-center gap-2 rounded-sm px-1 py-0.5 text-xs'
  const destination = agent.destination
  const open = destination && onOpen ? () => onOpen(destination) : undefined
  const openLabel = agent.name
    ? t('unfold.activity.openAgent', 'Open {{name}}', { name: agent.name })
    : t('unfold.activity.openUnnamedAgent', 'Open agent')
  return (
    <li className="relative">
      {agent.children.length ? (
        <details className="group/agent-details">
          <summary
            className={cn(
              lineClass,
              'cursor-pointer list-none hover:bg-accent [&::-webkit-details-marker]:hidden',
              open && 'pe-7'
            )}
          >
            <ChevronRight
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground group-open/agent-details:rotate-90"
            />
            {line}
          </summary>
          <ul className="ml-2 border-l border-border pl-2">
            {agent.children.map((child) => (
              <AgentDetails key={child.id} agent={child} onOpen={onOpen} />
            ))}
          </ul>
        </details>
      ) : open ? (
        <button
          type="button"
          className={cn(lineClass, 'w-full ps-6 text-start hover:bg-accent')}
          onClick={open}
        >
          {line}
        </button>
      ) : (
        <div className={cn(lineClass, 'ps-6')}>{line}</div>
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

export function AgentActivity({
  name,
  agents,
  disclosure
}: {
  name: string
  agents: readonly SidebarAgentActivity[]
  disclosure?: { id: string; expanded: boolean; toggle: () => void }
}): React.JSX.Element | null {
  const t = useTranslate()
  const dots = activityDots(agents).sort(
    (a, b) => AGENT_LIST_STATUS_RANK[a.state] - AGENT_LIST_STATUS_RANK[b.state]
  )
  if (!agents.length) {
    return null
  }
  const states = dots.length
    ? dots.map(({ state }) => state)
    : [agents.length === 1 ? agents[0]!.state : ('idle' as const)]
  const counts = new Map<AgentListStatus, number>()
  for (const state of dots.length ? states : agents.map(({ state }) => state)) {
    counts.set(state, (counts.get(state) ?? 0) + 1)
  }
  const label = [
    t('unfold.activity.label', 'Agent activity in {{name}}', { name }),
    ...[...counts].map(([state, count]) => `${agentStateLabel(state, t)} (${count})`)
  ].join(' · ')
  const overflow = states.length - VISIBLE_DOTS
  const indicator = (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={disclosure?.expanded}
      aria-controls={disclosure?.id}
      onClick={disclosure?.toggle}
      className="pointer-events-auto relative inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-sm px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-worktree-sidebar-ring"
    >
      {states.slice(0, VISIBLE_DOTS).map((state, index) => (
        <AgentDot key={dots[index]?.id ?? 'idle'} state={state} />
      ))}
      {overflow > 0 && (
        <span aria-hidden className="text-3xs tabular-nums text-muted-foreground">
          +{overflow}
        </span>
      )}
      {disclosure && (
        <ChevronRight
          className={cn('size-3 text-muted-foreground', disclosure.expanded && 'rotate-90')}
          aria-hidden
        />
      )}
    </button>
  )
  if (disclosure) {
    return indicator
  }
  return (
    <Popover>
      <PopoverTrigger asChild>{indicator}</PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        aria-label={label}
        scrollable
        tone="menu"
        className="w-72 max-w-[var(--radix-popover-content-available-width)]"
      >
        <div className="p-2">
          {(agents.length !== 1 || agents[0]?.name !== name) && (
            <p className="px-1 pb-1 text-xs font-semibold wrap-anywhere">{name}</p>
          )}
          <ul>
            {agents.map((agent) => (
              <AgentDetails key={agent.id} agent={agent} />
            ))}
          </ul>
        </div>
      </PopoverContent>
    </Popover>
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
    <div id={id} hidden={!expanded} className="ms-4 border-s border-border ps-1 pt-0.5">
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
          <ul className="ms-2 border-s border-border ps-2">
            {finished.map((agent) => (
              <AgentDetails key={agent.id} agent={agent} onOpen={onOpen} />
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export function renderSessionAgentActivity(
  thread: SidebarThread,
  title: string,
  disclosure: { id: string; expanded: boolean; toggle: () => void },
  open: (thread: SidebarThread) => void
) {
  const agent = threadAgentActivity(thread, title)
  if (!agent) {
    return undefined
  }
  if (!agent.children.length) {
    return { indicator: <AgentActivity name={title} agents={[agent]} /> }
  }
  return {
    indicator: <AgentActivity name={title} agents={[agent]} disclosure={disclosure} />,
    details: (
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
    )
  }
}

export function ThreadGroupActivity({
  name,
  threads
}: {
  name: string
  threads: readonly SidebarThread[]
}): React.JSX.Element | null {
  const current = useUnifiedThreads(
    useShallow((state) => threads.map((thread) => currentThread(state, thread)))
  )
  const agents = useMemo(
    () => current.flatMap((thread) => threadAgentActivity(thread) ?? []),
    [current]
  )
  return <AgentActivity name={name} agents={agents} />
}
