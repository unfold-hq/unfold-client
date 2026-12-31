import type { SessionTicket, SessionTickets } from '#shared/unfold/project-view-settings'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'

/** Tickets whose session is on its way: a session has no key before it stands in the list. */
const expected = new Map<string, SessionTicket>()

/** The ticket a session works on: its own, or the one its workspace was made for. */
export const ticketOfSession = (
  tickets: SessionTickets | undefined,
  sessionKeys: readonly string[],
  workspaceId: string
): SessionTicket | undefined =>
  [...sessionKeys, workspaceId].map((key) => tickets?.[key]).find(Boolean)

/** `key` is a session's, or a workspace's where every session there works on the ticket. */
export function linkTicket(key: string, ticket: SessionTicket): void {
  const { sessionTickets } = useAppStore.getState().settings ?? {}
  if (sessionTickets?.[key]?.taskId !== ticket.taskId) {
    void appStoreActions.updateSettings({ sessionTickets: { ...sessionTickets, [key]: ticket } })
  }
}

/** What changed about a session's own ticket, under every key that the session goes by. */
export function keepSessionTicket(keys: readonly string[], ticket: SessionTicket): void {
  const { sessionTickets } = useAppStore.getState().settings ?? {}
  void appStoreActions.updateSettings({
    sessionTickets: { ...sessionTickets, ...Object.fromEntries(keys.map((key) => [key, ticket])) }
  })
}

/** The user has the chat's ticket again. Its row may go by another key by now, so every key counts. */
export function takeBackSessionTicket(sessionId: string): void {
  const { sessionTickets } = useAppStore.getState().settings ?? {}
  const yours = Object.entries(sessionTickets ?? {}).map(([key, ticket]) => {
    const { handedOver, ...rest } = ticket
    return [key, handedOver?.sessionId === sessionId ? rest : ticket]
  })
  void appStoreActions.updateSettings({ sessionTickets: Object.fromEntries(yours) })
}

/** The next new session of the project works on this ticket. */
export function expectSession(projectKey: string, ticket: SessionTicket): void {
  expected.set(projectKey, ticket)
}

export function arrivedSession(projectKey: string, sessionKey: string): void {
  const ticket = expected.get(projectKey)
  if (ticket) {
    expected.delete(projectKey)
    linkTicket(sessionKey, ticket)
  }
}
