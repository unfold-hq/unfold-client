import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import { formatAgentTypeLabel } from '#shared/agent-status/presentation/agent-type-label'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import { translate } from '@/i18n/i18n'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { settleAgentTabLaunch } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab-host-agents'
import { resolveDefaultAgentForWorktreeNewTab } from '@/lib/agent-session/launch/shortcuts/agent-tab-shortcuts'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { deriveNotesSendAgentTargets } from '@/lib/agent-session/messaging/notes-send-agent-targets'
import { activeAgentNotesSendFailureMessage } from '@/lib/agent-session/messaging/terminal/active-agent-note-send-result'
import { getStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { useAppStore } from '@/store'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { chooseHelper } from './helper-choice'

const STARTS_WITHIN_MS = 90_000
/** A chat that moves to another tab is gone for a moment. */
const GONE_FOR_MS = 5_000

export type HelperNow = { paneKey: string; kind: string }

type Tell = {
  /** Who does it, once that is known and it begins. */
  helper: (helper: HelperNow) => void
  /** The agent waits for an answer of the person, or goes on. */
  asks: (asks: boolean) => void
}

const statusOf = (paneKey: string): AgentStatusEntry | undefined =>
  useAppStore.getState().agentStatusByPaneKey.get(paneKey)

/** The first thing `read` gives, now or after a change in the app. */
function once<T>(read: () => T | null): Promise<T> {
  const { promise, resolve } = Promise.withResolvers<T>()
  const now = read()
  if (now !== null) {
    resolve(now)
    return promise
  }
  const stop = subscribeAppStoreKeys(['agentStatusByPaneKey', 'tabsByWorktree'], () => {
    const later = read()
    if (later !== null) {
      stop()
      resolve(later)
    }
  })
  return promise
}

function within<T>(promise: Promise<T>, ms: number, otherwise: () => Error): Promise<T> {
  const late = Promise.withResolvers<T>()
  const timer = setTimeout(() => late.reject(otherwise()), ms)
  return Promise.race([promise, late.promise]).finally(() => clearTimeout(timer))
}

const notStarted = (): Error =>
  new Error(translate('unfold.pointing.notStarted', 'The agent did not start. Its chat says why.'))

const chatGone = (): Error =>
  new Error(translate('unfold.pointing.chatGone', 'The agent’s chat was closed.'))

/** Resolves when the turn that `begin` starts is over, with the agent's last words. */
async function throughTurn(
  paneKey: string,
  endedBefore: number | undefined,
  begin: () => Promise<void>,
  onAsks: (asks: boolean) => void
): Promise<string> {
  let worked = false
  let asks = false
  const over = Promise.withResolvers<string>()
  let late = setTimeout(() => over.reject(notStarted()), STARTS_WITHIN_MS)
  let gone = false
  const look = (): void => {
    const entry = statusOf(paneKey)
    if (!entry) {
      if (worked && !gone) {
        gone = true
        late = setTimeout(() => over.reject(chatGone()), GONE_FOR_MS)
      }
      return
    }
    if (gone) {
      gone = false
      clearTimeout(late)
    }
    if (entry.state === 'done') {
      const ended = entry.turnEndedAt !== undefined && entry.turnEndedAt !== endedBefore
      if (worked || ended) {
        over.resolve(entry.lastAssistantMessage ?? entry.lastCompletedAssistantMessage ?? '')
      }
      return
    }
    if (!worked) {
      worked = true
      clearTimeout(late)
    }
    const asksNow = entry.state !== 'working'
    if (asksNow !== asks) {
      asks = asksNow
      onAsks(asks)
    }
  }
  const stop = subscribeAppStoreKeys(['agentStatusByPaneKey'], look)
  try {
    await Promise.all([begin().then(look), over.promise])
    return await over.promise
  } finally {
    stop()
    clearTimeout(late)
  }
}

function targetOf(worktreeId: string, paneKey: string) {
  return deriveNotesSendAgentTargets(
    useAppStore.getState(),
    worktreeId,
    getStructuredChatTabNames()
  ).find((target) => target.paneKey === paneKey)
}

/** Null where that chat is gone, so a new one does it. */
async function askOpenHelper(
  worktreeId: string,
  paneKey: string,
  prompt: string,
  tell: Tell
): Promise<string | null> {
  const found = targetOf(worktreeId, paneKey)
  if (!found) {
    return null
  }
  const free = (): boolean | null => {
    const state = statusOf(paneKey)?.state ?? 'done'
    tell.asks(state === 'blocked' || state === 'waiting')
    return state === 'done' ? true : null
  }
  await once(free)
  tell.helper({ paneKey, kind: formatAgentTypeLabel(found.agentType) })
  return throughTurn(
    paneKey,
    statusOf(paneKey)?.turnEndedAt,
    async () => {
      const { status, code } = await sendMessageToAgent({
        worktreeId,
        target: found.messageTarget,
        prompt
      })
      if (status !== 'sent' && status !== 'unconfirmed') {
        throw new Error(activeAgentNotesSendFailureMessage(status, { explicitTarget: true, code }))
      }
    },
    tell.asks
  )
}

async function askNewHelper(worktreeId: string, prompt: string, tell: Tell): Promise<string> {
  const agent = await resolveDefaultAgentForWorktreeNewTab(useAppStore.getState, worktreeId)
  if (!agent) {
    throw new Error(
      translate(
        'unfold.pointing.noAgent',
        'There is no agent on this computer yet. Add one in Settings, under Agents.'
      )
    )
  }
  const known = new Set(useAppStore.getState().agentStatusByPaneKey.keys())
  const launch = launchAgentInNewTabWithOutcome(
    {
      requestId: createNonSecureContextUuid(),
      agent,
      worktreeId,
      prompt,
      promptDelivery: 'submit-after-ready',
      promptKeptByCaller: true,
      launchSource: 'notes_send',
      activate: false,
      opensChatBehind: true
    },
    false
  )
  if (launch && 'refused' in launch && launch.recovery) {
    throw new Error(launch.recovery)
  }
  const settled = await settleAgentTabLaunch(launch)
  if (settled.kind === 'failed' || settled.kind === 'cancelled') {
    throw notStarted()
  }
  const inTerminal = (): string | null => {
    const { agentStatusByPaneKey, tabsByWorktree } = useAppStore.getState()
    const tabs = tabsByWorktree[worktreeId] ?? []
    return (
      [...agentStatusByPaneKey.keys()].find(
        (key) => !known.has(key) && tabs.some(({ id }) => key.startsWith(`${id}:`))
      ) ?? null
    )
  }
  const paneKey =
    settled.kind === 'terminal'
      ? await within(once(inTerminal), STARTS_WITHIN_MS, notStarted)
      : chatPaneKey(settled.sessionId)
  chooseHelper(worktreeId, paneKey)
  tell.helper({ paneKey, kind: formatAgentTypeLabel(agent) })
  return throughTurn(paneKey, undefined, () => Promise.resolve(), tell.asks)
}

/** Has an agent of the workspace do something, and gives its last words once it is done. */
export async function askHelper(
  worktreeId: string,
  paneKey: string,
  prompt: string,
  tell: Tell
): Promise<string> {
  const said = paneKey ? await askOpenHelper(worktreeId, paneKey, prompt, tell) : null
  return said ?? askNewHelper(worktreeId, prompt, tell)
}
