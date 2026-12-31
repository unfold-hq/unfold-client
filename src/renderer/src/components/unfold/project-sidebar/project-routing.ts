import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import type { LeadAgent } from '#shared/unfold/project-consultation'
import { translate as t } from '@/i18n/i18n'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { ask, extract } from './use-consultation'
import type { SidebarProject, ThreadLine } from './project-rows'

let projects: readonly SidebarProject[] = []
const enabled = new Map<string, LeadAgent>()
const pending = new Set<string>()

export function listRoutingProjects(rows: readonly SidebarProject[]) {
  projects = rows
  return () => {
    if (projects === rows) {
      projects = []
    }
  }
}

export function resetRouting() {
  enabled.clear()
}

export function routingAgent(key: string) {
  return enabled.get(key)
}

export function changeRouting(key: string, agent?: LeadAgent) {
  if (agent) {
    enabled.set(key, agent)
  } else {
    enabled.delete(key)
  }
}

function session({ thread }: ThreadLine) {
  return !thread.saved && !thread.plainTerminal ? chatPaneKeySessionId(thread.paneKey) : undefined
}

export function routingProject(sessionId: string, worktreeId?: string) {
  if (!enabled.size) {
    return undefined
  }
  return projects.find(
    (row) =>
      enabled.has(row.key) &&
      row.threads.some(
        (line) => session(line) === sessionId && line.thread.worktree.id === worktreeId
      )
  )?.key
}

export async function routeMessage(
  key: string,
  question: string,
  current: () => boolean,
  origin?: string
) {
  const agent = enabled.get(key)
  const project = projects.find((row) => row.key === key)
  const problem = {
    error: t(
      'unfold.guide.routingFailed',
      'Could not verify the destination. Check the draft or turn off routing.'
    )
  }
  if (!agent || !project || pending.has(key) || question.length > 2000) {
    return problem
  }
  pending.add(key)
  try {
    const rows = project.threads
      .filter((line) => session(line))
      .sort(
        (a, b) =>
          Number(session(b) === origin) - Number(session(a) === origin) ||
          b.thread.latestTimestamp - a.thread.latestTimestamp
      )
      .slice(0, 40)
    const source = origin ? rows.findIndex((line) => session(line) === origin) : null
    if (source === -1) {
      return problem
    }
    if (rows.length <= (origin ? 1 : 0)) {
      return null
    }
    const chats = rows.map((line) => {
      const { title, text } = extract(line, t)
      return { title, text: text.slice(-500) }
    })
    const result = await ask({ kind: 'route', agent, question, chats, source })
    const live = projects.find((row) => row.key === key)
    if (
      !live ||
      !current() ||
      enabled.get(key) !== agent ||
      (origin && !live.threads.some((line) => session(line) === origin))
    ) {
      return problem
    }
    if (result.kind === 'local') {
      return null
    }
    if (result.kind === 'clarify') {
      return {
        error: t(
          'unfold.guide.ambiguous',
          'Which chat should handle this? Name one chat or split the request.'
        )
      }
    }
    if (result.kind !== 'forward') {
      return problem
    }
    const line = rows[result.index]
    const sessionId = session(line)
    const worktreeId = line.thread.worktree.id
    if (
      !sessionId ||
      sessionId === origin ||
      !live.threads.some(
        (row) =>
          row.key === line.key &&
          session(row) === sessionId &&
          row.thread.worktree.id === worktreeId
      )
    ) {
      return problem
    }
    const receipt = await sendMessageToAgent({
      target: { kind: 'structured-session', sessionId },
      worktreeId,
      prompt: result.fragment
    }).catch(() => null)
    if (receipt?.status !== 'sent') {
      return {
        error: t(
          'unfold.lead.unknown',
          'Delivery uncertain. Check the original chat before trying again.'
        )
      }
    }
    const title = chats[result.index].title
    return {
      answer: `${t('unfold.guide.forwarded', 'Sent to {{title}}', { title })}\n${result.fragment}`,
      remaining: question.replace(result.fragment, '').trim(),
      sources: [{ key: line.key, title }]
    }
  } catch {
    return problem
  } finally {
    pending.delete(key)
  }
}
