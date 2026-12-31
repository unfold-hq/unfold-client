import { useState } from 'react'
import { ListChecks } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { useUnfoldNow } from '../connection/use-unfold'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { projectNameOf, type SidebarProject } from './project-rows'

export function MyAttention({
  projects,
  actions,
  onOpen
}: {
  projects: readonly SidebarProject[]
  actions: UnifiedThreadActions
  onOpen: (project: SidebarProject) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const state = useUnfoldNow((now) => now.state)
  const problem = useUnfoldNow((now) => now.problem)
  if (!projects.length) {
    return null
  }
  const ready = state?.connection.phase === 'ready' && !problem && !state.problem
  const groups = projects
    .map((project) => ({
      project,
      chats: project.threads.filter(
        ({ thread }) =>
          thread.currentAgentState === 'waiting' ||
          thread.currentAgentState === 'blocked' ||
          thread.waitingWorkers?.length
      ),
      waiting: ready
        ? state.projects.find((row) => row.id === project.unfold?.id)?.waiting
        : undefined
    }))
    .filter((group) => group.chats.length || group.waiting)
  const label = t('unfold.lead.attention', 'My attention')
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div className="px-2 pt-1">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start"
          onClick={() => setOpen(true)}
        >
          <ListChecks className="size-4" />
          {label}
          {groups.length > 0 && <span className="ml-auto text-xs">{groups.length}</span>}
        </Button>
      </div>
      <DialogContent showCloseButton className="max-h-[80dvh] overflow-hidden">
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>
          {ready
            ? t('unfold.lead.scope', 'Waiting work and chats in your listed projects.')
            : t('unfold.lead.offline', 'Only local chats are shown. Project work is unavailable.')}
        </DialogDescription>
        <div className="min-h-0 space-y-3 overflow-y-auto scrollbar-sleek">
          {!groups.length && (
            <p className="text-sm">{t('unfold.lead.none', 'No pending questions here.')}</p>
          )}
          {groups.map(({ project, chats, waiting }) => (
            <section className="space-y-2 border-t pt-3" key={project.key}>
              <h3 className="text-sm font-semibold">
                {projectNameOf(project) || t('startPage.noProject', 'No project')}
                {project.unfold?.server && (
                  <span className="font-normal text-muted-foreground wrap-anywhere">
                    {' · '}
                    {new URL(project.unfold.server).host}
                  </span>
                )}
              </h3>
              {!!waiting && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpen(false)
                    onOpen(project)
                  }}
                >
                  {t('unfold.lead.work', 'Waiting work ({{count}})', { count: waiting })}
                </Button>
              )}
              {chats.map(({ thread, key }) => (
                <button
                  type="button"
                  className="block w-full break-words rounded-md p-2 text-left text-sm hover:bg-muted"
                  key={key}
                  onClick={() => {
                    setOpen(false)
                    actions.open(thread)
                  }}
                >
                  {threadRowTitle(thread, undefined, t)}
                </button>
              ))}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
