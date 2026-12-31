import type { PlaneTarget } from '#shared/unfold/plane'
import { useTranslate } from '@/i18n/use-translate'
import { useKeptList } from '../aside/list-choice'
import { useUnfoldNow } from '../connection/use-unfold'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { useUnfoldProjectOf } from '../project-panel/unfold-project-of'
import { useProjectSelection } from '../project-sidebar/project-selection'
import { usePlane } from './plane-state'

/** Where something that is pointed at goes: the project open in the app, unless the person chose another on the card. */
export function usePlaneTarget(): { target: PlaneTarget; team: string } {
  const t = useTranslate()
  const projects = useUnfoldNow(({ state }) => state?.projects) ?? []
  const here = useUnfoldProjectOf(useProjectSelection(({ shown }) => shown)).output?.id
  const chosen = usePlane(({ project }) => project)
  const pulls = usePlane((state) => state.pulls)
  const project =
    [chosen, here].find((id) => projects.some((one) => one.id === id)) ?? projects[0]?.id ?? ''
  // Nothing is read before the first pull: most of the time the plane only waits.
  const asked = pulls > 0 && project !== ''
  const read = useUnfoldAnswer('project-tickets', asked ? { id: project } : null, String(pulls))
  const lists = read.output?.lists
  const list = useKeptList(project, lists) ?? lists?.[0]
  const first = lists?.[0]?.id ?? ''
  const teams = useUnfoldAnswer(
    'ticket-teams',
    first ? { source: first, id: '', project } : null,
    String(pulls)
  )
  const team = teams.output?.teams[0]
  const noList =
    lists?.length === 0
      ? t('unfold.aside.noList', 'This project has no list in Unfold yet')
      : read.problem
  return {
    target: {
      project,
      projects: projects.map(({ id, name }) => ({ id, name })),
      list: list?.id ?? '',
      lists: lists?.map(({ id, name }) => ({ id, name })) ?? null,
      canStart: team !== undefined && list !== undefined,
      note: noList || team?.spend || teams.output?.problem || teams.problem
    },
    team: team?.id ?? ''
  }
}
