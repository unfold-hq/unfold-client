import type { AgentSessionRewindCheckpointAvailability } from '#shared/agent-session/lifecycle/rewind/agent-session-rewind'
import type { KeptSteps } from '#shared/unfold/project-view-settings'
import type { NativeChatRewindSurface } from '@/components/native-chat/messages/actions/use-native-chat-rewind-host'
import type { Fold } from './stripes-types'

const LOOKS = 25
const LOOK_AGAIN_MS = 300

const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS))

/** The copy that was just made counts as a busy chat in this folder until it has started. */
async function onceTheCopyIsQuiet(
  check: () => Promise<AgentSessionRewindCheckpointAvailability>
): Promise<void> {
  for (let look = 0; look < LOOKS; look += 1) {
    const found = await check()
    if (found.canRestoreFiles || found.reason !== 'workspace-busy') {
      return
    }
    await pause()
  }
}

export type WentBack =
  | { ok: true; kept: KeptSteps | null }
  /** `refused` was already told by the chat's own rewind. */
  | { ok: false; why: 'called-off' | 'refused' }

/** Goes back to the earlier moment and says what was kept; nothing has changed when it did not. */
export async function goBack({
  fold,
  rewind,
  keep,
  mayLose,
  wentBack
}: {
  fold: Fold
  rewind: NativeChatRewindSurface
  keep: () => Promise<KeptSteps | null>
  /** Asked only where the steps can't be kept. */
  mayLose: () => Promise<boolean>
  /** Waits for the chat to show the outcome and says whether the steps are gone from it. */
  wentBack: () => Promise<boolean>
}): Promise<WentBack> {
  const { goBack: rewindTo, checkCheckpoint } = rewind
  if (!rewindTo) {
    return { ok: false, why: 'refused' }
  }
  const check = checkCheckpoint && (() => checkCheckpoint(fold.firstId))
  const files = (await check?.())?.canRestoreFiles
  const kept = await keep()
  if (!kept && !(await mayLose())) {
    return { ok: false, why: 'called-off' }
  }
  if (kept && files && check) {
    await onceTheCopyIsQuiet(check)
  }
  await rewindTo(fold.firstId, files)
  return (await wentBack()) ? { ok: true, kept } : { ok: false, why: 'refused' }
}
