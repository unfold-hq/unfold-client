import { useState } from 'react'
import { toast } from 'sonner'
import type { HandedOver, SessionTicket } from '#shared/unfold/project-view-settings'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import {
  branchSwitchExistingBranch,
  switchRuntimeGitBranch
} from '@/runtime/source-control/git/runtime-git-branch-client'
import { getRuntimeGitStatus } from '@/runtime/source-control/git/runtime-git-status-client'
import {
  fastForwardRuntimeGit,
  fetchRuntimeGit
} from '@/runtime/source-control/git/runtime-git-sync-client'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { askUnfold } from '../connection/unfold-client'
import { openSession } from '../open-session'
import { takeBackSessionTicket } from '../session-tickets'
import { chatFolder } from './goes-along'
import { emptySheet } from './sheet'
import { keepSheet } from './sheets'
import { whyNot } from './why-not'

/** The branch with what the agents added to it. The folder is left alone while it holds other work. */
async function openBranch({ workspaceId, branch }: HandedOver): Promise<void> {
  const folder = branch ? chatFolder(workspaceId) : null
  if (!folder) {
    return
  }
  const { context } = folder
  const status = await getRuntimeGitStatus(context, { includeLineStats: false })
  const stands = status.branch?.replace(/^refs\/heads\//, '') === branch
  if (!stands && status.entries.length > 0) {
    throw new Error(
      translate(
        'unfold.sheet.folderBusy',
        'Your folder has other changes, so it stays as it is. The work is on {{branch}}.',
        { branch }
      )
    )
  }
  await fetchRuntimeGit(context)
  if (!stands) {
    await switchRuntimeGitBranch(context, { kind: 'local', name: branch }).catch(
      (error: unknown) => {
        if (branchSwitchExistingBranch(error) !== branch) {
          throw error
        }
      }
    )
  }
  await fastForwardRuntimeGit(context)
}

/** The work is yours again: the agents stop, the chat opens where it was, and the folder gets their changes. */
async function bringBack(workItemId: string, handedOver: HandedOver): Promise<void> {
  await askUnfold('work-bring-back', { id: workItemId })
  const { sessionId, cameFrom } = handedOver
  takeBackSessionTicket(sessionId)
  // So that the folder goes back there again when the chat leaves once more.
  keepSheet(sessionId, { ...emptySheet(), folded: true, ...(cameFrom ? { cameFrom } : {}) })
  await openSession(handedOver, { kind: 'local' })
  await openBranch(handedOver).catch((error: unknown) =>
    toast.info(translate('unfold.sheet.branchWaits', 'It is yours again, on its branch'), {
      description: whyNot(error)
    })
  )
}

/** The ticket that a chat here gave to the agents as this work. */
export const useGivenTicket = (workItemId: string): SessionTicket | undefined =>
  useAppStoreKey('settings', (settings) =>
    Object.values(settings?.sessionTickets ?? {}).findLast(
      (ticket) => ticket.handedOver && ticket.workItemId === workItemId
    )
  )

/** Brings back what a chat gave to the agents. Undefined for a ticket that no chat here gave them. */
export function useBringBack(
  ticket: SessionTicket | undefined
): { busy: boolean; bring: () => void } | undefined {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const { workItemId, handedOver } = ticket ?? {}
  if (!workItemId || !handedOver) {
    return undefined
  }
  return {
    busy,
    bring: () => {
      setBusy(true)
      void bringBack(workItemId, handedOver)
        .catch((error: unknown) =>
          toast.error(t('unfold.sheet.notBack', 'It could not be brought back'), {
            description: whyNot(error)
          })
        )
        .finally(() => setBusy(false))
    }
  }
}
