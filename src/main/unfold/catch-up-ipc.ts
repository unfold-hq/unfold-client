import { z } from 'zod'
import { errorMessage } from '#shared/errors/error-message'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { CaughtUp } from '#shared/unfold/unfold-bridge'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'
import { acquire, release } from '../github/execution/github-operation-slots'
import { resolveGitHubRepoExecution } from '../github/repositories/github-api-repository'
import {
  assertRegisteredGitHubRepo,
  getGitHubLocalGitOptionArgs,
  getGitHubRepoConnectionId
} from '../github/repositories/github-repo-routing'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'

const LOOKS = 10
const BETWEEN_LOOKS_MS = 1_500

const commitName = lazyZodSchema(() => z.string().regex(/^[0-9a-f]{40,64}$/))
const argsSchema = lazyZodSchema(() =>
  z
    .object({
      repoPath: z.string().min(1),
      repoId: z.string().min(1),
      number: z.int().positive(),
      commit: commitName
    })
    .strict()
)
const pullSchema = lazyZodSchema(() => z.object({ head: z.object({ sha: commitName }) }))
const commitSchema = lazyZodSchema(() =>
  z.object({ parents: z.array(z.object({ sha: commitName })) })
)

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Merges the branch a pull request goes into, into the pull request, at GitHub. The new commit counts
 * as looked at only while it adds nothing but that merge to the commit the person did look at.
 */
async function catchUp(args: z.infer<typeof argsSchema>, store: Store): Promise<CaughtUp> {
  const repo = assertRegisteredGitHubRepo(args, store)
  const { ownerRepo, ghOptions } = await resolveGitHubRepoExecution(
    repo.path,
    null,
    getGitHubRepoConnectionId(repo),
    ...getGitHubLocalGitOptionArgs(store, repo)
  )
  if (!ownerRepo) {
    return { ok: false, message: '' }
  }
  const at = `repos/${ownerRepo.owner}/${ownerRepo.repo}`
  const ask = async (...asked: string[]): Promise<unknown> => {
    await acquire()
    try {
      return JSON.parse((await ghExecFileAsync(['api', ...asked], ghOptions)).stdout)
    } finally {
      release()
    }
  }
  await ask(
    '-X',
    'PUT',
    `${at}/pulls/${args.number}/update-branch`,
    '-f',
    `expected_head_sha=${args.commit}`
  )
  for (let look = 0; look < LOOKS; look += 1) {
    await wait(BETWEEN_LOOKS_MS)
    const { sha } = pullSchema.parse(await ask(`${at}/pulls/${args.number}`)).head
    if (sha !== args.commit) {
      const { parents } = commitSchema.parse(await ask(`${at}/commits/${sha}`))
      return parents.length === 2 && parents[0]?.sha === args.commit
        ? { ok: true, commit: sha }
        : { ok: false, message: '' }
    }
  }
  return { ok: false, message: '' }
}

export function registerCatchUpHandlers(store: Store, ipc: IpcHandleRegistrar): void {
  ipc.handle('unfold:catch-up', async (_event, args: unknown): Promise<CaughtUp> => {
    try {
      return await catchUp(argsSchema.parse(args), store)
    } catch (error) {
      return { ok: false, message: errorMessage(error) }
    }
  })
}
