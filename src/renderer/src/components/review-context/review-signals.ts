import { resolveGitHubPRMergeState } from '#shared/github/pull-requests/merge/pull-request-merge-state'
import { getProviderChecksOutcome } from '#shared/source-control/checks/provider-check-summary'
import type { Translate } from '@/i18n/use-translate'
import type { Review } from '@/lib/workspace/tabs/review-tabs'
import { workStatusTone } from '../activity/work-status-tone'
import { presentGitHubPRMergeState } from '../github/github-pr-merge-state'

export function reviewSignals(item: Review['item'], t: Translate) {
  const ci = getProviderChecksOutcome(
    item.checksSummary,
    item.type === 'pr' ? item.checksStatus : undefined
  )
  const decision = item.reviewDecision?.toLowerCase()
  const signals: { text: string; tone: string; title?: string }[] = []
  if (
    item.mergeable === 'CONFLICTING' ||
    (item.type === 'pr' && item.mergeStateStatus === 'DIRTY')
  ) {
    signals.push({
      text: t('auto.components.github.pr.merge.state.7e8bbe3cd7', 'Conflicts'),
      tone: workStatusTone.failure
    })
  }
  if (ci === 'failure') {
    signals.push({
      text: t('auto.components.github.pr.merge.state.87fa36ac83', 'Checks failed'),
      tone: workStatusTone.failure
    })
  }
  if (decision === 'changes_requested') {
    signals.push({
      text: t('auto.components.PullRequestPage.reviewChangesRequested', 'Changes requested'),
      tone: workStatusTone.attention
    })
  } else if (decision === 'review_required') {
    signals.push({
      text: t('auto.components.github.pr.merge.state.1f8eb81c0e', 'Approval required'),
      tone: workStatusTone.attention
    })
  }
  if (item.type === 'pr' && item.state === 'open') {
    const { kind } = resolveGitHubPRMergeState(item)
    if (
      kind === 'behind' ||
      kind === 'blocked' ||
      kind === 'merge_queue' ||
      kind === 'merge_queue_auto_merge_on'
    ) {
      const merge = presentGitHubPRMergeState(item, t)
      signals.push({
        text: merge.label,
        title: merge.tooltip,
        tone:
          kind === 'blocked' || kind === 'behind'
            ? workStatusTone.attention
            : workStatusTone.progress
      })
    }
  }
  if (ci === 'pending') {
    signals.push({
      text: t('auto.components.github.pr.merge.state.4e2507176b', 'Checks pending'),
      tone: workStatusTone.progress
    })
  } else if (ci === 'cancelled') {
    signals.push({
      text: t('browser.newTab.checks.canceled', 'Checks canceled'),
      tone: workStatusTone.quiet
    })
  } else if (ci === 'success') {
    signals.push({
      text: t('auto.components.github.pr.merge.state.a5b66afb58', 'Checks passed'),
      tone: workStatusTone.success
    })
  }
  if (decision === 'approved') {
    signals.push({
      text: t('auto.components.GitLabItemDialog.22511537d2', 'Approved'),
      tone: workStatusTone.success
    })
  }
  if (item.type === 'pr' && item.state === 'open' && !signals.length) {
    const merge = presentGitHubPRMergeState(item, t)
    signals.push({ text: merge.label, title: merge.tooltip, tone: workStatusTone.quiet })
  }
  return signals
}
