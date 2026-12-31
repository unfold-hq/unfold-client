import { create } from 'zustand'
import type { UnfoldProject } from './project-rows'

const STORAGE_KEY = 'unfold-project-view'

/** The selected project as the panels beside the workspace need it. */
export type ShownProject = {
  key: string
  name: string
  repoId: string | null
  path: string | null
  /** Set when it is known which project of Unfold it is. */
  unfold?: UnfoldProject
}

/** A project on the left, under the `title` the user knows it by. */
export type ListedProject = ShownProject & {
  title: string
  repoIds: ReadonlySet<string>
}

type ProjectSelection = {
  projectKey: string | null
  shown: ShownProject | null
  /** The session each project was left on, so returning to it goes on there. */
  lastSession: Readonly<Record<string, string>>
  listed: readonly ListedProject[]
}

const NONE: ProjectSelection = {
  projectKey: null,
  shown: null,
  lastSession: {},
  listed: []
}

function saved(): ProjectSelection {
  try {
    const value: Partial<ProjectSelection> | null = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null'
    )
    if (typeof value?.projectKey === 'string') {
      const shown = value.shown?.key === value.projectKey ? value.shown : null
      return { ...NONE, projectKey: value.projectKey, shown }
    }
  } catch {
    // An unreadable choice falls back to the first project.
  }
  return NONE
}

export const useProjectSelection = create<ProjectSelection>(saved)

function save(): void {
  const { projectKey, shown } = useProjectSelection.getState()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ projectKey, shown }))
}

export function selectProject(projectKey: string): void {
  if (useProjectSelection.getState().projectKey !== projectKey) {
    useProjectSelection.setState({ projectKey })
    save()
  }
}

export function showProject(shown: ShownProject): void {
  const last = useProjectSelection.getState().shown
  if (
    last?.key !== shown.key ||
    last.name !== shown.name ||
    last.repoId !== shown.repoId ||
    last.path !== shown.path ||
    last.unfold?.id !== shown.unfold?.id ||
    last.unfold?.name !== shown.unfold?.name
  ) {
    useProjectSelection.setState({ shown })
    save()
  }
}

export function keepListed(listed: readonly ListedProject[]): void {
  useProjectSelection.setState({ listed })
}

export function rememberSession(projectKey: string, paneKey: string): void {
  useProjectSelection.setState((state) =>
    state.lastSession[projectKey] === paneKey
      ? state
      : { lastSession: { ...state.lastSession, [projectKey]: paneKey } }
  )
}
