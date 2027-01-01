import { create } from 'zustand'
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

export function closeFocusedReviews(): boolean {
  if (!useReviews.getState().visible || !document.activeElement?.closest('[data-reviews-panel]')) {
    return false
  }
  useReviews.setState({ visible: false })
  return true
}
