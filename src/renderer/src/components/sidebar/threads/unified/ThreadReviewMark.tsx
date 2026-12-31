import { ListOrdered } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { appStoreActions } from '@/store/actions'
import { presentGitHubPRMergeState } from '@/components/github/github-pr-merge-state'
import { useMemo } from 'react'
import type { Worktree } from '#shared/worktree/types'
import type { Repo } from '#shared/repository/repo-types'
import { ReviewIcon } from '@/components/github/review-status-icon'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import {
  getWorktreeCardReviewCacheKeys,
  resolveWorktreeCardReview
} from '../../workspace-card/review/worktree-card-review-resolution'
import { getReviewStatusLabel } from '../../workspace-card/review/worktree-review-presentation'

/** The pull request of a thread's workspace; the empty mark still asks for its first load. */
export function ThreadReviewMark({
  worktree,
  repo
}: {
  worktree: Worktree
  repo: Repo
}): React.JSX.Element {
  const t = useTranslate()
  const keys = useMemo(() => getWorktreeCardReviewCacheKeys(worktree, repo, null), [repo, worktree])
  const hostedReview = useAppStoreEntry('hostedReviewCache', keys.hostedReviewCacheKey)
  const pr = useAppStoreEntry('prCache', keys.prCacheKey)
  const { prDisplay } = resolveWorktreeCardReview(worktree, hostedReview, pr, t)
  if (!prDisplay) {
    return <span data-review-worktree={worktree.id} className="shrink-0 -ml-1.5" />
  }
  const review = prDisplay
  const github = review.provider === 'github' && review.url
  const position =
    'mergeQueuePosition' in review && review.state === 'open'
      ? review.mergeQueuePosition
      : undefined
  const queued = t('auto.components.right.sidebar.checks.panel.content.b4e8a1c902', 'Queued')
  const queue = position !== undefined ? `${queued} #${position}` : null
  const merge =
    github && review.state === 'open' && 'mergeable' in review
      ? presentGitHubPRMergeState({ ...review, checksStatus: review.status }, t).label
      : null
  const status = [getReviewStatusLabel(review, t), queue ?? merge].filter(Boolean).join(' · ')
  const label = `${repo.displayName} #${review.number} · ${review.title}`
  const icon = (
    <>
      <ReviewIcon review={review} className="size-3.5" aria-hidden />#{review.number}
      {queue && <ListOrdered aria-hidden className="size-3.5" />}
    </>
  )
  const style =
    'pointer-events-auto relative flex h-5 shrink-0 items-center gap-1 text-xs text-muted-foreground'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {github ? (
          <button
            type="button"
            className={`${style} hover:text-foreground hover:underline`}
            data-review-worktree={worktree.id}
            data-activity-thread-control=""
            aria-label={`${label} · ${status}`}
            onClick={(event) => {
              event.stopPropagation()
              appStoreActions.openTaskPage({
                taskSource: 'github',
                preselectedRepoId: repo.id,
                openGitHubWorkItem: {
                  type: 'pr',
                  id: github,
                  url: github,
                  repoId: repo.id,
                  number: review.number,
                  title: review.title,
                  state: review.state ?? 'open',
                  labels: [],
                  author: null,
                  updatedAt: 'updatedAt' in review ? review.updatedAt : new Date().toISOString(),
                  headSha: 'headSha' in review ? review.headSha : undefined
                }
              })
            }}
          >
            {icon}
          </button>
        ) : (
          <span
            className={style}
            data-review-worktree={worktree.id}
            data-activity-thread-control=""
          >
            {icon}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent side="right">
        <div className="font-medium">{label}</div>
        <div>{status}</div>
      </TooltipContent>
    </Tooltip>
  )
}
