import { z } from 'zod'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { CutTalk, CutTalkArgs } from '#shared/unfold/talk'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { askSmallModel, type SmallModelDeps } from './ask-small-model'
import { CUT_INSTRUCTION, cutPrompt, readCut } from './talk-cutting'

const argsSchema = lazyZodSchema(() => {
  const numbers = z.array(z.number().int().positive()).max(1_000)
  return z
    .object({
      agents: z.array(z.string().min(1).max(64)).max(64),
      said: z.array(z.string().max(20_000)).min(1).max(1_000),
      fresh: numbers.min(1),
      pieces: z
        .array(
          z
            .object({
              title: z.string().max(400),
              said: numbers,
              done: z.string().max(4_000),
              ticket: z.number().int().positive().nullable()
            })
            .strict()
        )
        .max(500),
      tickets: z.array(z.string().max(600)).max(500)
    })
    .strict()
})

async function cutTalk(args: CutTalkArgs, deps: SmallModelDeps): Promise<CutTalk> {
  const answer = await askSmallModel(
    {
      agents: args.agents,
      instruction: CUT_INSTRUCTION,
      prompt: cutPrompt(args),
      makes: 'answer'
    },
    deps
  )
  return answer.ok
    ? (readCut(answer.text, args) ?? { ok: false, reason: 'failed', message: '' })
    : answer
}

export function registerTalkCutterHandlers(deps: SmallModelDeps, ipc: IpcHandleRegistrar): void {
  ipc.handle('unfold:cut-talk', (_event, args: unknown) => cutTalk(argsSchema.parse(args), deps))
}
