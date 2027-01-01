import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import { z } from 'zod'

export const transferSession = lazyZodSchema(() =>
  z
    .object({
      chat: z.uuid(),
      source: z.uuid(),
      target: z.uuid(),
      epoch: z.number().int().positive(),
      project: z.string().min(1).max(160)
    })
    .strict()
)

export const incoming = lazyZodSchema(() =>
  z.object({
    protocol: z.literal(1),
    transfers: z.array(z.object({ session: transferSession, expires: z.number().int().positive() }))
  })
)

const scope = lazyZodSchema(() => z.object({ repo: z.string().min(1), target: z.uuid() }))
export const transferRequest = lazyZodSchema(() =>
  z.discriminatedUnion('action', [
    scope.extend({ action: z.literal('prepare') }),
    scope.extend({
      action: z.literal('review'),
      session: transferSession,
      packet: z.string().max(384 * 1024),
      checkpoint: z.string().regex(/^[a-f0-9]{64}$/)
    }),
    scope.extend({ action: z.literal('restore'), checkpoint: z.string().length(64) })
  ])
)

export type TransferRequest = z.infer<typeof transferRequest>
export type IncomingTransfer = z.infer<typeof incoming>['transfers'][number]
export type TransferPreview = {
  origin: string
  base: string
  staged: string
  working: string
  untracked: string
  paths: string[]
  notes: { conversation: string; decisions: string; tasks: string }
}
export type TransferResult =
  | { kind: 'prepared'; publicKey: string }
  | { kind: 'review'; preview: TransferPreview }
  | { kind: 'restored'; path: string }
  | { kind: 'unavailable' }
