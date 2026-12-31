import { create } from 'zustand'
import { toast } from 'sonner'
import { launchAddProjectMenuAction } from '@/components/sidebar/project-admission/menu/launch-add-project-menu-action'
import { appStoreActions } from '@/store/actions'
import { errorMessage } from '#shared/errors/error-message'
import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import { chooseUnfoldProject } from '../project-panel/unfold-project-of'
import { selectProject } from './project-selection'
import type { SidebarProject, UnfoldProject } from './project-rows'

type AddedFolder = {
  /** The folder the user pointed at as the code of a project of Unfold, until the app has added it. */
  found: { unfold: UnfoldProject; paths: readonly string[] } | null
  /** Added, and not selected on the left yet. */
  repoId: string | null
}

export const useAddedFolder = create<AddedFolder>(() => ({ found: null, repoId: null }))

/** Adds a folder of this computer. Given a project of Unfold, the folder becomes the code of that one. */
export function addFolder(unfold?: UnfoldProject): void {
  launchAddProjectMenuAction({
    action: 'browse',
    hostId: LOCAL_EXECUTION_HOST_ID,
    onOpenEntryRequest: (entryRequest) => {
      if (entryRequest.kind === 'picked-local-paths') {
        useAddedFolder.setState({
          found: unfold ? { unfold, paths: entryRequest.paths.map(plain) } : null
        })
      }
      appStoreActions.openModal('add-repo', { entryRequest })
    }
  }).catch((error: unknown) => toast.error(errorMessage(error)))
}

/** For a project whose code is not on this computer. Unfold knows the clone by its repository. */
export function cloneCode(): void {
  launchAddProjectMenuAction({
    action: 'clone',
    hostId: LOCAL_EXECUTION_HOST_ID,
    onOpenEntryRequest: (entryRequest) => appStoreActions.openModal('add-repo', { entryRequest })
  }).catch((error: unknown) => toast.error(errorMessage(error)))
}

const plain = (path: string): string => path.replaceAll('\\', '/').replace(/\/+$/, '')

/** The app adds the repository around a picked folder, or the ones inside it. */
const overlaps = (one: string, other: string): boolean =>
  one === other || one.startsWith(`${other}/`) || other.startsWith(`${one}/`)

/** A project that was just added asks what to do in it, as a project without sessions does. */
export function openAddedProject(repoId: string): void {
  useAddedFolder.setState({ repoId })
  appStoreActions.openModal('new-workspace-composer', {
    initialRepoId: repoId,
    telemetrySource: 'sidebar'
  })
}

export function takeAddedFolder(
  { found, repoId }: AddedFolder,
  projects: readonly SidebarProject[]
): void {
  const pointedAt = projects.find(({ heading }) => {
    const path = heading?.repo?.path
    return path !== undefined && found?.paths.some((picked) => overlaps(plain(path), picked))
  })
  if (found && pointedAt) {
    useAddedFolder.setState({ found: null })
    chooseUnfoldProject(pointedAt.key, found.unfold.id)
    selectProject(pointedAt.key)
  }
  const added = projects.find(({ repoIds }) => repoId !== null && repoIds.has(repoId))
  if (added) {
    useAddedFolder.setState({ repoId: null })
    selectProject(added.key)
  }
}
