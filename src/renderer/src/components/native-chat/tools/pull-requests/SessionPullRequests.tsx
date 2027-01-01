import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { createElement, useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleHelp, GitPullRequest, ListOrdered } from 'lucide-react'
import type { HostAuthorityKey } from '#shared/execution-host/host-authority'
import {
  parseChangeRequestUrl,
  nativeChatOpenedPullRequestKey,
  type NativeChatOpenedPullRequest
} from '#shared/native-chat/tools/native-chat-opened-pull-requests'
import {
  getReviewStateIcon,
  getReviewStateTone
} from '@/components/github/review-state-presentation'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuContent,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { loadRoutedGitHubLinkPreview } from '../../links/previews/native-chat-github-link-preview'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { getWorktreeExecutionHostId } from '#shared/execution-host/execution-host'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { SidebarThread } from '@/components/sidebar/threads/thread-record'
import { githubPreviewRepoAuthorityKey } from '../../links/previews/native-chat-github-route-repo'
import { sessionReviewKey, useSessionReviews } from './session-pull-requests'
import { openChatReview, gitLabReview } from './open-chat-review'

export function SessionPullRequests({
  thread,
  children
}: {
  thread: SidebarThread
  children: ReactNode
}) {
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
  return urls?.length && authority ? (
    <Marks key={key} urls={urls} authority={authority} />
  ) : (
    children
  )
}

type State = 'open' | 'merged' | 'closed' | 'draft' | 'queued' | 'unknown'
type Detail = { state: State; title?: string; position?: number }

async function detail(
  request: NativeChatOpenedPullRequest,
  authority: HostAuthorityKey
): Promise<Detail> {
  if (request.provider === 'gitlab') {
    const review = await gitLabReview(request, authority)
    if (!review) {
      return { state: 'unknown' }
    }
    const { state, title } = review.item
    return { state: state === 'opened' ? 'open' : state === 'locked' ? 'closed' : state, title }
  }
  const link = parseGitHubIssueOrPRLink(request.url)
  const item = link && (await loadRoutedGitHubLinkPreview(authority, link))
  const actual = item && parseChangeRequestUrl(item.url)
  if (
    !item ||
    !actual ||
    nativeChatOpenedPullRequestKey(actual) !== nativeChatOpenedPullRequestKey(request)
  ) {
    return { state: 'unknown' }
  }
  const position = item.mergeQueuePosition
  return {
    state: item.state === 'open' && position !== undefined ? 'queued' : item.state,
    title: item.title,
    position
  }
}

function Glyph({ state }: { state: State }) {
  if (state === 'unknown') {
    return <CircleHelp className="size-3.5" aria-hidden />
  }
  if (state === 'queued') {
    return <ListOrdered className="size-3.5" aria-hidden />
  }
  const Icon = getReviewStateIcon(state) ?? CircleHelp
  return createElement(Icon, {
    className: `size-3.5 ${getReviewStateTone(state)}`,
    'aria-hidden': true
  })
}

function Marks({ urls, authority }: { urls: string[]; authority: HostAuthorityKey }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [details, setDetails] = useState<Record<string, Detail>>({})
  const t = useTranslate()
  useEffect(() => {
    const button = ref.current
    if (!button) {
      return
    }
    let visible = false
    let stopped = false
    let running = false
    async function refresh() {
      if (running || !visible || document.hidden || stopped) {
        return
      }
      running = true
      for (const url of urls) {
        if (stopped || !visible || document.hidden) {
          break
        }
        const request = parseChangeRequestUrl(url)
        if (!request) {
          continue
        }
        const next = await detail(request, authority).catch(() => null)
        if (!stopped && next) {
          setDetails((previous) => ({ ...previous, [url]: next }))
        }
      }
      running = false
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting
      void refresh()
    })
    observer.observe(button)
    const dispose = installWindowVisibilityInterval({
      run: () => void refresh(),
      intervalMs: 90000
    })
    return () => {
      stopped = true
      observer.disconnect()
      dispose()
    }
  }, [urls, authority])
  const counts = new Map<State, number>()
  const rows = urls.flatMap((url) => {
    const request = parseChangeRequestUrl(url)
    if (!request) {
      return []
    }
    const { state, title, position } = details[url] ?? { state: 'unknown' }
    const { number, slug } = request
    const name = 'path' in slug ? slug.path : `${slug.owner}/${slug.repo}`
    const id = (request.provider === 'github' ? '#' : '!') + number
    const values = { review: name + id }
    const label =
      state === 'queued'
        ? `${values.review} · ${t(
            'auto.components.right.sidebar.checks.panel.content.b4e8a1c902',
            'Queued'
          )} #${position}`
        : state === 'merged'
          ? t('workspace.reviewStatus.merged', '{{review}}: Merged', values)
          : state === 'closed'
            ? t('workspace.reviewStatus.closed', '{{review}}: Closed', values)
            : state === 'draft'
              ? t('workspace.reviewStatus.draft', '{{review}}: Draft', values)
              : state === 'open'
                ? t('workspace.reviewStatus.open', '{{review}}: Open', values)
                : `${values.review} · ?`
    counts.set(state, (counts.get(state) ?? 0) + 1)
    return [{ url, state, id, label: title ? `${label} · ${title}` : label }]
  })
  const first = rows[0]
  if (!first) {
    return null
  }
  const single = rows.length === 1
  const label = single ? first.label : `${t('workspace.links.reviews', 'Reviews')} · ${rows.length}`
  const button = (
    <button
      type="button"
      ref={ref}
      data-activity-thread-control=""
      className="pointer-events-auto relative flex h-5 shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation()
        if (single) {
          void openChatReview(first.url, authority)
        }
      }}
    >
      {single ? <Glyph state={first.state} /> : <GitPullRequest className="size-3.5" aria-hidden />}
      {single ? first.id : rows.length}
    </button>
  )
  return single ? (
    button
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <span className="flex items-center gap-3">
            {[...counts].map(([state, count]) => (
              <span key={state} className="flex items-center gap-0.5">
                <Glyph state={state} />
                {count}
              </span>
            ))}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {rows.map((row) => (
          <DropdownMenuItem key={row.url} onSelect={() => void openChatReview(row.url, authority)}>
            <Glyph state={row.state} />
            <span className="max-w-sm whitespace-normal break-words">{row.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
