import { toast } from 'sonner'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import {
  nativeChatForkRequiresInheritedOriginal,
  nativeChatLatestForkItemId
} from '#shared/native-chat/transcript/turns/native-chat-fork-offer'
import type { AgentType } from '#shared/agent-status/contracts/agent-status-types'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { isTuiAgent } from '#shared/agent-launch/catalog/tui-agent-config'
import type { KeptSteps } from '#shared/unfold/project-view-settings'
import {
  launchNativeChatFork,
  nativeChatForkSurfaceAddress
} from '@/components/native-chat/messages/actions/native-chat-fork-launch'
import { sayNativeChatRewind } from '@/components/native-chat/messages/actions/native-chat-rewind-copy'
import type { NativeChatPaneFork } from '@/components/native-chat/messages/actions/use-native-chat-fork'
import type { useStructuredAgentSession } from '@/components/native-chat/session/structured/use-structured-agent-session'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { onceListed, openSession } from '../open-session'

const MOST_KEPT_PER_SESSION = 12

export type StripesPane = {
  tabId: string
  sessionId: string
  agent: AgentType
  target: RuntimeClientTarget
  worktreeId: string | null
}

export type StripesChat = Pick<
  ReturnType<typeof useStructuredAgentSession>,
  'journalItems' | 'submissions' | 'latestTurn'
>

/** One session holds one row per other session, so going to and fro never piles them up. What was kept
 *  after `since` belongs to the steps that left, so it goes along with them. */
export function rememberKept(sessionId: string, steps: KeptSteps, since?: number | null): void {
  const { keptSteps } = useAppStore.getState().settings ?? {}
  const others = (keptSteps?.[sessionId] ?? []).filter((one) => one.sessionId !== steps.sessionId)
  const stays = (one: KeptSteps): boolean => since == null || one.at < since
  const leaving = others.filter((one) => !stays(one))
  void appStoreActions.updateSettings({
    keptSteps: {
      ...keptSteps,
      ...(leaving.length > 0
        ? { [steps.sessionId]: [...(keptSteps?.[steps.sessionId] ?? []), ...leaving] }
        : {}),
      [sessionId]: [...others.filter(stays), steps].slice(-MOST_KEPT_PER_SESSION)
    }
  })
}

async function keepFiles(
  target: RuntimeClientTarget,
  sessionId: string,
  keepId: string
): Promise<boolean> {
  const bridge = target.kind === 'local' ? window.api.unfold : undefined
  return (await bridge?.keepFiles({ sessionId, keepId }).catch(() => false)) ?? false
}

/** Copies the whole chat as it is now, with its files; null when this chat can't be copied. */
export async function keepSteps(
  pane: StripesPane,
  chat: StripesChat,
  fork: NativeChatPaneFork | undefined,
  steps: number
): Promise<KeptSteps | null> {
  const { agent, target, worktreeId, tabId, sessionId } = pane
  const throughItemId = fork && nativeChatLatestForkItemId(chat.journalItems, fork)
  if (fork?.support.kind !== 'known' || !throughItemId || !worktreeId || !isTuiAgent(agent)) {
    return null
  }
  const { chat: copy } = await launchNativeChatFork({
    agent,
    worktreeId,
    target,
    forkFrom: { sessionId, throughItemId },
    forkRequiresInheritedOriginal: nativeChatForkRequiresInheritedOriginal(
      chat.journalItems,
      fork.support.fork,
      throughItemId,
      { submissions: chat.submissions, latestTurn: chat.latestTurn }
    ),
    surfaceAddress: nativeChatForkSurfaceAddress(worktreeId, tabId),
    side: {}
  })
  if (!copy) {
    return null
  }
  const id = createNonSecureContextUuid()
  const files = await keepFiles(target, copy.sessionId, id)
  // It only waits for someone to want it back, so it goes below with everything that is done.
  onceListed(copy.sessionId, (actions, paneKey) => actions.archive(paneKey, { undoToast: false }))
  return { id, sessionId: copy.sessionId, steps, at: Date.now(), files }
}

/** Both lines keep their own files, so opening the other one never loses what stands here. */
async function bringFilesBack(pane: StripesPane, steps: KeptSteps): Promise<void> {
  const { target, sessionId } = pane
  const id = createNonSecureContextUuid()
  const bridge = window.api.unfold
  if (!bridge || !(await keepFiles(target, sessionId, id))) {
    toast.message(translate('unfold.stripes.filesStay', 'The files stay as they are'), {
      description: translate(
        'unfold.stripes.filesNotKept',
        'Unfold could not keep the files as they stand now, so it left them alone.'
      )
    })
    return
  }
  const back = await bridge.bringFilesBack({
    sessionId: steps.sessionId,
    keepId: steps.id
  })
  if (!back.ok) {
    toast.message(translate('unfold.stripes.filesStay', 'The files stay as they are'), {
      description: sayNativeChatRewind(
        back.left ? 'files-restore-partial-after-rewind' : back.reason,
        back.left
      )
    })
    return
  }
  const held = useAppStore.getState().settings?.keptSteps?.[steps.sessionId]
  const before = held?.find((one) => one.sessionId === sessionId)
  rememberKept(steps.sessionId, {
    id,
    sessionId,
    steps: before?.steps ?? 0,
    at: before?.at ?? Date.now(),
    files: true
  })
}

/** Opens the session that holds the kept steps, with the files as they stood in it. */
export async function openKeptSteps(pane: StripesPane, steps: KeptSteps): Promise<void> {
  const { agent, target, worktreeId } = pane
  if (!worktreeId) {
    return
  }
  if (steps.files && target.kind === 'local') {
    await bringFilesBack(pane, steps)
  }
  await openSession({ sessionId: steps.sessionId, workspaceId: worktreeId, agent }, target)
}
