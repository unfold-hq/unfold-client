import { selectPendingCreationShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { selectStartPageShown, shownStartPage } from '@/store/slices/ui/start-page-state'
import { useAppStoreFields } from '@/store/use-app-store-keys'

type FrontTab = ReturnType<typeof selectFrontTab>

const useFrontTab = <T>(read: (tab: FrontTab, groups: number) => T): T =>
  useAppStoreFields(
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    (state) => {
      const tab = selectFrontTab(state)
      return read(tab, tab ? (state.groupsByWorktree[tab.worktreeId]?.length ?? 0) : 0)
    }
  )

export const useFrontTabId = (): string | undefined => useFrontTab((tab) => tab?.id)

/** Changes whenever the person goes to another session, starts one, or opens the page to start one. */
export function useFrontKey(): string | undefined {
  const tab = useFrontTabId()
  const starting = useAppStoreFields(
    ['activeView', 'activePendingCreationId', 'pendingWorktreeCreations', 'startPages'],
    (state) => {
      if (selectStartPageShown(state)) {
        const page = shownStartPage(state.startPages)
        return `start ${page?.id} ${page?.opened}`
      }
      return selectPendingCreationShown(state) ? `making ${state.activePendingCreationId}` : null
    }
  )
  return starting ?? tab
}

/** The page to start a session stands where a session would. */
export const useOnStartPage = (): boolean =>
  useAppStoreFields(['activeView', 'startPages'], selectStartPageShown)

export const useFrontTabTitle = (): string =>
  useFrontTab((tab) => tab?.customLabel ?? tab?.label ?? '')

/** The workspace in front shows several tabs side by side. */
export const useFrontIsSplit = (): boolean => useFrontTab((_tab, groups) => groups > 1)
