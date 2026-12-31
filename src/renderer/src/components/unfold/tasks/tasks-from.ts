import { create } from 'zustand'
import { appStoreActions } from '@/store/actions'
import type { TaskProvider } from '#shared/work-items/task-providers'

const STORAGE_KEY = 'unfold-tasks-from'

/** Whose tickets the page Tasks shows: those of Unfold's projects, or a tracker the app reads itself. */
type TasksFrom = 'unfold' | 'app'

export const useTasksFrom = create<{ from: TasksFrom }>(() => ({
  from: localStorage.getItem(STORAGE_KEY) === 'app' ? 'app' : 'unfold'
}))

function choose(from: TasksFrom): void {
  localStorage.setItem(STORAGE_KEY, from)
  useTasksFrom.setState({ from })
}

export function showUnfoldTasks(): void {
  choose('unfold')
  appStoreActions.openTaskPage({}, { recordTasksInteraction: false })
}

export function showTasksOf(taskSource: TaskProvider): void {
  choose('app')
  appStoreActions.openTaskPage({ taskSource }, { recordTasksInteraction: false })
}
