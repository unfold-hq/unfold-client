import { useKeptAnswer } from '../connection/use-unfold-answer'
import { useLanding } from '../landing/landings'
import type { WorkChange } from '#shared/unfold/unfold-contract'
import { useWalk, useWalksOf } from './walk-state'
import { stopsOf } from './walk-stops'

/** `can`: there is a change to look at before it goes in. `does`: the person looks at that, and not at the talk. */
export function useWalks(id: string): { can: boolean; does: boolean } {
  const look = useKeptAnswer('work-look', id ? { id } : null)
  const { talk } = useWalk(id)
  const landing = useLanding(id)
  const can = Boolean(look?.reviewable || landing)
  return { can, does: can && !talk }
}

/** Whether the person halted at every place of each change, as it is now. */
export function useWalked(changes: readonly (WorkChange | undefined)[]): readonly boolean[] {
  const walks = useWalksOf(changes.map((change) => change?.id ?? ''))
  return changes.map((change, index) => {
    const { commit, seen } = walks[index] ?? { commit: '', seen: [] }
    const stops = change ? stopsOf(change) : []
    return (
      stops.length > 0 && commit === change?.commit && stops.every(({ id }) => seen.includes(id))
    )
  })
}
