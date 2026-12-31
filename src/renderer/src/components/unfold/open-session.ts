import type { AgentType } from '#shared/agent-status/contracts/agent-status-types'
import { chatPaneKey } from '#shared/agent-session/view/structured-agent-session-projection'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import {
  useUnifiedThreads,
  type UnifiedThreadActions
} from '@/components/sidebar/threads/unified/unified-threads-store'
import { openDesktopStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'

const LISTED_WITHIN_MS = 15_000

/** A session gets its row on the left a moment after it opens. */
export function onceListed(
  sessionId: string,
  act: (actions: UnifiedThreadActions, paneKey: string) => void
): void {
  const pane = chatPaneKey(sessionId)
  const look = (): boolean => {
    const { records, actions } = useUnifiedThreads.getState()
    if (!actions || !records.get(pane)) {
      return false
    }
    act(actions, pane)
    return true
  }
  if (look()) {
    return
  }
  const stop = useUnifiedThreads.subscribe(() => {
    if (look()) {
      stop()
      clearTimeout(tooLate)
    }
  })
  const tooLate = setTimeout(stop, LISTED_WITHIN_MS)
}

/** Opens a chat that may stand under Done, and takes it out of there. */
export async function openSession(
  { sessionId, workspaceId, agent }: { sessionId: string; workspaceId: string; agent: AgentType },
  target: RuntimeClientTarget
): Promise<void> {
  await openDesktopStructuredSession(
    { kind: 'history', structuredSession: { sessionId, workspaceId }, agent },
    { target, retry: 'open' }
  )
  onceListed(sessionId, (actions, paneKey) => actions.restore(paneKey))
}
