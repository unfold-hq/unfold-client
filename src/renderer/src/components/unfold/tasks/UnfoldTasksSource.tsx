import { Send } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import { showUnfoldTasks } from './tasks-from'

/** Unfold beside the trackers the app reads itself. */
export function UnfoldTasksSource({ active }: { active: boolean }): React.JSX.Element | null {
  const t = useTranslate()
  const inProjects = useAppStoreKey('settings', showsProjectView)
  if (!inProjects) {
    return null
  }
  const label = t('unfold.tasks.source', 'Unfold')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={showUnfoldTasks}
          data-task-source="unfold"
          aria-label={label}
          aria-pressed={active}
          className={taskSourceClass(active)}
        >
          <Send className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export const taskSourceClass = (active: boolean): string =>
  cn(
    'flex size-6 items-center justify-center rounded-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    active
      ? 'bg-muted text-foreground'
      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
  )
