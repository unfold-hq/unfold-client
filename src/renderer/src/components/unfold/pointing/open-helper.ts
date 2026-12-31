import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { revealAgentPane } from '@/lib/workspace/activation/reveal-agent-pane'
import { useAppStore } from '@/store'

/** Brings the agent's chat or terminal to the front. */
export function openHelper(worktreeId: string, paneKey: string): void {
  const sessionId = chatPaneKeySessionId(paneKey)
  const [ownTab = '', leafId = null] = sessionId ? [] : paneKey.split(':')
  const tabId = sessionId
    ? (useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []).find(
        ({ entityId }) => entityId === sessionId
      )?.id
    : ownTab
  if (tabId) {
    revealAgentPane({ worktreeId, tabId, leafId, executionHostId: null })
  }
}
