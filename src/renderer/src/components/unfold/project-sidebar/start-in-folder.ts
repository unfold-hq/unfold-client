import { desktopAction } from '../desktop-measurements'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { watchChatOpenIntent } from '@/lib/agent-session/open/chat-open-intent'
import { cancelPendingBotThreadOpen } from '@/lib/agent-session/open/bot-thread-open-lifecycle'
import { getResolvedExecutionHostIdForWorktree } from '@/lib/workspace/ownership/resolved-worktree-execution-host'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { startThread } from '../../sidebar/threads/start-thread'
import { placeSession } from './project-folders'
import { NO_PROJECT, type SidebarProject } from './project-rows'

export function projectDestination(project: SidebarProject, requireUnique = false) {
  const state = useAppStore.getState()
  const rows = selectWorktreesByRepo(state)
  const workspaces = [...project.repoIds]
    .flatMap((id) => rows[id] ?? [])
    .filter(
      (row) => !row.isArchived && !row.isBare && !row.botOwner && !row.orchestrationProvenance
    )
  const workspace =
    workspaces.find((row) => row.id === state.activeWorktreeId) ??
    (requireUnique && workspaces.length !== 1
      ? undefined
      : (workspaces.find((row) => row.isMainWorktree) ?? workspaces[0]))
  const hostId = getResolvedExecutionHostIdForWorktree(state, workspace?.id)
  return project.key !== NO_PROJECT && workspace && hostId ? { id: workspace.id, hostId } : null
}

export async function startInFolder(
  project: SidebarProject,
  folderId: string,
  requestedSurface: 'chat' | 'terminal'
): Promise<void> {
  const finish = desktopAction(requestedSurface === 'chat' ? 'chat' : 'cli', project.unfold?.server)
  const destination = projectDestination(project)
  if (!destination && project.key !== NO_PROJECT) {
    finish('failed')
    toast.error(
      translate('threads.unavailable', 'That workspace is unavailable. Choose another workspace.')
    )
    return
  }
  cancelPendingBotThreadOpen()
  const intent = watchChatOpenIntent()
  try {
    const opened = await startThread(destination, () => intent.moved(), {
      launch: { requestedSurface },
      onSession: (key) => {
        placeSession(project.key, [key], folderId)
        finish()
      }
    })
    if (!opened) {
      finish(intent.moved() ? 'cancelled' : 'failed')
    }
  } catch (error) {
    finish('failed')
    toast.error(
      error instanceof Error ? error.message : translate('threads.error', 'Could not start thread')
    )
  } finally {
    intent.stop()
  }
}
