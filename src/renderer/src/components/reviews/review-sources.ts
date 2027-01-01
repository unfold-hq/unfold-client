import { appStoreActions } from '@/store/actions'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import { gitLabTaskRepoSelector } from '../task-page/gitlab/gitlab-task-repo-selector'
import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'
import { splitGitRemoteKey } from '#shared/git/remotes/git-remote-identity'
import { getTaskEligibleRepos } from '#shared/work-items/task-repo-selection'
import type { Repo } from '#shared/repository/repo-types'
import type { Review } from '@/lib/workspace/tabs/review-tabs'

export function reviewSources(repos: readonly Repo[], providers: readonly string[]) {
  return getTaskEligibleRepos(repos).flatMap((repo) => {
    const host = splitGitRemoteKey(repo.gitRemoteIdentity?.canonicalKey, (h) => h)?.host
    return (['github', 'gitlab'] as const)
      .filter(
        (p) =>
          providers.includes(p) &&
          !(host === 'github.com' && p === 'gitlab') &&
          !(host === 'gitlab.com' && p === 'github')
      )
      .map((provider) => ({ repo, provider }))
  })
}

export async function readReviews(
  { repo, provider }: ReturnType<typeof reviewSources>[number],
  signal: AbortSignal
) {
  const rows: Review[] = []
  const executionHostId = getRepoExecutionHostId(repo)
  const size = 50
  for (let page = 1; !signal.aborted; page++) {
    if (provider === 'github') {
      const result = await appStoreActions.fetchWorkItemsNextPage(
        [
          {
            repoId: repo.id,
            path: repo.path,
            executionHostId,
            sourceContext: getTaskPageRepoSourceContext(repo, 'github')
          }
        ],
        size,
        size,
        'is:pr is:open',
        page,
        { noCache: true, requireComplete: true }
      )
      if (!result || result.failedCount || result.errorTypes.length) {
        throw new Error(provider)
      }
      for (const item of result.items) {
        if (item.type === 'pr' && (item.state === 'open' || item.state === 'draft')) {
          rows.push({ repo, item })
        }
      }
      if (result.items.length < size) {
        break
      }
    } else {
      const selector = gitLabTaskRepoSelector(repo)
      const result = await gitLabApiFor(selector).listMRs({
        ...selector,
        state: 'opened',
        page,
        perPage: size
      })
      if (result.error) {
        throw new Error(provider)
      }
      for (const item of result.items) {
        if (item.type === 'mr') {
          rows.push({ repo, item: { ...item, repoId: repo.id, repoHostId: executionHostId } })
        }
      }
      if (page >= result.totalPages || result.items.length < size) {
        break
      }
    }
  }
  return rows
}
