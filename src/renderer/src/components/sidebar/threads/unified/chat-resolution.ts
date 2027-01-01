import { hasNewMessage } from '../snooze/snooze-history'
import { readNativeChatComposerDraft } from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/store/native-chat/drafts/native-chat-draft-scope'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import { nativeChatSendShortcut } from '#shared/native-chat/input/composer/native-chat-send-shortcut'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { isMacPlatform } from '@/lib/keyboard/native-chat-shortcut'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useAppStore } from '@/store'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import type { SavedThread } from '../thread-record'

function hasDraft(sessionId: string): boolean {
  const draft = readNativeChatComposerDraft(structuredAgentSessionDraftScopeKey(sessionId))
  return !!draft.text.trim() || draft.images.length > 0
}

function resolutionShortcut(event: KeyboardEvent): string | undefined {
  if (
    event.key !== 'Enter' ||
    !event.altKey ||
    !event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.defaultPrevented ||
    !isMacPlatform() ||
    isImeOwnedKeyboardEvent(event)
  ) {
    return
  }
  const state = useAppStore.getState()
  const front = selectFrontTab(state)
  if (
    front?.contentType !== 'agent-session' ||
    hasDraft(front.entityId) ||
    !(event.target instanceof HTMLElement)
  ) {
    return
  }
  const target = event.target
  if (
    target.closest(
      '[role="dialog"], [role="menu"], input, textarea, [data-native-chat-answer-field]'
    )
  ) {
    return
  }
  const composer = target.closest('[data-native-chat-composer-scope]')
  if (
    composer
      ? nativeChatSendShortcut(state.settings) === 'mod-enter' ||
        !!target.closest('[contenteditable=true]')?.textContent?.trim()
      : target.isContentEditable
  ) {
    return
  }
  return chatPaneKey(front.entityId)
}

function status(pane: string) {
  return useAppStore.getState().agentStatusByPaneKey.projection.row(pane)?.entry
}

export function chatResolution(
  record: (pane: string) => SavedThread | undefined,
  resolve: (pane: string, agent: boolean) => void
) {
  const requests = new Map<string, SavedThread>()
  function request(sessionId: string) {
    const pane = chatPaneKey(sessionId)
    const row = record(pane)
    const entry = status(pane)
    if (
      row?.chat === sessionId &&
      row.host === LOCAL_EXECUTION_HOST_ID &&
      row.turn &&
      !hasDraft(sessionId) &&
      !row.done &&
      !row.pendingClose &&
      entry?.state === 'working' &&
      !entry.pendingPromptIds?.length &&
      !entry.commandOnly &&
      entry.mainAgent?.state === 'working' &&
      !entry.restoredUnconfirmed
    ) {
      requests.set(pane, row)
    }
  }
  function flush() {
    for (const [pane, original] of requests) {
      const row = record(pane)
      const entry = status(pane)
      if (
        !row ||
        row.key !== original.key ||
        row.turn !== original.turn ||
        hasNewMessage(row, original) ||
        !row.chat ||
        hasDraft(row.chat) ||
        row.done ||
        row.pendingClose ||
        !entry ||
        entry.pendingPromptIds?.length ||
        entry.restoredUnconfirmed ||
        entry.interrupted ||
        entry.sessionBoundary ||
        entry.turnFaultId ||
        entry.mainAgent?.stopping ||
        entry.commandOnly
      ) {
        requests.delete(pane)
        continue
      }
      if (entry.state === 'working' && entry.mainAgent?.state === 'working') {
        continue
      }
      requests.delete(pane)
      if (
        entry.state === 'done' &&
        entry.mainAgent?.state === 'done' &&
        entry.mainAgent.outcome === 'success'
      ) {
        resolve(pane, true)
      }
    }
  }
  function listen() {
    const stop = window.api.ui.onResolveOwnChat?.(request)
    const keydown = (event: KeyboardEvent) => {
      const pane = resolutionShortcut(event)
      if (!pane || !record(pane)?.chat) {
        return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) {
        resolve(pane, false)
      }
    }
    addAppKeyListener('keydown', keydown, { first: true })
    return () => {
      requests.clear()
      stop?.()
      removeAppKeyListener('keydown', keydown)
    }
  }
  return { listen, flush }
}
