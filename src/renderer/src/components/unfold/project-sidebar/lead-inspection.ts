import type { Translate } from '@/i18n/use-translate'
import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '#shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { AgentSessionHistoryResult } from '#shared/agent-session/agent-session-wire'
import type { AgentJournalCursor } from '#shared/agent-session/journal/agent-session-journal-identity'
import { destination, transport } from './lead-session-info'
import type { ThreadLine } from './project-rows'
import { receipt, type Job, type Access } from './lead-book'
import { accessChanges, missingLines, missingTools, requiredTools } from './lead-admission'

function modes(line: ThreadLine, t: Translate) {
  const options = transport(line, t)?.access?.optionSnapshot ?? []
  return options
    .flatMap((o) =>
      (o.id === AGENT_CHAT_PERMISSION_MODE_OPTION_ID ||
        o.category === 'mode' ||
        o.category === 'model') &&
      o.kind.type === 'select' &&
      o.kind.currentValue
        ? [`${o.id}=${o.kind.currentValue}`]
        : []
    )
    .sort()
}

async function toolsFor(line: ThreadLine, t: Translate, row: Job) {
  const { session: sessionId, host } = destination(line, t)
  const target = structuredAgentSessionTargetForHost(host)
  if (!target || (!row.browser && !requiredTools(row).length)) {
    return []
  }
  const result = await callStructuredAgentSession(target, 'agentSession.mcp', {
    sessionId,
    operation: { action: 'status' }
  })
  if (result.status !== 'ok') {
    return []
  }
  return result.servers.flatMap((s) =>
    s.status === 'connected' && !s.orcaChange
      ? (s.toolNames ?? []).flatMap((name) => [name, `${s.name}.${name}`])
      : []
  )
}
export async function inspect(line: ThreadLine, t: Translate, row: Job) {
  const { session: sessionId, host } = destination(line, t)
  const target = structuredAgentSessionTargetForHost(host)
  const folder = line.thread.worktree.path
  if (!target || !sessionId || !transport(line, t)) {
    return
  }
  const tools = await toolsFor(line, t, row)
  const result = await callStructuredAgentSession(target, 'agentSession.history', {
    sessionId,
    direction: 'tail',
    limit: 1
  })
  if (!result.ok || result.page.sessionId !== sessionId || !result.page.epoch) {
    return
  }
  const page = result.page
  const missing = missingTools(row, tools)
  if (row.folder?.trim() && folder !== row.folder.trim()) {
    missing.push(row.folder)
  }
  const access: Access = {
    folder,
    modes: modes(line, t),
    tools: [
      ...requiredTools(row),
      ...(row.browser
        ? tools
            .filter((n) =>
              /(?:^|[.:_-])(?:browser_navigate|playwright_navigate|navigate_page)$/iu.test(n)
            )
            .slice(0, 1)
        : [])
    ],
    epoch: page.epoch
  }
  return {
    access,
    missing,
    busy: !!(page.working || page.actionablePromptIds?.length || page.queuedMessages?.length)
  }
}

export async function readBack(line: ThreadLine, t: Translate, row: Job) {
  const { session: sessionId, host } = destination(line, t)
  const target = structuredAgentSessionTargetForHost(host)
  if (!target || !sessionId) {
    return
  }
  const marker = `[Project lead ${row.id}]`
  const lines: { by: string; text: string }[] = []
  let cursor: AgentJournalCursor | undefined
  let epoch: string | undefined
  let busy = false
  for (;;) {
    const result: AgentSessionHistoryResult = await callStructuredAgentSession(
      target,
      'agentSession.history',
      cursor
        ? { sessionId, direction: 'before', cursor, limit: 100 }
        : { sessionId, direction: 'tail', limit: 100 }
    )
    if (
      !result.ok ||
      result.page.sessionId !== sessionId ||
      (epoch && epoch !== result.page.epoch)
    ) {
      return
    }
    const page = result.page
    epoch = page.epoch
    busy = busy || !!page.working
    for (const item of page.items.toReversed()) {
      const { body } = item
      if (body.kind !== 'message' || (body.role !== 'assistant' && body.role !== 'user')) {
        continue
      }
      const text = body.blocks
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('\n\n')
        .trim()
      if (body.role === 'user' && text.startsWith(marker)) {
        const submission = page.submissions.find(
          (s) => s.providerItemId === item.itemId || s.submittedSequence === item.sequence
        )
        if (submission && (submission.dispatchState !== 'accepted' || submission.notAnswered)) {
          return
        }
        const errors = missingLines(row, text)
        const machine = await inspect(line, t, row)
        if (!machine || machine.access.epoch !== page.epoch) {
          return
        }
        const mismatch = [
          ...errors,
          ...machine.missing,
          ...(row.access ? accessChanges(row.access, machine.access) : [])
        ]
        const proof = receipt(row, [{ by: 'user', text }, ...lines.toReversed()])
        const working = busy || machine.busy || transport(line, t)?.working
        return {
          mismatch,
          reply: working || mismatch.length ? undefined : proof?.reply.slice(0, 2000),
          receiptAt: item.observedAt
        }
      }
      if (body.role === 'user') {
        lines.length = 0
      } else if (text && !item.shortened && body.state !== 'running') {
        lines.push({ by: 'agent', text })
      }
    }
    const oldest = page.window.oldest
    if (!page.hasOlder || !oldest || (cursor && oldest.sequence >= cursor.sequence)) {
      return
    }
    cursor = oldest
  }
}
