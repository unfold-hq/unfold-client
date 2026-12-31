import { translate } from '@/i18n/i18n'
import { presentGitHubPRMergeState } from '@/components/github/github-pr-merge-state'
import { presentGitLabMRMergeState } from '@/components/right-sidebar/hosted-review/provider-actions/gitlab-mr-merge-state'
import {
  mergeGitHubHostedReview,
  setGitHubHostedReviewAutoMerge
} from '@/components/right-sidebar/hosted-review/provider-actions/hosted-review-github-actions'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'
import { resolveGitHubPRMergeMethods } from '#shared/github/pull-requests/merge/pull-request-merge-methods'
import {
  resolveGitHubPRMergeState,
  type GitHubPRMergeStateKind
} from '#shared/github/pull-requests/merge/pull-request-merge-state'
import type { ProviderCheckSummary } from '#shared/github/pull-requests/pull-request-types'
import {
  resolveGitLabMRMergeState,
  type GitLabMRMergeStateKind
} from '#shared/gitlab/gitlab-mr-merge-state'
import type { Repo } from '#shared/repository/repo-types'

/** Work that a person looked at, at `commit`, and wants to have in. */
export type Approved = {
  id: string
  title: string
  /** The app's project that holds the clone. */
  project: string
  branch: string
  into: string
  commit: string
  url: string
  paths: readonly string[]
}

/** How a pull request stands before the branch it goes into. */
export type Stand =
  | 'in'
  | 'open'
  | 'checks'
  | 'reading'
  | 'behind'
  | 'queue'
  | 'failed'
  | 'conflict'
  | 'moved'
  | 'shut'

/** `waits` says that the host lets it in by itself, once it can. */
type Entered = { ok: true; waits: boolean } | { ok: false; error: string }
type Asked = { ok: true; queued?: boolean; autoMerge?: true } | { ok: false; error: string }

export type Gate = {
  stand: Stand
  /** What the code host says about it. */
  why: string
  checks: { done: number; of: number } | null
  /** Lets it in, or into the host's own merge queue where that decides. */
  enter: () => Promise<Entered>
}

type Read = Omit<Gate, 'enter'> & { ask: () => Promise<Asked> }

const GITHUB = /\/pull\/(\d+)(?:$|[/?#])/
const GITLAB = /\/merge_requests\/(\d+)(?:$|[/?#])/

const GITHUB_STANDS: Record<GitHubPRMergeStateKind, Stand> = {
  merged: 'in',
  closed: 'shut',
  draft: 'shut',
  review_required: 'shut',
  changes_requested: 'shut',
  conflicts: 'conflict',
  merge_queue: 'queue',
  merge_queue_auto_merge_on: 'checks',
  merge_status_unavailable: 'reading',
  behind: 'behind',
  blocked: 'shut',
  mergeable_checks_failed: 'failed',
  mergeable_checks_pending: 'checks',
  mergeable_checks_passed: 'open',
  mergeable: 'open',
  checks_passed: 'open',
  checking: 'reading'
}

const GITLAB_STANDS: Record<GitLabMRMergeStateKind, Stand> = {
  merged: 'in',
  closed: 'shut',
  draft: 'shut',
  conflicts: 'conflict',
  approval_required: 'shut',
  changes_requested: 'shut',
  unresolved_threads: 'shut',
  checks_must_pass: 'failed',
  checks_running: 'checks',
  behind: 'behind',
  checking: 'reading',
  blocked: 'shut',
  unreported_checks_failed: 'failed',
  unreported: 'reading',
  mergeable_checks_failed: 'failed',
  mergeable_checks_pending: 'checks',
  mergeable: 'open'
}

/** The app can let a pull request in at GitHub and GitLab. Elsewhere it only opens its page. */
export const canLandAt = (url: string): boolean => GITHUB.test(url) || GITLAB.test(url)

export const gitHubNumber = (url: string): number => Number(GITHUB.exec(url)?.[1] ?? 0)

export const repoOf = ({ project }: Pick<Approved, 'project'>): Repo | undefined =>
  useAppStore.getState().repos.find(({ id }) => id === project)

function done(summary: ProviderCheckSummary | undefined): Gate['checks'] {
  return summary && summary.total > 0
    ? { done: summary.passed + summary.failed, of: summary.total }
    : null
}

const refused = (why: string): Read => ({
  stand: 'shut',
  why,
  checks: null,
  ask: async () => ({ ok: false, error: why })
})

/** A blocked pull request whose checks still run opens by itself, so that one waits. */
function standOf(
  stand: Stand,
  { blocked, status, moved }: { blocked: boolean; status: string; moved: boolean }
): Stand {
  if (stand === 'in') {
    return stand
  }
  if (moved) {
    return 'moved'
  }
  if (!blocked) {
    return stand
  }
  return status === 'pending' ? 'checks' : status === 'failure' ? 'failed' : stand
}

async function readAtGitHub(work: Approved, repo: Repo, prNumber: number): Promise<Read> {
  const pull = await appStoreActions.fetchPRForBranch(repo.path, work.branch, {
    force: true,
    repoId: repo.id,
    linkedPRNumber: prNumber
  })
  if (!pull || pull.number !== prNumber) {
    return unread()
  }
  const { kind, viewerMergeDenied } = resolveGitHubPRMergeState(pull)
  const { tooltip } = presentGitHubPRMergeState(pull)
  if (viewerMergeDenied) {
    return refused(tooltip)
  }
  const { defaultMethod: method } = resolveGitHubPRMergeMethods(pull.mergeMethodSettings)
  const at = { repo, prNumber, method, prRepo: pull.prRepo ?? null }
  const stand = standOf(GITHUB_STANDS[kind], {
    blocked: kind === 'blocked',
    status: pull.checksStatus,
    moved: Boolean(pull.headSha) && pull.headSha !== work.commit
  })
  return {
    stand,
    why: tooltip,
    checks: done(pull.checksSummary),
    ask: () =>
      stand === 'queue'
        ? setGitHubHostedReviewAutoMerge({ ...at, enabled: true })
        : mergeGitHubHostedReview({ ...at, expectedHeadSha: work.commit })
  }
}

async function readAtGitLab(work: Approved, repo: Repo, iid: number): Promise<Read> {
  const repoOwnerExecutionHostId = getRepoExecutionHostId(repo)
  const review = await appStoreActions.fetchHostedReviewForBranch(repo.path, work.branch, {
    force: true,
    repoId: repo.id,
    repoOwnerExecutionHostId,
    admissionTier: 'interactive',
    linkedGitLabMR: iid
  })
  if (!review || review.number !== iid) {
    return unread()
  }
  const { kind } = resolveGitLabMRMergeState(review)
  return {
    stand: standOf(GITLAB_STANDS[kind], {
      blocked: kind === 'checks_must_pass',
      status: review.status,
      moved: Boolean(review.headSha) && review.headSha !== work.commit
    }),
    why: presentGitLabMRMergeState(review).tooltip,
    checks: done(review.checksSummary),
    ask: () =>
      gitLabApiFor({ repoPath: repo.path, repoOwnerExecutionHostId }).mergeMR({
        repoPath: repo.path,
        repoId: repo.id,
        iid,
        projectRef: review.gitlabProject ?? null,
        expectedHeadSha: work.commit
      })
  }
}

const unread = (): Read => ({
  ...refused(translate('unfold.landing.unread', 'The pull request could not be read')),
  stand: 'reading'
})

/** Asks the code host how the pull request stands now. */
export async function readGate(work: Approved): Promise<Gate> {
  const repo = repoOf(work)
  const pull = gitHubNumber(work.url)
  const merge = Number(GITLAB.exec(work.url)?.[1] ?? 0)
  const gate =
    repo && pull
      ? await readAtGitHub(work, repo, pull)
      : repo && merge
        ? await readAtGitLab(work, repo, merge)
        : refused(
            translate(
              'unfold.landing.elsewhere',
              'This app cannot merge there. Merge it on its own page.'
            )
          )
  return {
    ...gate,
    enter: async () => {
      const asked = await gate.ask()
      return asked.ok
        ? {
            ok: true,
            waits: gate.stand === 'queue' || asked.queued === true || asked.autoMerge === true
          }
        : { ok: false, error: codeHostErrorText(asked) }
    }
  }
}
