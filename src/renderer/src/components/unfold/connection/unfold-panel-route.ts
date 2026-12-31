import { UNFOLD_PLUGIN_KEY } from '#shared/unfold/unfold-bridge'
import { pluginPanelTabKey } from '#shared/plugins/frames/plugin-tab-key'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { askUnfold } from './unfold-client'
import { useUnfoldNow } from './use-unfold'

const UNFOLD_PANEL = pluginPanelTabKey(UNFOLD_PLUGIN_KEY, 'unfold')

/** Opens Unfold's own panel on a Work Item, or on what it shows by itself: the sign-in or the board. */
export async function openUnfoldPanel(workItemId = ''): Promise<void> {
  appStoreActions.setRightSidebarOpen(true)
  appStoreActions.setRightSidebarTab(UNFOLD_PANEL)
  await askUnfold('show', { id: workItemId })
}

let stopWaiting: (() => void) | undefined

/** Unfold's own panel signs the user in. Where they came from returns once they are, unless they moved on. */
export function signInToUnfold(): void {
  const { rightSidebarTab: tab, activeView: view } = useAppStore.getState()
  stopWaiting?.()
  stopWaiting = useUnfoldNow.subscribe(({ state }) => {
    if (state?.connection.phase !== 'ready') {
      return
    }
    stopWaiting?.()
    stopWaiting = undefined
    const { rightSidebarTab, activeView } = useAppStore.getState()
    if (rightSidebarTab === UNFOLD_PANEL && activeView === 'terminal') {
      appStoreActions.setRightSidebarTab(tab === UNFOLD_PANEL ? 'unfold-work' : tab)
      appStoreActions.setActiveView(view)
    }
  })
  // The panel stands beside the sessions only.
  appStoreActions.setActiveView('terminal')
  void openUnfoldPanel().catch(() => undefined)
}
