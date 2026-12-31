import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { showsProjectView } from '#shared/unfold/project-view-settings'

/** Names the list for what it shows, however it is grouped. */
export function useSidebarListTitle(threadListOnly: boolean): string {
  const t = useTranslate()
  const projectView = useAppStoreKey('settings', showsProjectView)
  if (threadListOnly && projectView) {
    return t('unfold.projects.title', 'Projects')
  }
  return threadListOnly
    ? t('threads.title', 'Threads')
    : t('dashboard.sidebar.workspaces', 'Workspaces')
}
