import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { create } from 'zustand'
import type { useStructuredAgentSession } from '@/components/native-chat/session/structured/use-structured-agent-session'
import type { AgentType } from '#shared/agent-status/contracts/agent-status-types'
import type { NativeChatMessage } from '#shared/native-chat/native-chat-types'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'

/** A chat that stands open, for what stands beside it. */
export type OpenChat = {
  status?: ReturnType<typeof useStructuredAgentSession>['status']
  questions?: () => Pick<
    ReturnType<typeof useStructuredAgentSession>,
    'prompts' | 'respond' | 'awaitingPromptAuthority'
  >
  tabId: string
  sessionId: string
  agent: AgentType
  worktreeId: string
  /** Its folder is on this computer. */
  here: boolean
  working: boolean
  access?: Pick<NativeChatStructuredComposerTransport, 'optionSnapshot' | 'mcpPanel'>
  /** The last message, which changes with every new one. */
  upTo: string
  messages: () => readonly NativeChatMessage[]
  /** What it is drawn in. */
  pane: () => HTMLElement | null
}

const useOpenChats = create<{ byTab: Readonly<Record<string, OpenChat>> }>(() => ({ byTab: {} }))

export const onOpenChatsChanged = (listener: () => void) => useOpenChats.subscribe(listener)

export function readOpenChat(sessionId: string, worktreeId: string): OpenChat | undefined {
  return Object.values(useOpenChats.getState().byTab).find(
    (chat) => chat.sessionId === sessionId && chat.worktreeId === worktreeId
  )
}

function tellOfChat(chat: OpenChat): () => void {
  useOpenChats.setState(({ byTab }) => ({ byTab: { ...byTab, [chat.tabId]: chat } }))
  return () =>
    useOpenChats.setState(({ byTab }) => {
      const { [chat.tabId]: gone, ...others } = byTab
      return gone === chat ? { byTab: others } : {}
    })
}

export function useOpenChat(tabId: string | undefined): OpenChat | null {
  return useOpenChats(({ byTab }) => (tabId ? (byTab[tabId] ?? null) : null))
}

/** The chat in front, while one of the project's folders holds it. */
export function useChatInFront(repoId: string | null): OpenChat | null {
  const tabId = useAppStoreFields(
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    (state) => selectFrontTab(state)?.id
  )
  const chat = useOpenChat(tabId)
  return chat && repoId && chat.worktreeId.startsWith(`${repoId}::`) ? chat : null
}

/** Tells what stands beside the chat when it starts, stops or gets a message, and lets that read the messages itself. */
export function useTellOpenChat(
  pane: {
    tabId: string
    sessionId: string
    agent: AgentType
    target: { kind: string }
    worktreeId: string | null
  },
  controller: Pick<
    ReturnType<typeof useStructuredAgentSession>,
    'messages' | 'isWorking' | 'prompts' | 'respond' | 'awaitingPromptAuthority' | 'status'
  >,
  rootRef: RefObject<HTMLElement | null>,
  access: NativeChatStructuredComposerTransport
): void {
  const { optionSnapshot, mcpPanel } = access
  const wanted = useAppStoreKey('settings', showsProjectView)
  const { tabId, sessionId, agent, worktreeId } = pane
  const here = pane.target.kind === 'local'
  const { messages, isWorking } = controller
  const upTo = messages.at(-1)?.id ?? ''
  const session = useRef(controller)
  const version = JSON.stringify(controller.prompts.map((p) => [p.itemId, p.revision]))
  const { status, awaitingPromptAuthority } = controller
  const latest = useRef(messages)
  useLayoutEffect(() => {
    session.current = controller
    latest.current = messages
  })
  useEffect(() => {
    if (!wanted || !worktreeId) {
      return
    }
    const chat: OpenChat = {
      tabId,
      sessionId,
      agent,
      worktreeId,
      here,
      working: isWorking,
      status,
      questions: () => session.current,
      access: { optionSnapshot, mcpPanel },
      upTo,
      messages: () => latest.current,
      pane: () => rootRef.current
    }
    return tellOfChat(chat)
  }, [
    wanted,
    tabId,
    sessionId,
    agent,
    worktreeId,
    here,
    isWorking,
    upTo,
    version,
    awaitingPromptAuthority,
    status,
    rootRef,
    optionSnapshot,
    mcpPanel
  ])
}
