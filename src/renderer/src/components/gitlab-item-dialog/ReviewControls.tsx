import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useConfirmationDialog } from '@/lib/confirmation/confirmation-dialog-context'
import type { GitLabReviewActions } from './use-gitlab-review-actions'

export function GitLabVerdict({
  url,
  sha,
  pending,
  merge,
  actions
}: {
  url: string
  pending: boolean
  merge: () => Promise<void>
  sha: string
  actions: GitLabReviewActions
}) {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const mergeLabel = t('auto.components.GitLabItemDialog.16b3412570', 'Merge')
  const approve = t('auto.components.PullRequestPage.reviewApprove', 'Approve')
  const changes = t('auto.components.PullRequestPage.reviewRequestChanges', 'Request changes')
  const auto = t('auto.components.github.pr.merge.state.b169f943e1', 'Merge when ready')
  async function submit(kind: 'merge' | 'approve' | 'requestChanges' | 'mergeWhenReady') {
    const title =
      kind === 'merge'
        ? mergeLabel
        : kind === 'approve'
          ? approve
          : kind === 'mergeWhenReady'
            ? auto
            : changes
    if (
      await confirm({ title, description: `${url} · ${sha.slice(0, 10)}`, confirmLabel: title })
    ) {
      if (kind === 'merge') {
        await merge()
        return
      }
      await actions.submitReview(kind === 'requestChanges' ? { kind } : { kind, sha })
    }
  }
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={pending || actions.submitting}
        onClick={() => void submit('requestChanges')}
      >
        {changes}
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={pending || actions.submitting}
        onClick={() => void submit('mergeWhenReady')}
      >
        {auto}
      </Button>
      <Button
        size="sm"
        disabled={pending || actions.submitting}
        onClick={() => void submit('approve')}
      >
        {approve}
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={pending || actions.submitting}
        onClick={() => void submit('merge')}
      >
        {mergeLabel}
      </Button>
    </div>
  )
}

export function GitLabReply({
  discussionId,
  actions
}: {
  discussionId: string
  actions: GitLabReviewActions
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const t = useTranslate()
  const reply = t('auto.components.PullRequestPage.f119e5f5ef', 'Reply')
  if (draft === null) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setDraft('')}>
        {reply}
      </Button>
    )
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (event) => {
        event.preventDefault()
        if (await actions.submitReview({ kind: 'reply', discussionId, body: draft })) {
          setDraft(null)
        }
      }}
    >
      <Textarea
        aria-label={reply}
        value={draft}
        disabled={actions.submitting}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={actions.submitting}
          onClick={() => setDraft(null)}
        >
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button disabled={!draft.trim() || actions.submitting} type="submit">
          {reply}
        </Button>
      </div>
    </form>
  )
}
