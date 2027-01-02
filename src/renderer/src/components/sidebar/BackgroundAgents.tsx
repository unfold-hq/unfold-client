import { useCallback, useSyncExternalStore } from 'react'
import type { Tab } from '#shared/workspace-layout/tab-groups/tab-types'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { useAppStoreEntry, useAppStoreFields } from '@/store/use-app-store-keys'
import {
  matchesBackgroundTab,
  useBackgroundTabs,
  revealTabs
} from '@/lib/workspace/tabs/close/background-tabs'
import { getTerminalTabActivityFlags } from '../tab-bar/terminal-tabs/terminal-tab-activity-status'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import {
  useChatTabOwner,
  useStructuredChatTabNaming
} from '@/runtime/native-chat/naming/structured-conversation-name'

function ChatStatus({ tab }: { tab: Tab }) {
  const t = useTranslate()
  const target = structuredAgentSessionTargetForHost(useChatTabOwner(tab))
  const feed = target && getStructuredAgentSessionStatusFeed(target)
  const subscribe = useCallback(
    (listener: () => void) => feed?.subscribeSession(tab.entityId, listener) ?? (() => {}),
    [feed, tab.entityId]
  )
  const status = useSyncExternalStore(
    subscribe,
    () => feed?.getSnapshot().get(tab.entityId)?.status
  )
  if (status === 'attention') {
    return t('backgroundTabs.attention', 'Needs attention')
  }
  if (status === 'working') {
    return t('backgroundTabs.working', 'Working')
  }
  if (status === 'idle') {
    return t('backgroundTabs.idle', 'Idle')
  }
  return null
}

function TerminalStatus({ tab }: { tab: Tab }) {
  const t = useTranslate()
  return useAppStoreFields(['agentStatusByPaneKey', 'agentStatusEpoch'], (state) => {
    const flags = getTerminalTabActivityFlags(
      state.agentStatusByPaneKey,
      state.agentStatusEpoch,
      tab.entityId
    )
    if (flags?.hasPermission || flags?.hasFailed || flags?.hasInterrupted) {
      return t('backgroundTabs.attention', 'Needs attention')
    }
    if (flags?.hasLiveWorking) {
      return t('backgroundTabs.working', 'Working')
    }
    if (flags?.hasLiveDone) {
      return t('backgroundTabs.done', 'Done')
    }
    return null
  })
}

function openBackgroundTab(tab: Tab) {
  const { worktreeId, id } = tab
  const state = useAppStore.getState()
  const entry = useBackgroundTabs.getState().get(id)
  if (!state.unifiedTabsByWorktree[worktreeId]?.some((item) => matchesBackgroundTab(item, entry))) {
    return
  }
  if (!state.setActiveWorktree(worktreeId, tab.executionHostId)) {
    return
  }
  revealTabs([id])
  useAppStore.getState().activateTab(id, { worktreeId })
}

function BackgroundAgent({ id, worktreeId }: { id: string; worktreeId: string }) {
  const entry = useBackgroundTabs((tabs) => tabs.get(id))
  const tab = useAppStoreEntry('unifiedTabsByWorktree', worktreeId, (tabs) =>
    tabs?.find((item) => matchesBackgroundTab(item, entry))
  )
  const naming = useStructuredChatTabNaming(tab?.contentType === 'agent-session' ? tab : undefined)
  if (!tab) {
    return null
  }
  const chat = tab.contentType === 'agent-session'
  const name = naming.userNamed ? naming.name : tab.customLabel || naming.name
  return (
    <button
      type="button"
      className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-accent"
      onClick={() => openBackgroundTab(tab)}
    >
      <span className="min-w-0 flex-1 truncate">
        {name || tab.customLabel || tab.generatedLabel || tab.label}
      </span>
      <span className="text-muted-foreground">
        {chat ? <ChatStatus tab={tab} /> : <TerminalStatus tab={tab} />}
      </span>
    </button>
  )
}

export function BackgroundAgents() {
  const tabs = useBackgroundTabs()
  const t = useTranslate()
  if (!tabs.size) {
    return null
  }
  return (
    <details
      open
      className="mx-2 max-h-48 shrink-0 overflow-y-auto scrollbar-sleek has-[>div:empty]:hidden"
    >
      <summary className="cursor-pointer px-2 py-1 text-xs text-muted-foreground">
        {t('backgroundTabs.title', 'Background agents')}
      </summary>
      <div>
        {Array.from(tabs.values(), (tab) => (
          <BackgroundAgent key={tab.id} id={tab.id} worktreeId={tab.worktreeId} />
        ))}
      </div>
    </details>
  )
}
