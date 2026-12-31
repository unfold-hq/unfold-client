import type { ProjectWorkRow } from '#shared/unfold/unfold-contract'
import { useFittingAnswer } from '../connection/use-unfold-answer'
import { useAllLandings } from './landings'

/** The work of the same project that waits for review after this one and is not on its way in. */
export function useNextReady(id: string): ProjectWorkRow | undefined {
  const landings = useAllLandings()
  const project = useFittingAnswer('project', ({ groups }) =>
    groups.some(({ rows }) => rows.some((row) => row.id === id))
  )
  return project?.groups
    .find(({ key }) => key === 'review')
    ?.rows.find(
      (row) =>
        row.id !== id &&
        row.holder.by === 'agents' &&
        !landings.some(({ work }) => work.id === row.id)
    )
}
