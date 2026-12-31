import type { TicketList } from '#shared/unfold/unfold-contract'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'

/** The list that this project's new tickets go in, once the user chose one. */
export function useKeptList(
  projectId: string,
  lists: readonly TicketList[] | undefined
): TicketList | undefined {
  const kept = useAppStoreKey('settings', (settings) => settings?.asideLists?.[projectId])
  return lists?.find(({ id }) => id === kept)
}

export function keepList(projectId: string, listId: string): void {
  const { asideLists } = useAppStore.getState().settings ?? {}
  void appStoreActions.updateSettings({ asideLists: { ...asideLists, [projectId]: listId } })
}
