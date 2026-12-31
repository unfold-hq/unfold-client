import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import type { UnfoldProject } from './project-rows'
import type { ListedProject } from './project-selection'

const TIME_TO_PUT_BACK = 12_000

/** Puts a project of Unfold on the list, or takes it off. In Unfold itself nothing changes. */
export function listUnfoldProject({ id }: UnfoldProject, listed: boolean): void {
  const { unfoldListed } = useAppStore.getState().settings ?? {}
  void appStoreActions.updateSettings({ unfoldListed: { ...unfoldListed, [id]: listed } })
}

export function takeOffList(unfold: UnfoldProject): void {
  listUnfoldProject(unfold, false)
  toast(translate('unfold.projects.off', '{{name}} is off your list', { name: unfold.name }), {
    description: translate('unfold.projects.offHint', 'It is still in Unfold.'),
    duration: TIME_TO_PUT_BACK,
    action: {
      label: translate('unfold.projects.putBack', 'Put it back'),
      onClick: () => listUnfoldProject(unfold, true)
    }
  })
}

/** Removing a project removes its row, also when Unfold still knows it. */
export function followRemovedFolders(
  before: readonly ListedProject[],
  now: readonly ListedProject[]
): void {
  const inApp = new Set(useAppStore.getState().repos.map(({ id }) => id))
  for (const { unfold, repoIds } of before) {
    if (
      unfold &&
      repoIds.size > 0 &&
      !now.some((one) => one.repoIds.size > 0 && one.unfold?.id === unfold.id) &&
      ![...repoIds].some((id) => inApp.has(id))
    ) {
      takeOffList(unfold)
    }
  }
}
