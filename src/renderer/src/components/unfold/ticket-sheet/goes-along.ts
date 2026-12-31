import { useEffect, useState } from 'react'
import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'
import type { GitConflictOperation } from '#shared/git/status/git-status-types'
import type { Repo } from '#shared/repository/repo-types'
import type { GitPushTarget, Worktree } from '#shared/worktree/types'
import {
  resolveWorktreeGitCopyNow,
  worktreeCopyPushTarget
} from '@/lib/workspace/ownership/worktree-git-copy'
import type { RuntimeGitContext } from '@/runtime/source-control/git/runtime-git-client-context'
import { getRuntimeGitBranchCompare } from '@/runtime/source-control/git/runtime-git-diff-client'
import { getRuntimeGitStatus } from '@/runtime/source-control/git/runtime-git-status-client'
import { getRuntimeRepoBaseRefDefault } from '@/runtime/source-control/references/runtime-repo-client'
import { useAppStore } from '@/store'
import type { OpenChat } from './open-chats'

/** The chat's folder, as Git is asked about it. */
export type ChatFolder = {
  workspace: Worktree
  repo: Repo
  context: RuntimeGitContext
  pushTarget: GitPushTarget | undefined
}

export function chatFolder(worktreeId: string): ChatFolder | null {
  const state = useAppStore.getState()
  const copy = resolveWorktreeGitCopyNow(worktreeId)
  const workspace = state.getKnownWorktreeById(worktreeId, copy?.hostId ?? undefined)
  const repo = state.repos.find(
    (one) =>
      one.id === workspace?.repoId && (!copy?.hostId || getRepoExecutionHostId(one) === copy.hostId)
  )
  return copy && workspace && repo
    ? {
        workspace,
        repo,
        context: {
          target: copy.transport,
          worktreeId,
          worktreePath: workspace.path,
          connectionId: copy.connectionId
        },
        pushTarget: worktreeCopyPushTarget(state, worktreeId, copy.hostId)
      }
    : null
}

/** What the chat did in its folder, which can go along with the ticket. */
export type GoesAlong = {
  /** Empty while the folder stands on no branch. */
  branch: string
  /** The ref that finished work goes to, such as `origin/main`. */
  base: string
  /** The folder stands on the branch that finished work goes to, so this work gets one of its own. */
  onBase: boolean
  files: readonly string[]
  uncommitted: boolean
  /** A merge or a rebase that is not finished. */
  busyWith: GitConflictOperation | null
}

const shortBranch = (ref: string): string => ref.replace(/^refs\/(?:heads|remotes)\//, '')

/** Without the remote, as a branch here is called. */
const branchOf = (ref: string): string => shortBranch(ref).replace(/^[^/]+\//, '')

export async function readGoesAlong({ context, repo }: ChatFolder): Promise<GoesAlong> {
  const [status, known] = await Promise.all([
    getRuntimeGitStatus(context, { admissionTier: 'interactive', includeLineStats: false }),
    getRuntimeRepoBaseRefDefault(getRepoExecutionHostId(repo), repo.id)
  ])
  if (status.readError) {
    throw new Error(status.readError)
  }
  const branch = shortBranch(status.branch ?? '')
  const base = repo.worktreeBaseRef ?? known.defaultBaseRef ?? ''
  const onBase = branch !== '' && (branch === base || branch === branchOf(base))
  const compared = base ? await getRuntimeGitBranchCompare(context, base) : null
  const files = new Set([
    ...(compared?.summary.status === 'ready' ? compared.entries.map(({ path }) => path) : []),
    ...status.entries.map(({ path }) => path)
  ])
  return {
    branch,
    base,
    onBase,
    files: [...files].toSorted((a, b) => a.localeCompare(b)),
    uncommitted: status.entries.length > 0,
    busyWith: status.conflictOperation === 'unknown' ? null : status.conflictOperation
  }
}

/** What goes along with this chat, read again when its agent stops and when the work gets its own branch. Null while it is read, or when it can't be. */
export function useGoesAlong(
  { worktreeId, working, upTo }: OpenChat,
  cameFrom: string | undefined
): GoesAlong | null {
  const [read, setRead] = useState<{ worktreeId: string; along: GoesAlong } | null>(null)
  useEffect(() => {
    if (working) {
      return
    }
    let current = true
    const folder = chatFolder(worktreeId)
    if (folder) {
      void readGoesAlong(folder).then(
        (along) => current && setRead({ worktreeId, along }),
        () => current && setRead(null)
      )
    }
    return () => {
      current = false
    }
  }, [worktreeId, working, upTo, cameFrom])
  return read?.worktreeId === worktreeId ? read.along : null
}
