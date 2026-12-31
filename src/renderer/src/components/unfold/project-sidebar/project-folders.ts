import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { ProjectFolder, ProjectFolders } from '#shared/unfold/project-view-settings'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'

export const NO_PROJECT_FOLDERS: ProjectFolders = { folders: [], placed: {} }

let saving: Promise<void> = Promise.resolve()

/** One after another: a change made before the last one is saved would otherwise undo it. */
function change(projectKey: string, update: (own: ProjectFolders) => ProjectFolders): void {
  saving = saving.then(async () => {
    const all = useAppStore.getState().settings?.projectFolders ?? {}
    const own = all[projectKey] ?? NO_PROJECT_FOLDERS
    const next = update(own)
    if (next !== own) {
      await appStoreActions
        .updateSettings({ projectFolders: { ...all, [projectKey]: next } })
        .catch((error: unknown) => console.error('Folders were not saved', error))
    }
  })
}

const editFolder = (
  own: ProjectFolders,
  id: string,
  edit: Partial<Omit<ProjectFolder, 'id'>>
): ProjectFolders => ({
  ...own,
  folders: own.folders.map((folder) => (folder.id === id ? { ...folder, ...edit } : folder))
})

export function addProjectFolder(projectKey: string, name: string, sessionKey?: string): string {
  const id = createNonSecureContextUuid()
  change(projectKey, (own) => ({
    folders: [...own.folders, { id, name }],
    placed: sessionKey ? { ...own.placed, [sessionKey]: id } : own.placed
  }))
  return id
}

export function renameProjectFolder(projectKey: string, id: string, name: string): void {
  change(projectKey, (own) => editFolder(own, id, { name }))
}

export function foldProjectFolder(projectKey: string, id: string, folded: boolean): void {
  change(projectKey, (own) => editFolder(own, id, { folded }))
}

/** The sessions in it stay, and stand loose under the project again. */
export function removeProjectFolder(projectKey: string, id: string): void {
  change(projectKey, (own) => ({
    folders: own.folders.filter((folder) => folder.id !== id),
    placed: Object.fromEntries(Object.entries(own.placed).filter(([, folder]) => folder !== id))
  }))
}

/** Null takes the session out of its folder. */
export function placeSession(
  projectKey: string,
  sessionKeys: readonly string[],
  id: string | null
): void {
  change(projectKey, (own) => {
    const placed = Object.fromEntries(
      Object.entries(own.placed).filter(([key]) => !sessionKeys.includes(key))
    )
    if (id) {
      placed[sessionKeys[0]] = id
    }
    return { folders: own.folders.map((f) => (f.id === id ? { ...f, folded: false } : f)), placed }
  })
}
