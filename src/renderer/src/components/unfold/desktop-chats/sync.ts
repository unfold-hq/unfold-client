import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { AgentSessionHistoryPage } from '#shared/agent-session/agent-session-wire'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { readAgentJournalTurn } from '#shared/agent-session/lifecycle/records/agent-session-turn-record'
import { getWorktreeExecutionHostId } from '#shared/execution-host/execution-host'
import { openSession } from '../open-session'
import { agentJournalSubmissionKey } from '#shared/agent-session/journal/agent-session-journal-item-key'
import { useEffect } from 'react'
import { structuredAgentSessionSendBody } from '#shared/agent-session/requests/structured-agent-session-send-mutation'
import { useUnifiedThreads } from '@/components/sidebar/threads/unified/unified-threads-store'
import { describe } from '@/components/sidebar/threads/thread-record'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { attemptStructuredAgentSessionSend } from '@/lib/agent-session/messaging/structured-agent-session-send-attempt'
import { useAppStore } from '@/store'
import { ticketOfSession } from '../session-tickets'
import {
  analytics,
  bindings,
  conversation,
  matches,
  opaque,
  request,
  status,
  type Binding,
  type Conversation,
  type Status
} from './connection'

export function mask(text: string) {
  return text
    .replace(/:\/\/[^\s/@]+@/g, '://[redacted]@')
    .replace(/\b(?:Bearer|Basic)\s+\S+|\b(?:sk-|gh[pousr]_|github_pat_|vle_)[\w-]+/gi, '[redacted]')
    .replace(/\b(password|secret|api[_-]?key|token)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(
      /-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/g,
      '[redacted]'
    )
}

function next(chat: Conversation) {
  return chat.messages.find((m) =>
    ['waiting', 'running', 'accepted', 'uncertain', 'blocked'].includes(m.state)
  )
}
async function managed(link: Binding, row: Status['chats'][number], alive: () => boolean) {
  const chat = conversation.parse(await request(link, 'pending', { session: row.session }))
  const pending = next(chat)
  if (pending?.state === 'waiting' && alive()) {
    await request(link, 'accept', {
      session: row.session,
      message: pending.id,
      revision: chat.revision,
      ready: true
    })
  }
}
async function snapshot(page: AgentSessionHistoryPage, agent: string, reported?: string) {
  let budget = 180000
  const entries = []
  const turns = []
  let truncated = page.hasOlder
  for (const item of page.items.toReversed()) {
    const { body } = item
    const turn = readAgentJournalTurn(body)
    if (turn) {
      const used = turn.contextUsage?.used
      const model =
        used?.kind === 'report'
          ? used.model
          : page.latestTurn?.itemId === item.itemId
            ? reported
            : undefined
      turns.unshift({
        id: await opaque(item.itemId),
        at: item.observedAt,
        revision: item.revision + 1,
        provider: agent,
        model: model && /^[a-zA-Z0-9_:@./-]{1,128}$/.test(model) ? model : undefined,
        failed: turn.outcome === 'failure',
        duration:
          turn.durationMs ??
          (turn.completedAt && turn.startedAt ? turn.completedAt - turn.startedAt : undefined),
        input: used?.kind === 'estimate' ? used.usage.inputTokens : undefined,
        output: used?.kind === 'estimate' ? used.usage.outputTokens : undefined
      })
      continue
    }
    if (
      body.kind !== 'message' ||
      body.from ||
      body.command ||
      !['assistant', 'user'].includes(body.role)
    ) {
      continue
    }
    const plain = mask(
      body.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n')
    ).trim()
    if (!plain) {
      continue
    }
    const text = plain.slice(0, 12000)
    budget -= new TextEncoder().encode(JSON.stringify(text)).length
    if (budget < 0) {
      truncated = true
      break
    }
    truncated ||= !!item.shortened || text.length !== plain.length
    entries.unshift({
      id: await opaque(item.itemId),
      at: item.observedAt,
      revision: item.revision + 1,
      kind: body.role === 'user' ? 'prompt' : 'reply',
      partial: body.state === 'running',
      text
    })
  }
  return { entries, turns, truncated }
}

function unavailable(page: AgentSessionHistoryPage) {
  return Boolean(
    page.working !== false ||
    !page.actionablePromptIds ||
    page.queuedMessages === undefined ||
    page.queuePause === undefined ||
    page.latestTurn?.turn.state === 'interrupted' ||
    page.latestTurn?.turn.state === 'unverifiable' ||
    page.queuePause ||
    page.queuedMessages?.length ||
    page.actionablePromptIds?.length
  )
}

async function deliver(
  link: Binding,
  session: string,
  sessionId: string,
  page: AgentSessionHistoryPage,
  target: RuntimeClientTarget,
  revision: number,
  pending: Conversation['messages'][number],
  alive: () => boolean
) {
  const identity = { session, message: pending.id }
  const receipt = (state: string) => request(link, 'receipt', { ...identity, state })
  if (pending.state !== 'waiting') {
    const answer = page.submissions.find((s) => s.clientMessageId === pending.id)
    if (answer?.dispatchState === 'rejected') {
      await receipt('failed')
    } else if (answer?.dispatchState === 'accepted' && page.working === false) {
      const outcome = page.latestTurn?.turn.outcome
      const same =
        page.latestTurn?.turn.userItemId === agentJournalSubmissionKey(answer.clientMessageId) ||
        (answer.answeredInTurn && answer.answeredInTurn.turnItemId === page.latestTurn?.itemId)
      await receipt(
        answer.notAnswered
          ? 'failed'
          : !same || !outcome
            ? 'uncertain'
            : outcome === 'success'
              ? 'complete'
              : 'failed'
      )
    } else if (!answer && pending.state === 'accepted') {
      const check = await callStructuredAgentSession(target, 'agentSession.sendRecorded', {
        sessionId,
        clientMessageId: pending.id
      })
      if (!check.recorded) {
        await receipt('uncertain')
      }
    }
    return
  }
  if (unavailable(page)) {
    if (page.working === false && !page.queuedMessages?.length && alive()) {
      await request(link, 'accept', { ...identity, revision, ready: false })
    }
    return
  }
  const accepted = conversation.parse(
    await request(link, 'accept', { ...identity, revision, ready: true })
  )
  if (next(accepted)?.state !== 'accepted' || !alive()) {
    return
  }
  const sent = await attemptStructuredAgentSessionSend({
    target,
    entry: {
      clientMessageId: pending.id,
      sessionId,
      body: structuredAgentSessionSendBody(pending.text, []),
      previewUris: [],
      queuedAt: Date.now(),
      phase: 'sending',
      issued: false
    },
    abandoned: () => !alive(),
    beforeIssue: () => undefined,
    reconcile: () => undefined
  })
  await receipt(
    sent?.kind === 'answered' && sent.evidence.kind === 'recorded'
      ? 'running'
      : sent?.kind === 'not-sent'
        ? 'failed'
        : 'uncertain'
  )
}

async function deliverManaged(current: Status, link: Binding, alive: () => boolean) {
  for (const row of current.chats) {
    if (!alive()) {
      return
    }
    if (row.model && row.pending === 'waiting') {
      await managed(link, row, alive).catch(() => undefined)
    }
  }
}

const last = new Map<string, string>()
export async function syncWorkspace(link: Binding, alive: () => boolean) {
  const allowed = await analytics()
  const current = status.parse(await request(link, 'status', { analytics: allowed }))
  if (!matches(link, current) || !alive()) {
    return
  }
  await deliverManaged(current, link, alive)
  const { threads, closed } = useUnifiedThreads.getState()
  const seen = new Set<string>()
  for (const thread of [...threads, ...closed]) {
    const saved = thread.saved ?? describe(thread, undefined)
    if (!saved?.chat || saved.workspace !== link.worktree || saved.host !== link.host || !alive()) {
      continue
    }
    const sessionId = saved.chat
    const target = structuredAgentSessionTargetForHost(saved.host)
    if (!target) {
      continue
    }
    const session = await opaque(JSON.stringify([saved.host, sessionId]))
    if (seen.has(session)) {
      continue
    }
    seen.add(session)
    try {
      const row = current.chats.find((r) => r.session === session)
      if (row?.requested && alive()) {
        const claim = await request(link, 'opened', { session })
        if (claim.opened && alive()) {
          await openSession({ sessionId, workspaceId: saved.workspace, agent: saved.agent }, target)
        }
      }
      const result = await callStructuredAgentSession(target, 'agentSession.history', {
        sessionId,
        direction: 'tail',
        limit: 200
      })
      if (!result.ok || result.page.sessionId !== sessionId || !alive()) {
        continue
      }
      const { page } = result
      const { entries, turns, truncated } = await snapshot(
        page,
        saved.agent,
        result.providerSession?.model
      )
      const ticket = ticketOfSession(
        useAppStore.getState().settings?.sessionTickets,
        [saved.key, thread.paneKey],
        link.worktree
      )
      const workItem = ticket?.workItemId?.match(/^[0-9]+$/)?.[0]
      const alias = result.providerSession?.id
      const data = {
        session,
        entries,
        turns,
        snapshot: true,
        truncated,
        analytics: allowed,
        agent: saved.agent,
        workItem: workItem ?? null,
        alias: alias && /^[a-zA-Z0-9_-]{8,128}$/.test(alias) ? alias : undefined
      }
      const fingerprint = await opaque(
        JSON.stringify([data, workItem ? Math.floor(Date.now() / 300000) : 0])
      )
      const key = link.generation + session
      if (row && !row.pending && last.get(key) === fingerprint) {
        continue
      }
      if (!alive()) {
        return
      }
      const chat = conversation.parse(
        await request(link, 'sync', { ...data, sequence: (row?.sequence ?? 0) + 1 })
      )
      last.set(key, fingerprint)
      const pending = next(chat)
      if (!pending || !alive() || pending.state === 'blocked') {
        continue
      }
      await deliver(link, session, sessionId, page, target, chat.revision, pending, alive)
    } catch {
      continue
    }
  }
}

function watchBindings(profile: string | null | undefined) {
  let stopped = false
  let timer: ReturnType<typeof setTimeout>
  let scheduled = false
  const poll = async () => {
    scheduled = false
    try {
      for (const link of bindings()) {
        if (link.profile !== (profile ?? '')) {
          continue
        }
        const alive = () =>
          !stopped &&
          (useAppStore.getState().activeOrcaProfileId ?? '') === link.profile &&
          bindings().some((b) => b.generation === link.generation)
        const state = useAppStore.getState()
        const folder = Object.values(selectWorktreesByRepo(state))
          .flat()
          .find((w) => w.id === link.worktree && (w.instanceId ?? '') === link.instance)
        const repo = state.repos.find((r) => r.id === folder?.repoId)
        if (folder && repo && getWorktreeExecutionHostId(folder, repo) === link.host && alive()) {
          await syncWorkspace(link, alive).catch(() => undefined)
        }
      }
    } finally {
      if (!stopped) {
        scheduled = true
        timer = setTimeout(() => void poll(), 8000)
      }
    }
  }
  const refresh = () => {
    if (!scheduled || stopped) {
      return
    }
    scheduled = false
    clearTimeout(timer)
    timer = setTimeout(() => void poll(), 500)
  }
  const unsubscribe = useUnifiedThreads.subscribe(refresh)
  void poll()
  return () => {
    unsubscribe()
    stopped = true
    clearTimeout(timer)
  }
}

export function useDesktopChatSync(profile: string | null | undefined) {
  useEffect(() => watchBindings(profile), [profile])
}
