import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import { createDecipheriv, createHash, generateKeyPair, privateDecrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import {
  transferSession,
  type TransferRequest,
  type TransferResult,
  type TransferPreview
} from '#shared/unfold/transfer'
import { restoreWorktree, verifyRepository, verifyWorktree } from './transfer-worktree'

const snapshot = lazyZodSchema(() =>
  z
    .object({
      version: z.literal(1),
      session: transferSession,
      recipient: z.string(),
      origin: z.string().regex(/^(https:\/\/|git@)[\w.-]+[/:][\w./-]+$/),
      base: z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/),
      paths: z.array(z.string()).max(128),
      staged: z.string(),
      working: z.string(),
      untracked: z.string(),
      notes: z
        .object({ conversation: z.string(), decisions: z.string(), tasks: z.string() })
        .strict()
    })
    .strict()
)
const hash = (text: string | Buffer) => createHash('sha256').update(text).digest('hex')

export async function receiver(target: string) {
  const pair = await promisify(generateKeyPair)('rsa', { modulusLength: 3072 })
  const recipient = hash(pair.publicKey.export({ type: 'spki', format: 'der' }))
  let reviewed: { checkpoint: string; data: TransferPreview } | undefined
  let restoring = false
  let restored: { checkpoint: string; path: string } | undefined
  return async (input: TransferRequest, repo: string, parent: string): Promise<TransferResult> => {
    if (input.target !== target || restoring) {
      return { kind: 'unavailable' }
    }
    if (input.action === 'prepare') {
      return {
        kind: 'prepared',
        publicKey: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString()
      }
    }
    const { checkpoint } = input
    if (input.action === 'review') {
      if (hash(input.packet) !== checkpoint) {
        return { kind: 'unavailable' }
      }
      const field = z.string().transform((value) => Buffer.from(value, 'base64'))
      const [wrapped, iv, body, tag] = z
        .tuple([field, field, field, field])
        .parse(JSON.parse(input.packet))
      if (iv.length !== 12 || tag.length !== 16 || body.length > 256 * 1024) {
        return { kind: 'unavailable' }
      }
      const key = privateDecrypt({ key: pair.privateKey, oaepHash: 'sha256' }, wrapped)
      const cipher = createDecipheriv('aes-256-gcm', key, iv)
      cipher.setAuthTag(tag)
      const raw = Buffer.concat([cipher.update(body), cipher.final()])
      const {
        recipient: address,
        session,
        version,
        ...data
      } = snapshot.parse(JSON.parse(raw.toString()))
      if (
        version !== 1 ||
        address !== recipient ||
        session.target !== target ||
        JSON.stringify(session) !== JSON.stringify(input.session)
      ) {
        return { kind: 'unavailable' }
      }
      await verifyRepository(repo, data)
      reviewed = { checkpoint, data }
      return { kind: 'review', preview: structuredClone(data) }
    }
    if (!reviewed || reviewed.checkpoint !== checkpoint) {
      return { kind: 'unavailable' }
    }
    restoring = true
    try {
      if (restored?.checkpoint === checkpoint) {
        await verifyWorktree(restored.path, reviewed.data)
        return { kind: 'restored', path: restored.path }
      }
      const path = await restoreWorktree(repo, parent, reviewed.data)
      restored = { checkpoint, path }
      return { kind: 'restored', path }
    } finally {
      restoring = false
    }
  }
}
