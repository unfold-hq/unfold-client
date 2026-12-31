import { useCallback } from 'react'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { selectStartPageShown } from '@/store/slices/ui/start-page-state'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { selectProject, useProjectSelection } from './project-selection'
import type { SidebarProject } from './project-rows'

/** Starts a session in the project; without its folder, a chat of its own. */
export function startInProject(project: SidebarProject): void {
  const repo = project.heading?.repo
  if (repo) {
    appStoreActions.openModal('new-workspace-composer', {
      initialRepoId: repo.id,
      telemetrySource: 'sidebar'
    })
  } else {
    appStoreActions.openModal('new-workspace-composer', {
      startInChat: true,
      telemetrySource: 'sidebar'
    })
  }
}

/** Opens a project where it was left: its last session, else a new one ready to type in. */
export function useOpenProject(actions: UnifiedThreadActions): (project: SidebarProject) => void {
  return useCallback(
    (project) => {
      const { projectKey, lastSession } = useProjectSelection.getState()
      const again = projectKey === project.key && !selectStartPageShown(useAppStore.getState())
      selectProject(project.key)
      if (again) {
        return
      }
      const open = project.threads.filter(({ thread }) => !thread.saved)
      const last = open.find(({ key }) => key === lastSession[project.key]) ?? open[0]
      if (last) {
        actions.open(last.thread)
      } else {
        startInProject(project)
      }
    },
    [actions]
  )
}
