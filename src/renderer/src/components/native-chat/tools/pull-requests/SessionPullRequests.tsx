import { GitPullRequest } from 'lucide-react'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { getWorktreeExecutionHostId } from '#shared/execution-host/execution-host'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import { githubRepoIdentityKey } from '#shared/github/repositories/repository-identity-key'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { Button } from '@/components/ui/button'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { githubPreviewRepoAuthorityKey } from '../../links/previews/native-chat-github-route-repo'
import { sessionReviewKey, useSessionReviews } from './session-pull-requests'
import { openChatReview } from './open-chat-review'

export function SessionPullRequests({ thread }: { thread: SidebarThread }) {
  const profile = useAppStoreKey('activeOrcaProfileId')
  const enabled = useAppStoreKey(
    'settings',
    (settings) => settings?.nativeChatOpenedPullRequests !== false
  )
  const session = thread.saved?.chat ?? chatPaneKeySessionId(thread.paneKey)
  const authority = thread.repo
    ? githubPreviewRepoAuthorityKey(thread.repo)
    : getWorktreeExecutionHostId(thread.worktree, undefined)
  const key =
    enabled && session && authority
      ? sessionReviewKey(profile, authority, thread.worktree.id, session)
      : null
  const urls = useSessionReviews((state) => (key ? state.links[key] : undefined))
  if (!urls?.length) {
    return null
  }
  return (
    <div
      className="flex flex-wrap gap-1 px-2 pb-1"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {urls.map((url) => {
        const link = parseGitHubIssueOrPRLink(url)
        if (link?.type !== 'pr') {
          return null
        }
        return (
          <Button
            key={url}
            size="xs"
            variant="ghost"
            title={url}
            className="h-auto max-w-full whitespace-normal"
            onClick={() => void openChatReview(url, authority)}
          >
            <GitPullRequest className="size-3.5" />
            <span className="break-all">
              {githubRepoIdentityKey(link.slug)}#{link.number}
            </span>
          </Button>
        )
      })}
    </div>
  )
}
