import { chatPaneKey } from '#shared/agent-session/view/structured-agent-session-projection'
import type { SessionTicket } from '#shared/unfold/project-view-settings'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useUnifiedThreads } from '../../sidebar/threads/unified/unified-threads-store'
import { ticketOfSession } from '../session-tickets'
import type { OpenChat } from './open-chats'

const keysOf = (pane: string, saved: string | undefined): readonly string[] =>
  saved && saved !== pane ? [saved, pane] : [pane]

/** What a chat's row on the left goes by: its saved key once it has one, and its pane. */
export function chatKeys(sessionId: string): readonly string[] {
  const pane = chatPaneKey(sessionId)
  return keysOf(pane, useUnifiedThreads.getState().records.get(pane)?.key)
}

/** The ticket that the chat works on, or that it left as. */
export function useChatTicket({
  sessionId,
  worktreeId
}: Pick<OpenChat, 'sessionId' | 'worktreeId'>): SessionTicket | undefined {
  const pane = chatPaneKey(sessionId)
  const saved = useUnifiedThreads(({ records }) => records.get(pane)?.key)
  return useAppStoreKey('settings', (settings) =>
    ticketOfSession(settings?.sessionTickets, keysOf(pane, saved), worktreeId)
  )
}
