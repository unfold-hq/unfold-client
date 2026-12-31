import type { NativeChatVisualOwner } from '@/lib/agent-session/tab-identity/native-chat-visual-owner'
import { createWebRuntimeSessionTerminalOnHost } from '@/runtime/hosted-terminals/creation/web-runtime-terminal-creation'
import { sendRuntimePtyInputVerified } from '@/runtime/hosted-terminals/input/runtime-terminal-verified-input'
import { captureRemotePtyOwner } from '@/runtime/hosted-terminals/streams/runtime-terminal-data-subscription'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { shellCommandDraft } from './shell-command-draft'

async function openEmptyTerminal({ target, worktreeId, tabId }: NativeChatVisualOwner) {
  const options = { viewMode: 'terminal', activate: true, afterTabId: tabId } as const
  if (target.kind === 'environment') {
    const result = await createWebRuntimeSessionTerminalOnHost(
      { ...options, worktreeId, environmentId: target.environmentId },
      { userAct: true }
    )
    return result.status === 'created' ? result.mirroredTabId : undefined
  }
  const tab = appStoreActions.createTab(worktreeId, undefined, undefined, options)
  appStoreActions.setActiveTabType('terminal', worktreeId)
  return tab.id
}

function waitForShell(tabId: string, signal: AbortSignal): Promise<string | null> {
  return new Promise((resolve) => {
    const finish = (id: string | null) => {
      unsubscribe()
      window.clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      resolve(id)
    }
    const cancel = () => finish(null)
    const check = () => {
      const ids = useAppStore.getState().ptyIdsByTabId[tabId]
      if (ids?.length) {
        finish(ids.length === 1 ? ids[0] : null)
      }
    }
    const timer = window.setTimeout(cancel, 15000)
    const unsubscribe = subscribeAppStoreKeys(['ptyIdsByTabId'], check)
    signal.addEventListener('abort', cancel, { once: true })
    check()
  })
}

export async function openShellCommandDraft(
  owner: NativeChatVisualOwner,
  language: string,
  code: string
): Promise<boolean> {
  const line = shellCommandDraft(language, code)
  if (!line) {
    return false
  }
  const controller = new AbortController()
  const cancel = () => controller.abort()
  window.addEventListener('keydown', cancel, true)
  window.addEventListener('paste', cancel, true)
  try {
    const tabId = await openEmptyTerminal(owner)
    if (!tabId || controller.signal.aborted) {
      return false
    }
    const ptyId = await waitForShell(tabId, controller.signal)
    if (!ptyId) {
      return false
    }
    return await sendRuntimePtyInputVerified(ptyId, line, 'driving', {
      owner: captureRemotePtyOwner(ptyId),
      requireWriteSettlement: true,
      isCancelled: () => {
        const state = useAppStore.getState()
        const ids = state.ptyIdsByTabId[tabId]
        return (
          controller.signal.aborted ||
          state.activeTabId !== tabId ||
          state.activeWorktreeId !== owner.worktreeId ||
          ids?.length !== 1 ||
          ids[0] !== ptyId
        )
      }
    })
  } finally {
    window.removeEventListener('keydown', cancel, true)
    window.removeEventListener('paste', cancel, true)
  }
}
