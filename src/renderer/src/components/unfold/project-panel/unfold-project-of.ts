import { useProjectRevision } from '../connection/use-unfold'
import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useUnfoldAnswer, type UnfoldRead } from '../connection/use-unfold-answer'
import type { ShownProject } from '../project-sidebar/project-selection'

/** What the user chose for a folder that is no project of Unfold. */
export const STANDS_ALONE = 'none'

/** The project of Unfold that a project of the app is, and the ones it can be when that is not clear. */
export function useUnfoldProjectOf(
  project: ShownProject | null
): UnfoldRead<'project-here'> & { alone: boolean } {
  const chosen = useAppStoreKey('settings', (settings) =>
    project ? (settings?.unfoldProjects?.[project.key] ?? '') : ''
  )
  const alone = chosen === STANDS_ALONE
  const revision = useProjectRevision()
  const read = useUnfoldAnswer(
    'project-here',
    project?.path && !alone ? { path: project.path, name: project.name, chosen } : null,
    revision
  )
  const known = project?.path ? undefined : project?.unfold?.id
  return useMemo(
    () => ({
      ...read,
      alone,
      ...(known ? { output: { id: known, choices: [], repository: '' }, problem: '' } : {})
    }),
    [read, alone, known]
  )
}

/** `id` is a project of Unfold, or `STANDS_ALONE`. */
export function chooseUnfoldProject(projectKey: string, id: string): void {
  const { unfoldProjects } = useAppStore.getState().settings ?? {}
  void appStoreActions.updateSettings({ unfoldProjects: { ...unfoldProjects, [projectKey]: id } })
}
