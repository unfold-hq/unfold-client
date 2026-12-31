import { z } from 'zod'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'

export const GitLabReviewSchema = lazyZodSchema(() =>
  z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('approve'),
      sha: z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/)
    }),
    z.object({
      kind: z.literal('mergeWhenReady'),
      sha: z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/)
    }),
    z.object({ kind: z.literal('requestChanges') }),
    z.object({
      kind: z.literal('reply'),
      discussionId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
      body: z.string().trim().min(1)
    })
  ])
)
export type GitLabReview = z.infer<typeof GitLabReviewSchema>
