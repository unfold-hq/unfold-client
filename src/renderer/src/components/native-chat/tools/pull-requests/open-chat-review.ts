import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { splitGitRemoteKey } from '#shared/git/remotes/git-remote-identity'
import { lookupGitLabWorkItemByPathForSource } from '@/lib/work-items/gitlab/gitlab-work-item-source-lookup'
import { gitLabTaskRepoSelector } from '@/components/task-page/gitlab/gitlab-task-repo-selector'
import {
  parseChangeRequestUrl,
  nativeChatOpenedPullRequestKey,
  type NativeChatOpenedPullRequest
} from '#shared/native-chat/tools/native-chat-opened-pull-requests'
import { toast } from 'sonner'
import type { HostAuthorityKey } from '#shared/execution-host/host-authority'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import {
  githubRepoIdentityKey,
  repoUpstreamIdentityKey
} from '#shared/github/repositories/repository-identity-key'
import type { Repo } from '#shared/repository/repo-types'
import { translate as t } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { resolveRepoSlug } from '@/lib/workspace/catalog/repo-slug-index'
import { openReviews } from '@/components/review-context/review-tabs'
import { lookupGitHubWorkItemByOwnerRepoForSource } from '@/lib/work-items/github/github-work-item-source-lookup'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import {
  findGitHubPreviewRouteRepo,
  githubPreviewRepoAuthorityKey,
  githubPreviewRepoIdentity
} from '../../links/previews/native-chat-github-route-repo'

export async function gitLabReview(
  request: Extract<NativeChatOpenedPullRequest, { provider: 'gitlab' }>,
  authority: HostAuthorityKey
) {
  const { path, host } = request.slug
  const repo = useAppStore.getState().repos.find((candidate) => {
    const key = splitGitRemoteKey(candidate.gitRemoteIdentity?.canonicalKey, (h) => h)
    return (
      key?.host === host.toLowerCase() &&
      key.tail === path.toLowerCase() &&
      githubPreviewRepoAuthorityKey(candidate) === authority
    )
  })
  if (!repo) {
    return null
  }
  const item = await lookupGitLabWorkItemByPathForSource({
    ...gitLabTaskRepoSelector(repo),
    repoId: repo.id,
    path,
    host,
    iid: request.number,
    type: 'mr'
  })
  const actual = item && parseChangeRequestUrl(item.url)
  return item?.type === 'mr' &&
    item.number === request.number &&
    actual &&
    nativeChatOpenedPullRequestKey(actual) === nativeChatOpenedPullRequestKey(request) &&
    useAppStore.getState().repos.includes(repo)
    ? { repo, item }
    : null
}
export async function openChatReview(
  url: string,
  authority: HostAuthorityKey | null,
  preferred?: Repo
) {
  const link = parseGitHubIssueOrPRLink(url)
  const profile = useAppStore.getState().activeOrcaProfileId
  const current = () => useAppStore.getState().activeOrcaProfileId === profile
  const failed = () =>
    toast.error(
      t(
        'unfold.reviewFailed',
        'Could not open this pull request. Check the repository and GitHub account, then retry.'
      )
    )
  const request = parseChangeRequestUrl(url)
  if (!request || !/^https?:\/\//i.test(url)) {
    failed()
    return
  }
  const external = () => {
    if (current()) {
      openAppHttpLink(url, { destination: 'system' })
    }
  }
  try {
    if (!authority) {
      return external()
    }
    if (request.provider === 'gitlab') {
      const review = await gitLabReview(request, authority)
      if (!current()) {
        return
      }
      if (review) {
        openReviews(review)
      } else {
        external()
      }
      return
    }
    if (link?.type !== 'pr') {
      return external()
    }
    const slug = githubRepoIdentityKey(link.slug)
    const repo =
      preferred ?? (await findGitHubPreviewRouteRepo(useAppStore.getState().repos, authority, link))
    const origin = repo && (await resolveRepoSlug(repo))
    if (!current()) {
      return
    }
    if (
      !repo ||
      githubPreviewRepoAuthorityKey(repo) !== authority ||
      (origin !== slug && repoUpstreamIdentityKey(repo, origin) !== slug)
    ) {
      return external()
    }
    const matches = () =>
      current() &&
      useAppStore
        .getState()
        .repos.some((row) => githubPreviewRepoIdentity(row) === githubPreviewRepoIdentity(repo))
    const item = await lookupGitHubWorkItemByOwnerRepoForSource({
      repoPath: repo.path,
      repoId: repo.id,
      sourceContext: getTaskPageRepoSourceContext(repo, 'github'),
      owner: link.slug.owner,
      repo: link.slug.repo,
      host: link.slug.host,
      number: link.number,
      type: 'pr',
      accepts: matches
    })
    if (!current()) {
      return
    }
    const actual = item && parseGitHubIssueOrPRLink(item.url)
    if (
      !item ||
      item.type !== 'pr' ||
      item.repoId !== repo.id ||
      item.number !== link.number ||
      actual?.type !== 'pr' ||
      actual.number !== link.number ||
      githubRepoIdentityKey(actual.slug) !== slug ||
      !matches()
    ) {
      return external()
    }
    openReviews({ repo, item })
  } catch {
    external()
  }
}
