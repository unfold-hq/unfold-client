import { Suspense, type ReactNode } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import { useTasksFrom } from '@/components/unfold/tasks/tasks-from'

const UnfoldTasksPage = lazyWithRetry(() =>
  import('./UnfoldTasksPage').then(({ UnfoldTasksPage: page }) => ({ default: page }))
)

/** The tickets of Unfold's projects, unless the user picked a tracker or opened one of its items. */
export function TasksRoute({ children }: { children: ReactNode }): ReactNode {
  const inProjects = useAppStoreKey('settings', showsProjectView)
  const from = useTasksFrom((tasks) => tasks.from)
  const asksForOne = useAppStoreKey('taskPageData', (asked) => Object.keys(asked).length > 0)
  return inProjects && from === 'unfold' && !asksForOne ? (
    <Suspense fallback={null}>
      <UnfoldTasksPage />
    </Suspense>
  ) : (
    children
  )
}
