import { openChatReview } from './open-chat-review'
import { splitGitRemoteKey } from '#shared/git/remotes/git-remote-identity'
import { lookupGitLabWorkItemByPathForSource } from '@/lib/work-items/gitlab/gitlab-work-item-source-lookup'
import { gitLabTaskRepoSelector } from '@/components/task-page/gitlab/gitlab-task-repo-selector'
import { openReviews } from '@/components/review-context/review-tabs'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useIsolatedStatusAnnouncement } from '@/hooks/use-status-announcement'
import { Button } from '@/components/ui/button'
import { WorkItemStateBadge } from '@/components/github/work-item-state-badge'
import { presentGitHubPRMergeState } from '@/components/github/github-pr-merge-state'
import { usePullRequestStateActions } from '@/components/pull-request-page/actions/pull-request-state-actions'
import { PRActionsMergeMenu } from '@/components/github-item-dialog/land-pull-request/pr-actions-merge-menu'
import { NativeChatGitHubPeekChecksStatus } from '../../links/previews/NativeChatGitHubPeekChecksStatus'
import {
  githubPreviewRepoAuthorityKey,
  findGitHubPreviewRouteRepo
} from '../../links/previews/native-chat-github-route-repo'
import { resolveRepoSlug } from '@/lib/workspace/catalog/repo-slug-index'
import { githubRepoIdentityKey } from '#shared/github/repositories/repository-identity-key'
import { buildTaskSourceContextFromRepo } from '#shared/work-items/task-source-context'
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useMemo,
  useState
} from 'react'
import { GitPullRequest, RefreshCw } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getReviewStateIcon } from '@/components/github/review-state-presentation'
import { DiffLineCounts } from '@/components/right-sidebar/source-control/listing/diff-line-counts'
import type { GitHubIssueOrPRLink } from '../../../../../../shared/github/repositories/links'
import type { GitHubWorkItem } from '../../../../../../shared/github/work-items/work-item-types'
import {
  nativeChatOpenedPullRequestKey,
  type NativeChatOpenedPullRequest
} from '../../../../../../shared/native-chat/tools/native-chat-opened-pull-requests'
import { NATIVE_CHAT_OPENED_PULL_REQUESTS_SETTING_SECTION_ID } from '../../../settings/chat/native-chat-opened-pull-requests-setting-target'
import { NativeChatCardHideButton } from '../../messages/disclosure/NativeChatCardHideButton'
import { NativeChatEventRow } from '../../messages/events/NativeChatEventRow'
import {
  githubLinkPreviewKey,
  loadGitHubLinkPreview,
  readCachedGitHubLinkPreview,
  reloadGitHubLinkPreview
} from '../../links/previews/native-chat-github-link-preview'
import {
  githubLinkBelongsToRepo,
  githubLinkOnRepoHost,
  type NativeChatGitHubRepo
} from '../../links/previews/native-chat-github-repo'
import { NativeChatLinkPeekContext } from '../../links/previews/native-chat-link-peek-context'
import { NativeChatMarkdownImageOwnerContext } from '../../media/images/native-chat-markdown-image-owner'
import { useNativeChatLinkClick } from '../../links/actions/native-chat-link-click-context'

/** The chat's newest finished command that may have changed a pull request; cards reread on it. */
export const NativeChatPullRequestChangeContext = createContext<string | undefined>(undefined)

// An open pull request rereads this often while its card is on screen; merged or closed ones stop.
const OPEN_PULL_REQUEST_REFRESH_MS = 60_000
const MAX_REFRESH_MS = 15 * 60_000

const STATE_TEXT_TONE: Record<GitHubWorkItem['state'], string> = {
  open: 'text-emerald-600 dark:text-emerald-300',
  draft: 'text-chat-foreground-faint',
  merged: 'text-purple-600 dark:text-purple-300',
  closed: 'text-rose-600 dark:text-rose-300'
}

/** `orca#3`, or `owner/other#5` for another repo than the chat's own, which the card can't read. */
function pullRequestName(
  pullRequest: NativeChatOpenedPullRequest,
  githubRepo: NativeChatGitHubRepo | null
): string {
  if (pullRequest.provider !== 'github') {
    return `${pullRequest.slug.path.split('/').at(-1)}!${pullRequest.number}`
  }
  const { owner, repo } = pullRequest.slug
  return githubRepo && !githubLinkBelongsToRepo(githubRepo, pullRequest.slug)
    ? `${owner}/${repo}#${pullRequest.number}`
    : `${repo}#${pullRequest.number}`
}

type Target = { writable: boolean; repo: NativeChatGitHubRepo['repo']; link: GitHubIssueOrPRLink }

function usePreviewTarget(pullRequest: NativeChatOpenedPullRequest): Target | null {
  const { githubRepo, githubRoutingAuthorityKey } = useContext(NativeChatLinkPeekContext)
  const repos = useAppStoreKey('repos')
  const own =
    pullRequest.provider === 'github' &&
    githubRepo &&
    githubLinkBelongsToRepo(githubRepo, pullRequest.slug)
      ? githubRepo.repo
      : null
  const { number, slug, provider } = pullRequest
  const { owner, repo, host } =
    provider === 'github' ? slug : { owner: null, repo: null, host: null }
  const link = useMemo<GitHubIssueOrPRLink | null>(
    () =>
      owner && repo ? { slug: { owner, repo, host: host ?? undefined }, number, type: 'pr' } : null,
    [owner, repo, host, number]
  )
  const [match, setMatch] = useState<{
    target: Target
    catalog: typeof repos
    authority: typeof githubRoutingAuthorityKey
  } | null>(null)
  useEffect(() => {
    if (own || !githubRoutingAuthorityKey || !link) {
      return
    }
    let cancelled = false
    void findGitHubPreviewRouteRepo(repos, githubRoutingAuthorityKey, link)
      .then(async (candidate) => {
        if (
          candidate &&
          (await resolveRepoSlug(candidate)) === githubRepoIdentityKey(link.slug) &&
          !cancelled
        ) {
          setMatch({
            target: { repo: candidate, link, writable: true },
            catalog: repos,
            authority: githubRoutingAuthorityKey
          })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [own, githubRoutingAuthorityKey, repos, link])
  if (!link) {
    return null
  }
  if (own) {
    return { repo: own, link, writable: true }
  }
  return match?.target.link === link &&
    match.catalog === repos &&
    match.authority === githubRoutingAuthorityKey
    ? match.target
    : githubRepo && githubLinkOnRepoHost(githubRepo, link.slug)
      ? { repo: githubRepo.repo, link, writable: false }
      : null
}

type HeldDetails = {
  key: string | null
  item: GitHubWorkItem | null
  settled: boolean
  /** Reads in a row that answered nothing, which stretch the reread interval. */
  failures: number
}

/** Title, counts and state read from the pull request; a failed reread keeps the last answer. */
function usePullRequestDetails(target: Target | null): {
  item: GitHubWorkItem | null
  settled: boolean
  failed: boolean
  refresh: () => void
  merged: () => void
} {
  const changeKey = useContext(NativeChatPullRequestChangeContext)
  // A chat in a hidden tab stays mounted; it rereads when shown again, not while hidden.
  const chatVisible = useContext(NativeChatMarkdownImageOwnerContext)?.isVisible ?? true
  const key = target ? githubLinkPreviewKey(target.repo, target.link) : null
  const [held, setHeld] = useState<HeldDetails>(() => {
    const item = target ? readCachedGitHubLinkPreview(target.repo, target.link) : null
    return { key, item, settled: item !== null || target === null, failures: 0 }
  })
  const current: HeldDetails =
    held.key === key ? held : { key, item: null, settled: target === null, failures: 0 }
  const [tick, setTick] = useState(0)
  const readKey = useRef<string | null>(null)
  const readTick = useRef(tick)
  const read = useEffectEvent((onSettled: (item: GitHubWorkItem | null) => void) => {
    if (!target) {
      return
    }
    // The first read may use a fresh cached answer; later ones follow a change and must ask again.
    const fresh = readKey.current !== key
    readKey.current = key
    // The timer's reread is no use of an idle WSL host; opening the chat or a new change is.
    const background = readTick.current !== tick
    readTick.current = tick
    void (fresh ? loadGitHubLinkPreview : reloadGitHubLinkPreview)(target.repo, target.link, {
      background
    }).then(onSettled, () => onSettled(null))
  })
  useEffect(() => {
    if (!chatVisible) {
      return
    }
    let cancelled = false
    read((item) => {
      if (!cancelled) {
        // A failed reread keeps the last answer rather than blanking a card that had one.
        setHeld((last) => {
          const previous = last.key === key ? last : null
          return {
            key,
            item: item ?? previous?.item ?? null,
            settled: true,
            failures: item ? 0 : (previous?.failures ?? 0) + 1
          }
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [key, changeKey, tick, chatVisible])
  const settledState = current.item?.state
  const polls =
    chatVisible && key !== null && settledState !== 'merged' && settledState !== 'closed'
  // A lookup that keeps failing (signed out, another host) backs off instead of asking every minute.
  const delay = Math.min(OPEN_PULL_REQUEST_REFRESH_MS * 2 ** current.failures, MAX_REFRESH_MS)
  useEffect(() => {
    if (!polls) {
      return
    }
    // A window in the background waits to be shown before it asks.
    const reread = (): void => {
      if (document.visibilityState === 'visible') {
        setTick((value) => value + 1)
      } else {
        document.addEventListener('visibilitychange', reread, { once: true })
      }
    }
    const timer = window.setTimeout(reread, delay)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', reread)
    }
  }, [polls, delay, tick])
  return {
    item: current.item,
    settled: current.settled,
    failed: current.failures > 0,
    refresh: () => setTick((v) => v + 1),
    merged: () =>
      setHeld((last) =>
        last.key === key && last.item ? { ...last, item: { ...last.item, state: 'merged' } } : last
      )
  }
}

function PullRequestStateIcon({ item }: { item: GitHubWorkItem | null }): React.JSX.Element {
  return createElement((item && getReviewStateIcon(item.state)) || GitPullRequest, {
    'aria-hidden': true,
    className: cn('size-3.5 shrink-0', item ? STATE_TEXT_TONE[item.state] : undefined)
  })
}

function ChatMerge({
  item,
  target,
  details
}: {
  item: GitHubWorkItem
  target: Target
  details: ReturnType<typeof usePullRequestDetails>
}) {
  const t = useTranslate()
  const { announce, statusRegion } = useIsolatedStatusAnnouncement()
  const { repo } = target
  const presentation = presentGitHubPRMergeState(item, t)
  const actions = usePullRequestStateActions({
    item,
    headSha: item.headSha,
    verdictReady: false,
    repoPath: repo.path,
    repoId: repo.id,
    sourceContext: buildTaskSourceContextFromRepo({ provider: 'github', projectId: repo.id, repo }),
    projectOrigin: undefined,
    localState: item.state,
    onStateChange: (state) => {
      if (state === 'merged') {
        details.merged()
      }
    },
    announce,
    onMutated: details.refresh
  })
  const disabled =
    !actions.canMergeWithRepoContext || actions.mergePending || !presentation.directMergeAvailable
  return (
    <>
      {statusRegion}
      <span title={presentation.tooltip} className="text-xs text-muted-foreground">
        {presentation.label}
      </span>
      {presentation.directMergeAvailable && item.headSha && (
        <div className="ml-auto">
          <PRActionsMergeMenu
            itemUrl={item.url}
            mergePending={actions.mergePending}
            mergeDisabled={disabled}
            canMergeWithRepoContext={actions.canMergeWithRepoContext}
            mergePresentation={presentation}
            mergeMethods={actions.mergeMethods}
            onMerge={(method) => actions.merge(method, disabled)}
            onAutoMerge={() => actions.setAutoMerge(presentation)}
          />
        </div>
      )}
    </>
  )
}

function OpenedPullRequestRow({
  pullRequest,
  action,
  timestamp
}: {
  pullRequest: NativeChatOpenedPullRequest
  action?: React.ReactNode
  timestamp?: number | null
}) {
  const t = useTranslate()
  const { githubRepo } = useContext(NativeChatLinkPeekContext)
  const onLinkClick = useNativeChatLinkClick()
  const { githubRoutingAuthorityKey } = useContext(NativeChatLinkPeekContext)
  const repos = useAppStoreKey('repos')
  const [opening, setOpening] = useState(false)
  const target = usePreviewTarget(pullRequest)
  const details = usePullRequestDetails(target)
  const { item, failed, settled, refresh } = details
  async function review() {
    if (pullRequest.provider === 'github') {
      setOpening(true)
      const preferred = target?.writable ? target.repo : undefined
      await openChatReview(
        pullRequest.url,
        githubRoutingAuthorityKey ?? (preferred ? githubPreviewRepoAuthorityKey(preferred) : null),
        preferred
      ).finally(() => setOpening(false))
      return
    }
    if (pullRequest.provider === 'gitlab' && githubRoutingAuthorityKey) {
      const { path, host } = pullRequest.slug
      const repo = repos.find((candidate) => {
        const key = splitGitRemoteKey(candidate.gitRemoteIdentity?.canonicalKey, (h) => h)
        return (
          key?.host === host.toLowerCase() &&
          key.tail === path.toLowerCase() &&
          githubPreviewRepoAuthorityKey(candidate) === githubRoutingAuthorityKey
        )
      })
      if (repo) {
        setOpening(true)
        const mr = await lookupGitLabWorkItemByPathForSource({
          ...gitLabTaskRepoSelector(repo),
          repoId: repo.id,
          path,
          host,
          iid: pullRequest.number,
          type: 'mr'
        }).catch(() => null)
        setOpening(false)
        if (mr?.type === 'mr' && mr.number === pullRequest.number) {
          openReviews({ repo, item: mr })
          return
        }
      }
    }
    openReviews(undefined, pullRequest.url)
  }
  return (
    <div className="rounded-lg border border-border/50 bg-card/50 px-3 py-2">
      <NativeChatEventRow
        icon={<PullRequestStateIcon item={item} />}
        action={action}
        timestamp={timestamp}
      >
        <a
          href={pullRequest.url}
          onClick={(event) => onLinkClick?.(event, pullRequest.url)}
          className="rounded-sm underline-offset-2 hover:underline focus-visible:ring-1 focus-visible:ring-ring"
        >
          {item
            ? pullRequestName(pullRequest, githubRepo)
            : t('components.native-chat.openedPullRequests.one', 'Opened {{name}}', {
                name: pullRequestName(pullRequest, githubRepo)
              })}
        </a>
        {item && <DiffLineCounts added={item.additions} removed={item.deletions} size="sm" />}
      </NativeChatEventRow>
      <Button
        size="sm"
        variant="outline"
        className="mt-1"
        disabled={opening}
        onClick={() => void review()}
      >
        {t('settings.bots.tidyUp.review', 'Review')}
      </Button>
      {item && (
        <div className="mt-1 break-words text-sm font-medium text-chat-foreground">
          {item.title}
        </div>
      )}
      {target && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {item && (
            <>
              <WorkItemStateBadge item={item} closedIssue="neutral" />
              {item.baseRefName && (
                <span className="break-all font-mono text-xs text-muted-foreground">
                  → {item.baseRefName}
                </span>
              )}
            </>
          )}
          {!settled && (
            <span className="text-xs">
              {t('auto.components.github.pr.merge.state.f958920f3a', 'Checking')}
            </span>
          )}
          {failed ? (
            <Button size="sm" variant="outline" onClick={refresh}>
              {t('common.retry', 'Retry')}
            </Button>
          ) : (
            item && (
              <>
                <NativeChatGitHubPeekChecksStatus item={item} />
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('bots.github.connection.refresh', 'Refresh')}
                  onClick={refresh}
                >
                  <RefreshCw className="size-3.5" />
                </Button>
                {target.writable &&
                  item.type === 'pr' &&
                  item.state === 'open' &&
                  item.repoId === target.repo.id &&
                  item.number === target.link.number && (
                    <ChatMerge item={item} target={target} details={details} />
                  )}
              </>
            )
          )}
        </div>
      )}
    </div>
  )
}

/** "Opened orca#3": the pull requests a turn's own commands opened; several open into one list. */
export function NativeChatOpenedPullRequestCard({
  pullRequests,
  timestamp
}: {
  pullRequests: readonly NativeChatOpenedPullRequest[]
  /** The turn's time, on the row's edge with every other status row's. */
  timestamp?: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const [first] = pullRequests
  const hide = (
    <NativeChatCardHideButton
      inline
      ariaLabel={t(
        'components.native-chat.openedPullRequests.hide',
        "Don't show opened pull requests"
      )}
      updates={{ nativeChatOpenedPullRequests: false }}
      settingSectionId={NATIVE_CHAT_OPENED_PULL_REQUESTS_SETTING_SECTION_ID}
      hiddenMessage={t(
        'components.native-chat.openedPullRequests.hidden',
        "Unfold won't show opened pull requests anymore"
      )}
    />
  )
  if (pullRequests.length === 1 && first) {
    return (
      <OpenedPullRequestRow
        key={nativeChatOpenedPullRequestKey(first)}
        pullRequest={first}
        action={hide}
        timestamp={timestamp}
      />
    )
  }
  const heading = t(
    'components.native-chat.openedPullRequests.many',
    'Opened {{count}} pull requests',
    { count: pullRequests.length, defaultValue_one: 'Opened {{count}} pull request' }
  )
  return (
    <NativeChatEventRow
      icon={<GitPullRequest aria-hidden className="size-3.5" />}
      label={heading}
      action={hide}
      timestamp={timestamp}
      disclosureKey={`opened-pull-requests:${pullRequests.map(nativeChatOpenedPullRequestKey).join(',')}`}
      clampDetails={false}
      details={
        <div className="-mx-1 space-y-0.5">
          {pullRequests.map((pullRequest) => (
            <OpenedPullRequestRow
              key={nativeChatOpenedPullRequestKey(pullRequest)}
              pullRequest={pullRequest}
            />
          ))}
        </div>
      }
    >
      {heading}
    </NativeChatEventRow>
  )
}
