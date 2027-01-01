import { useReviews } from '@/lib/workspace/tabs/review-tabs'
import { lazy, Suspense } from 'react'
import { GitPullRequest } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
const Panel = lazy(() => import('./ReviewsPanel'))
export function ReviewsHost() {
  const visible = useReviews((s) => s.visible)
  const t = useTranslate()
  return visible ? (
    <Suspense
      fallback={
        <div role="status" className="p-3 text-sm">
          {t('csv.loadingCell', 'Loading…')}
        </div>
      }
    >
      <Panel />
    </Suspense>
  ) : null
}
export function ReviewsButton() {
  const t = useTranslate()
  const visible = useReviews((s) => s.visible)
  return (
    <button
      type="button"
      aria-expanded={visible}
      onClick={() =>
        visible ? useReviews.setState({ visible: false }) : useReviews.setState({ visible: true })
      }
      className="mx-2 my-1 flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground hover:bg-worktree-sidebar-accent hover:text-foreground aria-expanded:bg-worktree-sidebar-accent aria-expanded:text-foreground"
    >
      <GitPullRequest className="size-4" />
      {t('workspace.links.reviews', 'Reviews')}
    </button>
  )
}
