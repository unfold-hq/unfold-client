import { create } from 'zustand'
import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'
import type { Repo } from '#shared/repository/repo-types'
import type { GitHubWorkItem } from '#shared/github/work-items/work-item-types'
import type { GitLabWorkItem } from '#shared/gitlab/gitlab-types'

export type Review = { repo: Repo; item: GitHubWorkItem | GitLabWorkItem }
type State = {
  revision: number
  visible: boolean
  tabs: Review[]
  active: string | null
  query: string
}
export const useReviews = create<State>(() => ({
  revision: 0,
  visible: false,
  tabs: [],
  active: null,
  query: ''
}))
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

export function closeFocusedReviews(): boolean {
  if (!useReviews.getState().visible || !document.activeElement?.closest('[data-reviews-panel]')) {
    return false
  }
  useReviews.setState({ visible: false })
  return true
}
