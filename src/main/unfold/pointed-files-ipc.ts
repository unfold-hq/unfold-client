import { createHash } from 'node:crypto'
import { z } from 'zod'
import { errorMessage } from '#shared/errors/error-message'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { FolderChanges, FolderFile, UndoneChanges } from '#shared/unfold/pointing'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { captureGitCheckpoint } from '../native-chat/checkpoints/git/git-checkpoint-capture'
import {
  CHECKPOINT_REFS_PREFIX,
  runCheckpointGit,
  type CheckpointGitTarget
} from '../native-chat/checkpoints/git/git-checkpoint-env'
import { isGitCheckpointRepository } from '../native-chat/checkpoints/git/git-checkpoint-repo-probe'
import type { Store } from '../persistence/loading-store/store'
import { resolveRegisteredWorktreePath } from '../workspaces/authorized-roots/registered-worktree-roots-cache'
import { getLocalGitOptionsForRegisteredWorktree } from '../workspaces/execution-host/local-worktree-runtime-options'

const LARGEST_CHANGE = 64 * 1024 * 1024
const PLAIN_DIFF = ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames'] as const

const folderSchema = lazyZodSchema(() => z.object({ worktreePath: z.string().min(1) }))
const moment = lazyZodSchema(() => z.string().regex(/^[0-9a-f]{40,64}$/))
const sinceSchema = lazyZodSchema(() => folderSchema.extend({ before: moment }))
const betweenSchema = lazyZodSchema(() => sinceSchema.extend({ after: moment }))

async function folderOf(worktreePath: string, store: Store): Promise<CheckpointGitTarget> {
  const cwd = await resolveRegisteredWorktreePath(worktreePath, store)
  const { wslDistro } = getLocalGitOptionsForRegisteredWorktree(store, worktreePath, cwd)
  return { cwd, ...(wslDistro ? { wslDistro } : {}) }
}

/** The folder is kept beside the branches, without touching what is staged. Only the last moment holds a name; Git keeps the others for weeks. */
async function nameNow(folder: CheckpointGitTarget): Promise<string> {
  const place = createHash('sha256').update(folder.cwd).digest('hex').slice(0, 16)
  return (await captureGitCheckpoint(folder, `${CHECKPOINT_REFS_PREFIX}/unfold-pointed/${place}`))
    .commitOid
}

const lines = (count: string | undefined): number | null =>
  count === undefined || count === '-' ? null : Number(count)

function filesOf(numstat: string): FolderFile[] {
  return numstat
    .split('\0')
    .filter(Boolean)
    .map((row) => {
      const [added, removed, ...path] = row.split('\t')
      return { path: path.join('\t'), added: lines(added), removed: lines(removed) }
    })
}

async function changesSince(folder: CheckpointGitTarget, before: string): Promise<FolderChanges> {
  const after = await nameNow(folder)
  const { stdout } = await runCheckpointGit(folder, [
    ...PLAIN_DIFF,
    '--numstat',
    '-z',
    before,
    after
  ])
  return { before, after, files: filesOf(stdout) }
}

async function undo(
  folder: CheckpointGitTarget,
  before: string,
  after: string
): Promise<UndoneChanges> {
  const { stdout: patch } = await runCheckpointGit(
    folder,
    [...PLAIN_DIFF, '--binary', '--src-prefix=a/', '--dst-prefix=b/', before, after],
    { maxBuffer: LARGEST_CHANGE }
  )
  const apply = ['apply', '--reverse', '--whitespace=nowarn']
  const fits = await runCheckpointGit(folder, [...apply, '--check', '-'], {
    stdin: patch,
    allowNonZeroExit: true
  })
  if (fits.exitCode !== 0) {
    return { ok: false, message: '' }
  }
  await runCheckpointGit(folder, [...apply, '-'], { stdin: patch })
  return { ok: true }
}

export function registerPointedFilesHandlers(store: Store, ipc: IpcHandleRegistrar): void {
  ipc.handle('unfold:name-folder', async (_event, args: unknown): Promise<string | null> => {
    const folder = await folderOf(folderSchema.parse(args).worktreePath, store)
    return (await isGitCheckpointRepository(folder)) ? nameNow(folder) : null
  })
  ipc.handle('unfold:read-changes', async (_event, args: unknown): Promise<FolderChanges> => {
    const { worktreePath, before } = sinceSchema.parse(args)
    return changesSince(await folderOf(worktreePath, store), before)
  })
  ipc.handle('unfold:undo-changes', async (_event, args: unknown): Promise<UndoneChanges> => {
    const { worktreePath, before, after } = betweenSchema.parse(args)
    try {
      return await undo(await folderOf(worktreePath, store), before, after)
    } catch (error) {
      return { ok: false, message: errorMessage(error) }
    }
  })
}
