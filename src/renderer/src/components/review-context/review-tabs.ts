import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'
import { useReviews, type Review } from '@/lib/workspace/tabs/review-tabs'

export { useReviews, type Review }

export function keyOf({ repo, item }: Review) {
  return JSON.stringify([
    getRepoExecutionHostId(repo),
    repo.id,
    repo.path,
    repo.ghAccount?.user,
    item.url
  ])
}
export function openReviews(review?: Review, query = '') {
  useReviews.setState((state) => ({
    visible: true,
    query: review ? state.query : query,
    active: review ? keyOf(review) : null,
    tabs:
      review && !state.tabs.some((row) => keyOf(row) === keyOf(review))
        ? [...state.tabs, review]
        : state.tabs
  }))
}
