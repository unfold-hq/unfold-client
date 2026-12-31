import type { SessionTickets } from '#shared/unfold/project-view-settings'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useWorktreeById } from '@/store/workspaces/selection/use-selected-worktree'

const workspaceOf = (tickets: SessionTickets | undefined, workItemId: string): string | null =>
  Object.entries(tickets ?? {}).findLast(([, ticket]) => ticket.workItemId === workItemId)?.[0] ??
  null

/** Opens the workspace the person does this work in, where that is on this computer. */
export function useWorkSession(workItemId: string): (() => void) | undefined {
  const workspace = useAppStoreKey('settings', (settings) =>
    workItemId ? workspaceOf(settings?.sessionTickets, workItemId) : null
  )
  const known = useWorktreeById(workspace)
  return known && workspace ? () => void activateAndRevealWorkspace(workspace) : undefined
}
