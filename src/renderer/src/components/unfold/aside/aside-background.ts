import type { SessionTickets } from '#shared/unfold/project-view-settings'
import type { Worktree } from '#shared/worktree/types'
import { getWorktreeGitIdentityDisplay } from '#shared/worktree/row-display/git-identity-display'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { ticketOfSession } from '../session-tickets'

const namedTicket = (
  tickets: SessionTickets | undefined,
  tabId: string,
  workspaceId: string
): string => {
  const panes = Object.keys(tickets ?? {}).filter((key) => key.startsWith(`${tabId}:`))
  const ticket = ticketOfSession(tickets, panes, workspaceId)
  if (!ticket) {
    return ''
  }
  const name = [ticket.identifier, ticket.title].filter(Boolean).join(' ')
  return ticket.url ? `[${name.replace(/[[\]]/g, '')}](${ticket.url})` : name
}

/**
 * Where a thought came up, for whoever picks its ticket up: the ticket and the branch of the session.
 * Nothing of the conversation itself, because a tracker has other readers.
 */
export function asideBackground(tabId: string, workspace: Worktree): string {
  const ticket = namedTicket(useAppStore.getState().settings?.sessionTickets, tabId, workspace.id)
  const git = workspace.isMainWorktree ? null : getWorktreeGitIdentityDisplay(workspace)
  const branch = git?.kind === 'branch' ? `\`${git.branchName}\`` : ''
  if (ticket && branch) {
    return translate(
      'unfold.aside.fromBoth',
      'Came up while working on {{ticket}}, on {{branch}}.',
      {
        ticket,
        branch
      }
    )
  }
  return ticket || branch
    ? translate('unfold.aside.from', 'Came up while working on {{work}}.', {
        work: ticket || branch
      })
    : ''
}
