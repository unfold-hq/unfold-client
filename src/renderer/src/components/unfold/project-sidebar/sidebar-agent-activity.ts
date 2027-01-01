import {
  agentChildRowContextForParent,
  buildAgentChildRowModels,
  buildLegacyAgentChildRowModels,
  type AgentChildRowModel
} from '#shared/agent-status/presentation/agent-child-row-model'
import { deriveAgentChildDisplayState } from '#shared/agent-status/child-work/agent-status-child-work-display'
import type { AgentChildWorkView } from '#shared/agent-status/child-work/agent-status-child-work-view'
import { agentVerdictDisplayMark } from '#shared/agent-status/lifecycle/agent-main-agent-verdict'
import type { AgentListStatus } from '#shared/agent-status/presentation/agent-list-status'
import type { AgentPaneThread } from '../../activity/threads/activity-thread-types'
import type { SidebarThread } from '../../sidebar/threads/thread-record'

export type SidebarAgentActivity = {
  id: string
  name: string
  state: AgentListStatus
  destination?: { paneKey: string; agentId: string }
  children: readonly SidebarAgentActivity[]
}

function needsActivityDot(state: AgentListStatus): boolean {
  return state !== 'idle' && state !== 'done' && state !== 'interrupted'
}

function childAgents(
  rows: readonly AgentChildRowModel[],
  pane: string,
  byId: ReadonlyMap<string, AgentChildWorkView>,
  navigable: boolean
): SidebarAgentActivity[] {
  return rows.flatMap((row) => {
    const children = childAgents(row.owned, pane, byId, navigable)
    const source = byId.get(row.id)
    const state =
      source && row.displayState !== 'unverifiable'
        ? deriveAgentChildDisplayState(source, null)
        : row.displayState
    return row.kind === 'agent'
      ? [
          {
            id: `${pane}\0${row.id}`,
            name: [row.name, row.idSuffix].filter(Boolean).join(' · '),
            state,
            ...(navigable && row.providerId
              ? { destination: { paneKey: pane, agentId: row.providerId } }
              : {}),
            children
          }
        ]
      : children
  })
}

function paneActivity(
  thread: AgentPaneThread,
  name = thread.paneTitle
): SidebarAgentActivity | null {
  const liveEntry = thread.currentAgentEntry ?? thread.paneEntry
  const entry = liveEntry ?? thread.latestEvent?.entry
  const current = thread.currentAgentState
  if (!entry && !current) {
    return null
  }
  const context = liveEntry && agentChildRowContextForParent(liveEntry, current !== 'unverifiable')
  const rows =
    liveEntry && context
      ? liveEntry.children
        ? buildAgentChildRowModels(liveEntry.children, context)
        : buildLegacyAgentChildRowModels(liveEntry.subagents ?? [], context)
      : []
  const verdict = entry && agentVerdictDisplayMark(entry)
  const state =
    current === 'unverifiable'
      ? current
      : (verdict ??
        entry?.mainAgent?.state ??
        current ??
        (entry?.state === 'done' ? 'done' : 'idle'))
  const byId = new Map(liveEntry?.children?.map((child) => [child.id, child]))
  return {
    id: thread.paneKey,
    name,
    state,
    children: childAgents(rows, thread.paneKey, byId, liveEntry?.structuredHostOwned === true)
  }
}

export function threadAgentActivity(
  thread: SidebarThread,
  name?: string
): SidebarAgentActivity | null {
  if (thread.plainTerminal || thread.saved) {
    return null
  }
  const workers = new Map(
    (thread.waitingWorkers ?? []).flatMap((worker) => {
      const activity = paneActivity(worker)
      return activity ? [[worker.paneKey, activity] as const] : []
    })
  )
  for (const { pane, approval } of thread.waitingWorkerRequests ?? []) {
    if (!workers.has(pane)) {
      workers.set(pane, {
        id: pane,
        name: '',
        state: approval === undefined ? 'waiting' : 'blocked',
        children: []
      })
    }
  }
  const root = paneActivity(thread, name)
  if (!root && workers.size === 0) {
    return null
  }
  return {
    id: thread.paneKey,
    name: name ?? thread.paneTitle,
    state: root?.state ?? 'idle',
    children: [...(root?.children ?? []), ...workers.values()]
  }
}

export function activityDots(roots: readonly SidebarAgentActivity[]): SidebarAgentActivity[] {
  const dots = new Map<string, SidebarAgentActivity>()
  function visit(agent: SidebarAgentActivity): void {
    if (needsActivityDot(agent.state)) {
      dots.set(agent.id, agent)
    }
    agent.children.forEach(visit)
  }
  roots.forEach(visit)
  return [...dots.values()]
}
