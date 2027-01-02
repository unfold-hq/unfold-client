import type { HostAuthorityKey } from '#shared/execution-host/host-authority'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import {
  parseChangeRequestUrl,
  nativeChatOpenedPullRequestKey,
  type NativeChatOpenedPullRequest
} from '#shared/native-chat/tools/native-chat-opened-pull-requests'
import type { Review } from '@/lib/workspace/tabs/review-tabs'
import { loadRoutedGitHubLinkPreview } from '../../links/previews/native-chat-github-link-preview'
import { gitLabReview } from './open-chat-review'

export async function readSessionReview(
  request: NativeChatOpenedPullRequest,
  authority: HostAuthorityKey,
  refresh = false
): Promise<Review['item'] | null> {
  const link = request.provider === 'github' ? parseGitHubIssueOrPRLink(request.url) : null
  const item =
    request.provider === 'gitlab'
      ? (await gitLabReview(request, authority))?.item
      : link && (await loadRoutedGitHubLinkPreview(authority, link, undefined, { refresh }))
  const actual = item && parseChangeRequestUrl(item.url)
  return item &&
    actual &&
    nativeChatOpenedPullRequestKey(actual) === nativeChatOpenedPullRequestKey(request)
    ? item
    : null
}

export function reviewState(item: Review['item']) {
  return item.state === 'opened' ? 'open' : item.state === 'locked' ? 'closed' : item.state
}

export function sessionReviewLabel({ provider, slug, number }: NativeChatOpenedPullRequest) {
  return provider === 'gitlab' ? `${slug.path}!${number}` : `${slug.owner}/${slug.repo}#${number}`
}
