import type { HostedReviewSummary } from '#shared/source-control/hosted-review/hosted-review-contracts'
import { slugifyForWorkspaceName } from '#shared/workspace/naming/workspace-name'
import { localizedCreateFailureDetail } from '@/components/right-sidebar/hosted-review/provider-actions/hosted-review-create-failure-copy'
import { translate } from '@/i18n/i18n'
import { resolveRemoteOperationErrorMessage } from '@/lib/source-control/remote/source-control-remote-error'
import {
  branchSwitchExistingBranch,
  switchRuntimeGitBranch
} from '@/runtime/source-control/git/runtime-git-branch-client'
import { getRuntimeGitStatus } from '@/runtime/source-control/git/runtime-git-status-client'
import {
  commitRuntimeGit,
  pushRuntimeGit
} from '@/runtime/source-control/git/runtime-git-sync-client'
import { stageRuntimeGitWorktreeScope } from '@/runtime/source-control/git/runtime-git-working-tree-client'
import { appStoreActions } from '@/store/actions'
import type { ChatFolder, GoesAlong } from './goes-along'
import { whyNot } from './why-not'

const NAMES_TRIED = 9

/** Where the work of a chat stands now, for whoever goes on with it. */
export type BroughtAlong = {
  branch: string
  pullRequest: { number: number; url: string } | null
  /** Why there is no pull request. */
  without: string
}

/** A branch of its own, so that the branch finished work goes to stays as it was. The changes move along. */
async function ownBranch({ context }: ChatFolder, title: string): Promise<string> {
  const name = `own/${slugifyForWorkspaceName(title) || 'work'}`
  for (let count = 1; count <= NAMES_TRIED; count += 1) {
    const branch = count === 1 ? name : `${name}-${count}`
    try {
      await switchRuntimeGitBranch(context, { kind: 'new', name: branch })
      return branch
    } catch (error) {
      if (branchSwitchExistingBranch(error) === null) {
        throw error
      }
    }
  }
  throw new Error(
    translate('unfold.sheet.noBranchName', 'Every branch name for this ticket is taken already.')
  )
}

async function commitAll({ context }: ChatFolder, message: string, branch: string): Promise<void> {
  await stageRuntimeGitWorktreeScope(context, 'all')
  const { success, error } = await commitRuntimeGit(context, message)
  if (!success) {
    throw new Error(
      translate(
        'unfold.sheet.commitRefused',
        'The commit was refused. Your files are all there, on {{branch}}.',
        { branch }
      ) + (error ? `\n${error}` : '')
    )
  }
}

const numbered = (review: HostedReviewSummary | null | undefined): BroughtAlong['pullRequest'] =>
  review?.number ? { number: review.number, url: review.url } : null

/** The branch's open pull request, or a new draft. Without one, the reason: the branch alone will do. */
async function draftPullRequest(
  { workspace, repo, context }: ChatFolder,
  branch: string,
  base: string,
  title: string,
  body: string
): Promise<Pick<BroughtAlong, 'pullRequest' | 'without'>> {
  const place = { repoId: repo.id, worktreePath: workspace.path }
  try {
    const { head } = await getRuntimeGitStatus(context, { includeLineStats: false })
    const offer = await appStoreActions.getHostedReviewCreationEligibility({
      ...place,
      // A pull request that was merged before this commit is not the one of this work.
      currentHeadOid: head ?? null,
      repoPath: repo.path,
      branch,
      base: base || null,
      hasUncommittedChanges: false,
      hasUpstream: true,
      ahead: 0,
      behind: 0
    })
    const open = numbered(offer.review)
    if (open) {
      return { pullRequest: open, without: '' }
    }
    const made = await appStoreActions.createHostedReview(repo.path, {
      ...place,
      provider: offer.provider,
      base: base || offer.defaultBaseRef || '',
      head: branch,
      title,
      body,
      draft: true
    })
    if (made.ok) {
      return { pullRequest: { number: made.number, url: made.url }, without: '' }
    }
    const there = numbered(made.existingReview)
    return {
      pullRequest: there,
      without: there ? '' : localizedCreateFailureDetail(made, offer.provider)
    }
  } catch (error) {
    return { pullRequest: null, without: whyNot(error) }
  }
}

/**
 * Puts the chat's work where others reach it: a branch, a commit, a push and a draft pull request.
 * Pressing again after something failed goes on from there.
 */
export async function bringAlong(
  folder: ChatFolder,
  { branch: now, onBase, base, uncommitted, busyWith }: GoesAlong,
  { title, body }: { title: string; body: string },
  onOwnBranch: (cameFrom: string) => void
): Promise<BroughtAlong> {
  if (busyWith) {
    throw new Error(
      translate(
        'unfold.sheet.finishFirst',
        'Finish the {{operation}} in this folder first. Nothing has left yet.',
        { operation: busyWith }
      )
    )
  }
  if (!now) {
    throw new Error(
      translate(
        'unfold.sheet.noBranch',
        'This folder stands on no branch. Choose one first, and nothing is lost.'
      )
    )
  }
  const branch = onBase ? await ownBranch(folder, title) : now
  if (onBase) {
    onOwnBranch(now)
  }
  if (uncommitted) {
    await commitAll(folder, title, branch)
  }
  await pushRuntimeGit(folder.context, {
    publish: true,
    ...(folder.pushTarget && !onBase ? { pushTarget: folder.pushTarget } : {})
  }).catch((error: unknown) => {
    throw new Error(resolveRemoteOperationErrorMessage(error, { publish: true }))
  })
  return { branch, ...(await draftPullRequest(folder, branch, base, title, body)) }
}
