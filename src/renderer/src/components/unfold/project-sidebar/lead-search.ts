import type { AgentSessionHistoryResult } from '#shared/agent-session/agent-session-wire'
import { getWorktreeExecutionHostId } from '#shared/execution-host/execution-host'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import type { AgentJournalCursor } from '#shared/agent-session/journal/agent-session-journal-identity'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { useTranslate } from '@/i18n/use-translate'
import type { ThreadLine } from './project-rows'
import { extract } from './use-consultation'

export function bestPassage(terms: string[], text: string) {
  const lower = text.toLowerCase()
  const hits = terms.map((term) => lower.lastIndexOf(term)).filter((index) => index >= 0)
  const end = hits.length ? Math.min(text.length, Math.max(...hits) + 480) : text.length
  const passage = text.slice(Math.max(0, end - 800), end)
  const normalized = passage.toLowerCase()
  return { score: terms.filter((term) => normalized.includes(term)).length, text: passage }
}

export async function searchProject(
  chats: ThreadLine[],
  question: string,
  t: ReturnType<typeof useTranslate>,
  current: () => boolean
) {
  const terms = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}_-]{3,}/gu))]
    .filter(
      (word) =>
        ![
          'the',
          'and',
          'for',
          'what',
          'how',
          'was',
          'een',
          'van',
          'het',
          'wat',
          'hoe',
          'met',
          'voor',
          'zijn',
          'over',
          'dit',
          'dat',
          'welke'
        ].includes(word)
    )
    .slice(0, 24)
  const matches = new Map<string, ReturnType<typeof bestPassage>>()
  const searched = new Set<string>()
  let next = 0
  const partial = new Set<string>()
  async function worker() {
    while (current() && next < chats.length) {
      const line = chats[next++]
      const { thread } = line
      const source = extract(line, t)
      let best = bestPassage(terms, source.text)
      const sessionId = thread.saved?.chat ?? chatPaneKeySessionId(thread.paneKey)
      const host =
        thread.saved?.host ?? getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined)
      const target = structuredAgentSessionTargetForHost(host)
      if (sessionId && target && terms.length) {
        let cursor: AgentJournalCursor | undefined
        try {
          while (current() && best.score < terms.length) {
            const result: AgentSessionHistoryResult = await callStructuredAgentSession(
              target,
              'agentSession.history',
              cursor
                ? { sessionId, direction: 'before', cursor, limit: 100 }
                : { sessionId, direction: 'tail', limit: 100 }
            )
            if (!result.ok || result.page.sessionId !== sessionId) {
              partial.add(line.key)
              break
            }
            searched.add(line.key)
            for (const { body } of result.page.items.toReversed()) {
              if (body.kind !== 'message' || (body.role !== 'assistant' && body.role !== 'user')) {
                continue
              }
              const hit = bestPassage(
                terms,
                body.blocks
                  .flatMap((block) => (block.type === 'text' ? [block.text] : []))
                  .join('\n')
              )
              if (hit.score > best.score) {
                best = hit
              }
            }
            const oldest = result.page.window.oldest
            if (!result.page.hasOlder) {
              break
            }
            if (!oldest || (cursor && oldest.sequence >= cursor.sequence)) {
              partial.add(line.key)
              break
            }
            cursor = oldest
          }
        } catch {
          partial.add(line.key)
        }
      } else if (terms.length) {
        partial.add(line.key)
      }
      matches.set(line.key, {
        score: best.score + bestPassage(terms, source.title).score * 2,
        text: best.text
      })
    }
  }
  await Promise.all([worker(), worker()])
  return { matches, partial, searched }
}
