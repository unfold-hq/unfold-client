import { createElement, useMemo, useState } from 'react'
import { AlertCircle, ArrowRight, GitPullRequest, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { getTaskPageGitHubWorkItemStateLabel } from '../task-page/github/listing/task-page-github-work-item-status'
import { getReviewStateIcon, getReviewStateTone } from '../github/review-state-presentation'
import { presentGitHubPRMergeState } from '../github/github-pr-merge-state'
import { NativeChatGitHubPeekChecksStatus } from '../native-chat/links/previews/NativeChatGitHubPeekChecksStatus'
import { openChatReview } from '../native-chat/tools/pull-requests/open-chat-review'
import {
  reviewState,
  sessionReviewLabel
} from '../native-chat/tools/pull-requests/session-review-detail'
import { openReviews, type Review } from '../review-context/review-tabs'
import type { InboxEntry } from './use-review-inbox'

function ReviewStatus({ item }: { item: Review['item'] }) {
  const t = useTranslate()
  if (item.type === 'pr') {
    const merge = presentGitHubPRMergeState(item, t)
    return (
      <>
        <NativeChatGitHubPeekChecksStatus item={item} />
        <span title={merge.tooltip}>{merge.label}</span>
      </>
    )
  }
  const ci = item.checksSummary?.state
  return (
    <>
      {item.mergeable === 'CONFLICTING' &&
        t('auto.components.github.pr.merge.state.7e8bbe3cd7', 'Conflicts')}
      {item.reviewDecision === 'approved' &&
        t('auto.components.GitLabItemDialog.22511537d2', 'Approved')}
      {item.reviewDecision === 'changes_requested' &&
        t('auto.components.PullRequestPage.reviewChangesRequested', 'Changes requested')}
      {item.reviewDecision === 'review_required' &&
        t('auto.components.github.pr.merge.state.1f8eb81c0e', 'Approval required')}
      {ci === 'failure'
        ? t('auto.components.github.pr.merge.state.87fa36ac83', 'Checks failed')
        : ci === 'pending'
          ? t('auto.components.github.pr.merge.state.4e2507176b', 'Checks pending')
          : ci === 'success'
            ? t('auto.components.github.pr.merge.state.a5b66afb58', 'Checks passed')
            : null}
    </>
  )
}

function ReviewRow({ entry, busy }: { entry: InboxEntry; busy: boolean }) {
  const t = useTranslate()
  const [opening, setOpening] = useState(false)
  const { item } = entry
  const label = entry.request
    ? sessionReviewLabel(entry.request)
    : entry.review.repo.displayName +
      (entry.review.item.type === 'mr' ? '!' : '#') +
      entry.review.item.number
  const state = item ? reviewState(item) : 'unknown'
  const Icon = getReviewStateIcon(state) ?? GitPullRequest
  const status = item
    ? getTaskPageGitHubWorkItemStateLabel({ type: 'pr', state: reviewState(item) }, t)
    : busy
      ? t('auto.components.github.pr.merge.state.f958920f3a', 'Checking')
      : t('unfold.reviews.statusUnavailable', 'Status unavailable')

  async function review() {
    if (entry.review) {
      openReviews(entry.review)
    } else {
      setOpening(true)
      await openChatReview(entry.request.url, entry.authority).finally(() => setOpening(false))
    }
  }

  return (
    <li>
      <button
        type="button"
        disabled={opening}
        onClick={() => void review()}
        className="group flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
      >
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-md border',
            getReviewStateTone(state)
          )}
        >
          {createElement(Icon, { className: 'size-4', 'aria-hidden': true })}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="break-all font-mono text-xs text-muted-foreground">{label}</span>
            <Badge variant="compactMuted">{status}</Badge>
          </span>
          {item?.title && <span className="wrap-anywhere text-sm font-medium">{item.title}</span>}
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {item?.author && <span>{item.author}</span>}
            {item?.baseRefName && (
              <span className="inline-flex min-w-0 items-center gap-1 font-mono">
                <ArrowRight className="size-3 shrink-0" aria-hidden />
                <span className="break-all">{item.baseRefName}</span>
              </span>
            )}
            {item && (state === 'open' || state === 'draft') && <ReviewStatus item={item} />}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 self-center text-xs font-medium text-muted-foreground group-hover:text-foreground">
          {t('settings.bots.tidyUp.review', 'Review')}
          <ArrowRight className="size-3.5" aria-hidden />
        </span>
      </button>
    </li>
  )
}

export function ReviewInbox({
  active,
  entries,
  busy,
  errors,
  refresh,
  query,
  onQueryChange
}: {
  active: boolean
  entries: InboxEntry[]
  busy: boolean
  errors: string[]
  refresh: () => void
  query: string
  onQueryChange: (query: string) => void
}) {
  const t = useTranslate()
  const [provider, setProvider] = useState('all')
  const [status, setStatus] = useState('all')
  const searched = useMemo(() => {
    const term = query.trim().toLowerCase()
    return entries.filter(
      ({ provider: source, item, request, review }) =>
        (provider === 'all' || source === provider) &&
        (!term ||
          [
            request && sessionReviewLabel(request),
            request?.url,
            item?.title,
            item?.url,
            item?.author,
            item?.baseRefName,
            item?.branchName,
            review &&
              `${review.repo.displayName}${source === 'github' ? '#' : '!'}${review.item.number}`
          ]
            .join(' ')
            .toLowerCase()
            .includes(term))
    )
  }, [entries, provider, query])
  const open = searched.filter(({ item }) => item && ['open', 'draft'].includes(reviewState(item)))
  const completed = searched.filter(
    ({ item }) => item && ['closed', 'merged'].includes(reviewState(item))
  )
  const unavailable = searched.filter(({ item }) => !item)
  const tabs = [
    { id: 'all', label: t('activityInbox.pickAll', 'All'), rows: searched },
    { id: 'open', label: t('unfold.reviews.open', 'Open'), rows: open },
    { id: 'completed', label: t('unfold.reviews.completed', 'Completed'), rows: completed },
    { id: 'unavailable', label: t('unfold.reviews.unavailable', 'Unavailable'), rows: unavailable }
  ]
  const rows = tabs.find((tab) => tab.id === status)?.rows ?? searched

  return (
    <section hidden={!active} className={cn(active && 'flex min-h-0 flex-1 flex-col')}>
      <div className="border-b px-4 pt-4">
        <h1 className="text-lg font-semibold">
          {t('unfold.reviews.heading', 'Pull requests and merge requests')}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-36 flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              inset="leadingIcon"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t('unfold.reviews.search', 'Search reviews')}
              aria-label={t('unfold.reviews.search', 'Search reviews')}
            />
          </div>
          <Select value={provider} onValueChange={setProvider}>
            <SelectTrigger aria-label={t('unfold.reviews.provider', 'Provider')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {t('unfold.reviews.allProviders', 'All providers')}
              </SelectItem>
              <SelectItem value="github">
                {t('auto.components.TaskPage.acef77f7ca', 'GitHub')}
              </SelectItem>
              <SelectItem value="gitlab">
                {t('auto.components.TaskPage.11a828abf8', 'GitLab')}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={busy}
            onClick={refresh}
            aria-label={t('bots.github.connection.refresh', 'Refresh')}
          >
            <RefreshCw className={cn('size-4', busy && 'motion-safe:animate-spin')} />
          </Button>
        </div>
        <div className="flex flex-wrap gap-1 py-2">
          {tabs.map((tab) => (
            <Button
              key={tab.id}
              size="sm"
              variant={status === tab.id ? 'secondary' : 'ghost'}
              aria-pressed={status === tab.id}
              onClick={() => setStatus(tab.id)}
            >
              {tab.label}
              <span className="tabular-nums text-muted-foreground">{tab.rows.length}</span>
            </Button>
          ))}
        </div>
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        {errors.length > 0 && (
          <details className="mx-3 mt-2 rounded-md border px-3 py-2 text-xs">
            <summary className="cursor-pointer">
              <AlertCircle className="me-2 inline size-4 text-destructive" />
              {t('unfold.reviews.sourceErrors', 'Some repositories could not be refreshed')} (
              {errors.length})
            </summary>
            <ul className="mt-2 text-muted-foreground">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </details>
        )}
        {rows.length > 0 ? (
          <ul className="divide-y p-2" aria-label={t('workspace.links.reviews', 'Reviews')}>
            {rows.map((entry) => (
              <ReviewRow key={entry.key} entry={entry} busy={busy} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center" role="status">
            <GitPullRequest className="size-5 text-muted-foreground" aria-hidden />
            <p className="text-sm font-medium">
              {busy
                ? t('unfold.reviews.loading', 'Loading pull requests and merge requests…')
                : t('unfold.reviews.empty', 'No matching pull requests or merge requests')}
            </p>
            {!busy && entries.length === 0 && errors.length === 0 && (
              <p className="max-w-xs text-xs text-muted-foreground">
                {t(
                  'unfold.reviews.emptyHelp',
                  'Open changes from registered repositories and links from your chats appear here.'
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
