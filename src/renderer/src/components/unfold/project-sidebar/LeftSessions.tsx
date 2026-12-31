import { useMemo } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { UnifiedThreadRow } from '../../sidebar/threads/unified/UnifiedThreadRow'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { AsideSection } from './ProjectSessions'
import type { ThreadLine } from './project-rows'

const LEFT_SESSIONS_KEY = 'unfold-left-sessions'

/** Sessions whose project was removed from the app. Nothing can open them, so they never stand as a project. */
export function LeftSessions({
  lines,
  view,
  folds,
  namesHomeHosts,
  actions
}: {
  lines: readonly ThreadLine[]
  view: UnifiedSidebarView
  folds: ReadonlySet<string>
  namesHomeHosts: boolean
  actions: UnifiedThreadActions
}): React.JSX.Element | null {
  const t = useTranslate()
  const own = useMemo<UnifiedThreadActions>(
    () => ({
      ...actions,
      open: ({ paneKey }) => {
        toast.message(t('unfold.left.gone', 'The project of this session was removed'), {
          description: t('unfold.left.goneHint', 'So the session can no longer open.'),
          action: {
            label: t('unfold.left.done', 'Mark as done'),
            onClick: () => actions.archive(paneKey)
          }
        })
      }
    }),
    [actions, t]
  )
  if (lines.length === 0) {
    return null
  }
  return (
    <div
      data-left-sessions=""
      className="worktree-sidebar-scrollbar mt-auto max-h-2/5 shrink-0 overflow-x-hidden overflow-y-auto border-t border-worktree-sidebar-section-divider px-1.5 pb-1"
    >
      <AsideSection
        foldKey={LEFT_SESSIONS_KEY}
        title={t('unfold.left.title', 'Project removed')}
        open={folds.has(LEFT_SESSIONS_KEY)}
        lines={lines}
        renderThread={(line) => (
          <UnifiedThreadRow
            key={line.key}
            thread={line.thread}
            archived={line.archived}
            snoozed={line.snoozed}
            namesHomeHosts={namesHomeHosts}
            actions={own}
            selected={false}
            revealed={false}
            view={view}
          />
        )}
      />
    </div>
  )
}
