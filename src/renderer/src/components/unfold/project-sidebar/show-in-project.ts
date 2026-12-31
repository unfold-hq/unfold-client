import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { bringToMiddle } from '../agents/stage'
import { selectProject, useProjectSelection } from './project-selection'

/** A project opens its own session first, which would take the middle back from what was asked for. */
const OPENING_MS = 1000

type OpenProject = (projectKey: string) => void
let openFromList: OpenProject | undefined
let openedAt = -Infinity

export const bringsProjectAlong = (): boolean => performance.now() - openedAt < OPENING_MS

/** The list on the left knows the sessions of a project, so it opens one the way a press there does. */
export function openProjectsWith(open: OpenProject): () => void {
  openFromList = open
  return () => {
    if (openFromList === open) {
      openFromList = undefined
    }
  }
}

export function openProject(projectKey: string): void {
  openFromList?.(projectKey)
  selectProject(projectKey)
  appStoreActions.setActiveView('terminal')
}

/** Brings something of a project to the middle, with that project around it, wherever the user is. */
export function showInProject(projectKey: string, paneId: string): void {
  const isThere =
    useAppStore.getState().activeView === 'terminal' &&
    useProjectSelection.getState().projectKey === projectKey
  if (!isThere) {
    openedAt = performance.now()
    openProject(projectKey)
  }
  bringToMiddle(paneId)
}
