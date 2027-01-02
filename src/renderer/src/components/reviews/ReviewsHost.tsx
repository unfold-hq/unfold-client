import { Button } from '@/components/ui/button'
import { useReviews } from '../review-context/review-tabs'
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
export function ReviewsButton({ compact = false }: { compact?: boolean }) {
  const t = useTranslate()
  const visible = useReviews((s) => s.visible)
  return (
    <Button
      type="button"
      variant="ghost-inset"
      size="menu-row"
      aria-expanded={visible}
      onClick={() => useReviews.setState({ visible: !visible })}
      className={
        compact
          ? 'min-w-0 gap-1.5 px-1.5 aria-expanded:bg-worktree-sidebar-accent'
          : 'mx-2 my-1 h-8 shrink-0 text-sm text-muted-foreground aria-expanded:bg-worktree-sidebar-accent aria-expanded:text-foreground'
      }
    >
      <GitPullRequest aria-hidden className="size-4 text-muted-foreground" />
      {t('workspace.links.reviews', 'Reviews')}
    </Button>
  )
}
