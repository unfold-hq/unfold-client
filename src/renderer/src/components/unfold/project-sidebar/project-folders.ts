import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { ProjectFolder, ProjectFolders } from '#shared/unfold/project-view-settings'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'

export const NO_PROJECT_FOLDERS: ProjectFolders = { folders: [], placed: {} }

let saving: Promise<void> = Promise.resolve()

/** One after another: a change made before the last one is saved would otherwise undo it. */
export function changeProjectFolders(
  projectKey: string,
  update: (own: ProjectFolders) => ProjectFolders
): Promise<void> {
  const result = saving.then(async () => {
    const all = useAppStore.getState().settings?.projectFolders ?? {}
    const own = all[projectKey] ?? NO_PROJECT_FOLDERS
    const next = update(own)
    if (next !== own) {
      await appStoreActions.updateSettingsOrThrow({
        projectFolders: { ...all, [projectKey]: next }
      })
    }
  })
  saving = result.catch((error: unknown) => console.error('Folders were not saved', error))
  return result
}

const editFolder = (
  own: ProjectFolders,
  id: string,
  edit: Partial<Omit<ProjectFolder, 'id'>>
): ProjectFolders => ({
  ...own,
  folders: own.folders.map((folder) => (folder.id === id ? { ...folder, ...edit } : folder))
})

export function addProjectFolder(
  projectKey: string,
  name: string,
  sessionKey?: string,
  parentId?: string
): string {
  const id = createNonSecureContextUuid()
  void changeProjectFolders(projectKey, (own) => ({
    folders: [...reveal(own.folders, parentId), { id, name, parentId }],
    placed: sessionKey ? { ...own.placed, [sessionKey]: id } : own.placed
  }))
  return id
}

export function keepSessionFolder(projectKey: string, from: string, saved: string): void {
  void changeProjectFolders(projectKey, (own) => {
    const folder = own.placed[from]
    if (!folder || own.placed[saved]) {
      return own
    }
    const placed = { ...own.placed, [saved]: folder }
    delete placed[from]
    return { ...own, placed }
  })
}

export function renameProjectFolder(projectKey: string, id: string, name: string): void {
  void changeProjectFolders(projectKey, (own) => editFolder(own, id, { name }))
}

export function foldProjectFolder(projectKey: string, id: string, folded: boolean): void {
  void changeProjectFolders(projectKey, (own) => editFolder(own, id, { folded }))
}

export function ancestry(folders: readonly ProjectFolder[], id?: string): ProjectFolder[] {
  const path: ProjectFolder[] = []
  const seen = new Set<string>()
  let current = id
  while (current && !seen.has(current)) {
    seen.add(current)
    const folder = folders.find((f) => f.id === current)
    if (!folder) {
      break
    }
    path.unshift(folder)
    current = folder.parentId
  }
  return path
}

function reveal(folders: readonly ProjectFolder[], id?: string) {
  const path = ancestry(folders, id)
  return folders.map((f) => (path.includes(f) && f.folded ? { ...f, folded: false } : f))
}

export function moveProjectFolder(projectKey: string, id: string, parentId: string | null): void {
  void changeProjectFolders(projectKey, (own) => {
    if (
      parentId &&
      (!own.folders.some((f) => f.id === parentId) ||
        ancestry(own.folders, parentId).some((f) => f.id === id))
    ) {
      return own
    }
    return editFolder({ ...own, folders: reveal(own.folders, parentId ?? undefined) }, id, {
      parentId: parentId ?? undefined
    })
  })
}

export function removeProjectFolder(projectKey: string, id: string): void {
  void changeProjectFolders(projectKey, (own) => {
    const parentId = own.folders.find((f) => f.id === id)?.parentId
    const placed = { ...own.placed }
    for (const [key, value] of Object.entries(placed)) {
      if (value !== id) {
        continue
      }
      if (parentId) {
        placed[key] = parentId
      } else {
        delete placed[key]
      }
    }
    return {
      folders: own.folders
        .filter((f) => f.id !== id)
        .map((f) => (f.parentId === id ? { ...f, parentId } : f)),
      placed
    }
  })
}

/** Null takes the session out of its folder. */
export function placeSession(
  projectKey: string,
  sessionKeys: readonly string[],
  id: string | null
): void {
  void changeProjectFolders(projectKey, (own) => {
    if (id && !own.folders.some((f) => f.id === id)) {
      return own
    }
    const placed = Object.fromEntries(
      Object.entries(own.placed).filter(([key]) => !sessionKeys.includes(key))
    )
    if (id) {
      placed[sessionKeys[0]] = id
    }
    return { folders: reveal(own.folders, id ?? undefined), placed }
  })
}
