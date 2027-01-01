import type { Translate } from '@/i18n/use-translate'
import { getWorktreeExecutionHostId } from '#shared/execution-host/execution-host'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { activityThreadStatusId } from '../../activity/threads/activity-thread-presentation'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { ticketOfSession } from '../session-tickets'
import { sessionKeysOf, type ThreadLine } from './project-rows'
import { useUnifiedThreads } from '../../sidebar/threads/unified/unified-threads-store'
import { useAppStore } from '@/store'
import { readOpenChat } from '../ticket-sheet/open-chats'
import type { Destination } from './lead-book'

export function leadStatus({ thread }: ThreadLine) {
  if (thread.waitingWorkers?.length) {
    return 'waiting'
  }
  if (!thread.currentAgentState && !thread.paneEntry && !thread.latestEvent) {
    return 'unverifiable'
  }
  return activityThreadStatusId(thread)
}
export function activityOf(line: ThreadLine) {
  const { thread, key } = line
  return { key, at: thread.latestTimestamp, status: leadStatus(line) }
}
export function destination(line: ThreadLine, t: Translate): Destination {
  const { thread, key } = line
  const host =
    thread.saved?.host ?? getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined)
  const session = thread.saved ? '' : (chatPaneKeySessionId(thread.paneKey) ?? '')
  return {
    key,
    host,
    session,
    workspace: thread.worktree.id,
    agent: thread.agentType,
    label: threadRowTitle(thread, undefined, t)
  }
}
export function placeOf(line: ThreadLine, t: Translate) {
  const { thread } = line
  const target = destination(line, t)
  const keys = sessionKeysOf(thread, useUnifiedThreads.getState().records)
  const ticket = ticketOfSession(
    useAppStore.getState().settings?.sessionTickets,
    keys,
    target.workspace
  )
  return [
    ticket?.identifier,
    ticket?.title,
    thread.worktree.displayName,
    thread.worktree.branch,
    target.host,
    target.agent
  ]
    .filter(Boolean)
    .join(' · ')
}
export function transport(line: ThreadLine, t: Translate) {
  const target = destination(line, t)
  if (!target.session || !structuredAgentSessionTargetForHost(target.host)) {
    return
  }
  return readOpenChat(target.session, target.workspace)
}
export function available(line: ThreadLine, t: Translate) {
  const chat = transport(line, t)
  const { thread } = line
  return (
    !!chat &&
    !chat.working &&
    !thread.worktree.isArchived &&
    !thread.currentAgentState &&
    !thread.waitingWorkers?.length &&
    !thread.currentAgentEntry?.pendingPromptIds?.length
  )
}
