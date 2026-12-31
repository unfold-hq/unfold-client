import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { agentJournalSubmissionKey } from '#shared/agent-session/journal/agent-session-journal-item-key'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { BroughtBack } from '#shared/unfold/unfold-bridge'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'

const keptSchema = lazyZodSchema(() =>
  z.object({ sessionId: z.string().min(1).max(512), keepId: z.uuid() }).strict()
)

const checkpoints = () => getStructuredAgentSessionHost()?.deps.rewindCheckpoints

/** Files are kept the way each message's own are, under a name no message has. */
export function registerKeptFilesHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle('unfold:keep-files', async (_event, args: unknown): Promise<boolean> => {
    const { sessionId, keepId } = keptSchema.parse(args)
    const service = checkpoints()
    if (!service) {
      return false
    }
    await service.captureTurnBaseline(sessionId, keepId)
    const kept = await service.checkRewindCheckpoint(sessionId, agentJournalSubmissionKey(keepId))
    return kept.canRestoreFiles || kept.reason === 'workspace-busy'
  })
  ipc.handle('unfold:bring-files-back', async (_event, args: unknown): Promise<BroughtBack> => {
    const { sessionId, keepId } = keptSchema.parse(args)
    const outcome = await checkpoints()?.restoreForRewind(
      sessionId,
      agentJournalSubmissionKey(keepId),
      randomUUID()
    )
    if (outcome?.ok) {
      return { ok: true }
    }
    return {
      ok: false,
      reason: outcome?.reason ?? 'checkpoint-unavailable',
      ...(outcome?.partlyRestored ? { left: outcome.partlyRestored } : {})
    }
  })
}
