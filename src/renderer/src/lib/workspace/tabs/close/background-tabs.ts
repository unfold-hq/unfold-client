import { create } from 'zustand'
import type { Tab } from '#shared/workspace-layout/tab-groups/tab-types'
import type { AppState } from '@/store/types'

type BackgroundTab = Pick<Tab, 'id' | 'worktreeId' | 'entityId' | 'executionHostId' | 'createdAt'>

export const useBackgroundTabs = create<ReadonlyMap<string, BackgroundTab>>(() => new Map())

export function revealTabs(ids: string[]): void {
  const tabs = useBackgroundTabs.getState()
  if (!ids.some((id) => tabs.has(id))) {
    return
  }
  const next = new Map(tabs)
  for (const id of ids) {
    next.delete(id)
  }
  useBackgroundTabs.setState(next, true)
}

export function matchesBackgroundTab(tab: Tab, entry?: BackgroundTab): boolean {
  return (
    entry !== undefined &&
    tab.worktreeId === entry.worktreeId &&
    tab.entityId === entry.entityId &&
    tab.executionHostId === entry.executionHostId &&
    tab.createdAt === entry.createdAt &&
    tab.id === entry.id
  )
}

export function isAgentTab(state: AppState, tab: Tab): boolean {
  const { worktreeId, entityId } = tab
  if (tab.contentType === 'terminal') {
    const terminal = state.tabsByWorktree?.[worktreeId]?.find((item) => item.id === entityId)
    if (!terminal?.launchAgent && !terminal?.agentLaunchPane) {
      const statuses = state.agentStatusByPaneKey
      const found = Array.from(statuses?.keysForTab(entityId) ?? []).some((key) => {
        const agent = statuses.get(key)?.agentType
        return agent && agent !== 'unknown'
      })
      if (!found) {
        return false
      }
    }
  } else if (tab.contentType !== 'agent-session') {
    return false
  }
  return true
}

export function backgroundAgentTab(state: AppState, tab: Tab): boolean {
  return isAgentTab(state, tab) && backgroundTabs(state, tab, [tab])
}

export function backgroundTabs(state: AppState, tab: Tab, tabs: Tab[]): boolean {
  const { worktreeId } = tab
  const group = state.groupsByWorktree?.[worktreeId]?.find((item) => item.id === tab.groupId)
  const hidden = new Map(useBackgroundTabs.getState())
  for (const { id, entityId, executionHostId, createdAt } of tabs) {
    hidden.set(id, { id, entityId, worktreeId, executionHostId, createdAt })
  }
  useBackgroundTabs.setState(hidden, true)
  if (group && tabs.some((item) => item.id === group.activeTabId)) {
    const next = [...(group.recentTabIds ?? []), ...group.tabOrder].find(
      (candidate) => group.tabOrder.includes(candidate) && !hidden.has(candidate)
    )
    if (next) {
      state.activateTab(next, { worktreeId })
    } else if (
      state.activeWorktreeId === worktreeId &&
      state.groupsByWorktree[worktreeId]?.length === 1 &&
      state.settings?.experimentalUnifiedSidebar
    ) {
      state.openStartPage()
    }
  }
  return true
}
