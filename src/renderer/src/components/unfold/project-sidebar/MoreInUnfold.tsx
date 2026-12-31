import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Collapse } from '@/components/ui/collapse'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { ProjectMark } from './ProjectMark'
import { projectNameOf, type SidebarProject } from './project-rows'

/** The projects of Unfold that are not on the list; pressing one puts it on. */
export function MoreInUnfold({
  projects,
  onOpen
}: {
  projects: readonly SidebarProject[]
  onOpen: (project: SidebarProject) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return projects.length > 0 ? (
    <div data-more-in-unfold="">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
      >
        <span className="flex size-4 items-center justify-center">
          <ChevronRight
            className={cn(
              'size-3 transition-transform duration-150 motion-reduce:transition-none',
              open && 'rotate-90'
            )}
          />
        </span>
        {t('unfold.projects.more', '{{count}} more in Unfold', { count: projects.length })}
      </button>
      <Collapse open={open}>
        {projects.map((project) => (
          <button
            key={project.key}
            type="button"
            onClick={() => onOpen(project)}
            className="flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[13px] text-muted-foreground outline-none transition-colors duration-150 hover:bg-worktree-sidebar-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring motion-reduce:transition-none"
          >
            <ProjectMark project={project} />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {project.unfold?.server ? `${new URL(project.unfold.server).host} · ` : ''}
              {projectNameOf(project)}
            </span>
          </button>
        ))}
      </Collapse>
    </div>
  ) : null
}
