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
import { job, type Destination } from './lead-book'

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
  const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
  const state = leadStatus(line)
  const history = (entry?.stateHistory ?? []).map((h) => ({
    at: h.observedAt ?? h.startedAt,
    status: h.interrupted ? ('interrupted' as const) : h.state
  }))
  const stamp =
    entry?.stateObservedAt ??
    entry?.stateStartedAt ??
    thread.latestEvent?.observedAt ??
    thread.latestTimestamp
  const records = [...history, { at: stamp, status: state }]
  const events = records.map((record) => JSON.stringify([record.at, record.status]))
  return { key, at: thread.latestTimestamp, status: state, events, records }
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
export function ticketFor(line: ThreadLine, t: Translate) {
  const { thread } = line
  const target = destination(line, t)
  const keys = sessionKeysOf(thread, useUnifiedThreads.getState().records)
  return ticketOfSession(useAppStore.getState().settings?.sessionTickets, keys, target.workspace)
}
export function placeOf(line: ThreadLine, t: Translate) {
  const { thread } = line
  const target = destination(line, t)
  const ticket = ticketFor(line, t)
  return [
    ticket?.identifier ?? ticket?.workItemId,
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
    chat.status === 'ready' &&
    !chat.questions?.().prompts.length &&
    !chat.working &&
    !thread.worktree.isArchived &&
    !thread.currentAgentState &&
    !thread.waitingWorkers?.length &&
    !thread.currentAgentEntry?.pendingPromptIds?.length
  )
}

export function matchTicket(part: string, chats: ThreadLine[], t: Translate) {
  const label = part.toLowerCase()
  const options = chats.map((line) => ({ line, ticket: ticketFor(line, t) }))
  const tokens = label.match(/[\p{L}\d_#-]+/gu) ?? []
  const exact = options.filter(
    ({ ticket }) =>
      ticket &&
      [ticket.identifier, ticket.workItemId].some(
        (id) =>
          id && tokens.some((word) => word === id.toLowerCase() || word === `#${id.toLowerCase()}`)
      )
  )
  if (exact.length) {
    return exact.length === 1
      ? job(
          part,
          destination(exact[0].line, t),
          t('unfold.routes.ticket', 'Same Work Item · {{place}}', {
            place: placeOf(exact[0].line, t)
          })
        )
      : job(
          part,
          'here',
          t('unfold.routes.ties', 'Several chats match this Work Item. Choose one.')
        )
  }
  return undefined
}
