import type { Tab } from '#shared/workspace-layout/tab-groups/tab-types'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'
import { isBotChatTab } from '@/lib/bots/workspaces/bot-workspace'
import {
  backgroundTabs,
  isAgentTab,
  useBackgroundTabs
} from '@/lib/workspace/tabs/close/background-tabs'
import { structuredAgentSessionTargetForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { getTerminalTabActivityFlags } from './terminal-tab-activity-status'

function isIdle(state: AppState, tab: Tab) {
  if (tab.contentType === 'agent-session') {
    const target = structuredAgentSessionTargetForTab(state, tab)
    return (
      target &&
      getStructuredAgentSessionStatusFeed(target).getSnapshot().get(tab.entityId)?.status === 'idle'
    )
  }
  const flags = getTerminalTabActivityFlags(
    state.agentStatusByPaneKey,
    state.agentStatusEpoch,
    tab.entityId
  )
  return (
    flags?.hasLiveDone &&
    !flags.hasPermission &&
    !flags.hasLiveWorking &&
    !flags.hasLiveMonitoring &&
    !flags.hasFailed &&
    !flags.hasInterrupted &&
    !flags.hasUnconfirmed
  )
}

export function backgroundAgentGroup(worktreeId: string, visibleId: string, idleOnly: boolean) {
  const state = useAppStore.getState()
  const tabs = state.unifiedTabsByWorktree[worktreeId] ?? []
  const source =
    tabs.find((item) => item.id === visibleId) ??
    tabs.find((item) => item.contentType === 'terminal' && item.entityId === visibleId)
  if (!source) {
    return
  }
  const hidden = useBackgroundTabs.getState()
  const selected = tabs.filter(
    (tab) =>
      tab.groupId === source.groupId &&
      !tab.isPinned &&
      !hidden.has(tab.id) &&
      isAgentTab(state, tab) &&
      !isBotChatTab(tab, state) &&
      (!idleOnly || isIdle(state, tab))
  )
  if (selected.length) {
    backgroundTabs(state, source, selected)
  }
}
