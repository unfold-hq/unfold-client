import type { SessionTicket } from '#shared/unfold/project-view-settings'
import type { TicketRow } from '#shared/unfold/unfold-contract'
import type { Worktree } from '#shared/worktree/types'
import { translate } from '@/i18n/i18n'
import { getResolvedExecutionHostIdForWorktree } from '@/lib/workspace/ownership/resolved-worktree-execution-host'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { startThread } from '../../sidebar/threads/start-thread'
import { askUnfold } from '../connection/unfold-client'
import type { ShownProject } from '../project-sidebar/project-selection'
import { expectSession, linkTicket } from '../session-tickets'

const LOOKS = 20
const LOOK_EVERY_MS = 400

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const workspacesOf = (repoId: string): readonly Worktree[] =>
  selectWorktreesByRepo(useAppStore.getState())[repoId] ?? []

/** Unfold opened the branch through the app's own command, so its row can still be on its way here. */
async function openedWorkspace(repoId: string, path: string): Promise<Worktree | undefined> {
  for (let look = 0; look < LOOKS; look += 1) {
    const found = workspacesOf(repoId).find((worktree) => worktree.path === path)
    if (found) {
      return found
    }
    if (look === 0) {
      void appStoreActions.fetchWorktrees(repoId)
    }
    await pause(LOOK_EVERY_MS)
  }
  return undefined
}

const ticketOf = (ticket: TicketRow, workItemId: string): SessionTicket => ({
  sourceId: ticket.source,
  taskId: ticket.id,
  title: ticket.title,
  ...(ticket.identifier ? { identifier: ticket.identifier } : {}),
  ...(ticket.url ? { url: ticket.url } : {}),
  ...(workItemId ? { workItemId } : {})
})

/** The user does the ticket: Unfold keeps it as theirs and a session opens with the ticket ready to send. */
export async function takeTicketYourself(
  project: ShownProject,
  projectId: string,
  ticket: TicketRow
): Promise<{ said: string }> {
  if (!project.repoId) {
    throw new Error(translate('unfold.tickets.noFolder', 'This project has no folder here.'))
  }
  const { workItemId, path, said, message } = await askUnfold('ticket-take', {
    source: ticket.source,
    id: ticket.id,
    project: projectId
  })
  const own = path ? await openedWorkspace(project.repoId, path) : undefined
  const workspaces = workspacesOf(project.repoId)
  const workspace = own ?? workspaces.find(({ isMainWorktree }) => isMainWorktree) ?? workspaces[0]
  const hostId = getResolvedExecutionHostIdForWorktree(useAppStore.getState(), workspace?.id)
  if (!workspace || !hostId) {
    throw new Error(
      translate('unfold.tickets.noWorkspace', 'It is yours now, but its folder did not open here.')
    )
  }
  const link = ticketOf(ticket, workItemId)
  if (own) {
    linkTicket(own.id, link)
  } else {
    expectSession(project.key, link)
  }
  await startThread({ id: workspace.id, hostId }, () => false, {
    launch: { prompt: message, promptDelivery: 'draft' }
  })
  return { said }
}
