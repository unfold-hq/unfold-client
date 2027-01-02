import { useCallback } from 'react'
import { worktreeReadStateWrite } from '../../host-screen/workspace-actions/workspace-row-menu-operations'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import type { Worktree } from '../../worktree/workspace-list/workspace-list-types'
import type { MobileHomeData } from '../use-mobile-home-data'

export function useOpenHomeWorkspace(clients: MobileHomeData['allClients']) {
  const openMobileSession = useOpenMobileSession()
  return useCallback(
    (row: Worktree, hostId?: string, paneKey?: string) => {
      if (!hostId) {
        return
      }
      if (row.unread) {
        readOnArrival(clients, hostId, row)
      }
      openMobileSession({
        hostId,
        worktreeId: row.worktreeId,
        name: row.displayName.trim() || row.repo,
        ...(row.hostId?.startsWith('runtime:') ? { executionHost: row.hostId } : {}),
        standalone: true,
        ...(paneKey ? { paneKey } : {})
      })
    },
    [openMobileSession, clients]
  )
}

function readOnArrival(clients: MobileHomeData['allClients'], hostId: string, row: Worktree): void {
  const entry = clients.find((candidate) => candidate.hostId === hostId)
  if (!entry || entry.state !== 'connected' || row.hostId?.startsWith('runtime:')) {
    return
  }
  void worktreeReadStateWrite
    .request(entry.client, { worktree: `id:${row.worktreeId}`, isUnread: false })
    .catch((error: unknown) => console.warn('[home] could not read the workspace on open', error))
}
