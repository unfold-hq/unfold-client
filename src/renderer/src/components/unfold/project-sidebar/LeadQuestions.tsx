import { recomputeOn } from '@/lib/recompute-on'
import { useState, useSyncExternalStore } from 'react'
import { agentSessionPromptQuestions } from '#shared/agent-session/requests/prompts/agent-session-question-answer'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { onOpenChatsChanged } from '../ticket-sheet/open-chats'
import type { Chat } from './LeadDialogue'
import type { ThreadLine } from './project-rows'
import { destination, transport } from './lead-session-info'

function pending(line: ThreadLine, t: Translate) {
  const workers = line.thread.waitingWorkers ?? []
  return [line, ...workers.map((thread) => ({ ...line, thread }))]
    .flatMap((source) => {
      const owner = transport(source, t)
      const session = owner?.questions?.()
      if (!session || session.awaitingPromptAuthority || owner?.status !== 'ready') {
        return []
      }
      const d = destination(source, t)
      return session.prompts.map((item) => ({
        source,
        item,
        d,
        id: JSON.stringify([
          d.host,
          d.workspace,
          d.session,
          item.itemId,
          item.revision,
          item.observedAt
        ]),
        session
      }))
    })
    .sort((a, b) => b.item.observedAt - a.item.observedAt)
}

export function LeadQuestions({
  line,
  chat,
  visit
}: {
  line: ThreadLine
  chat?: Chat
  visit: (key: string, pane?: string) => void
}) {
  const t = useTranslate()
  const version = useSyncExternalStore(onOpenChatsChanged, () =>
    JSON.stringify(pending(line, t).map((x) => x.id))
  )
  const questions = recomputeOn([version], () => pending(line, t))
  const [sending, setSending] = useState(false)
  const [message, report] = useState('')
  function remember(id: string, value: string) {
    chat?.log.change((b) => {
      const answers = { ...b.answers }
      if (value) {
        answers[id] = value
      } else {
        delete answers[id]
      }
      return { ...b, answers }
    })
  }
  async function answer(id: string, text: string, option?: string) {
    if (sending) {
      return
    }
    const match = pending(line, t).find((q) => q.id === id)
    const body = match?.item.body
    const error = t(
      'unfold.questions.closed',
      'Question changed or unavailable. Check the source chat. Your draft is saved.'
    )
    const questions = body?.kind === 'question' ? agentSessionPromptQuestions(body) : []
    const question = questions[0]
    if (
      !match ||
      body?.kind !== 'question' ||
      questions.length !== 1 ||
      question.multiSelect ||
      (option ? !question.options.some((o) => o.id === option) : !question.freeTextQuestionId) ||
      body.resolution.state !== 'pending'
    ) {
      report(error)
      return
    }
    setSending(true)
    const result = await match.session
      .respond(match.item, {
        kind: 'answers',
        answers: [
          {
            questionId: question.id,
            optionIds: option ? [option] : [],
            other: option ? undefined : text
          }
        ]
      })
      .catch(() => null)
    setSending(false)
    if (result?.itemId === match.item.itemId && result.resolution.state === 'resolved') {
      remember(id, '')
      report(t('unfold.questions.resolved', 'Answer recorded.'))
    } else {
      report(error)
    }
  }
  return (
    <>
      {questions.slice(0, chat ? questions.length : 1).map(({ source, item, d, id }) => {
        const body = item.body
        const value = chat?.log.book.answers?.[id] ?? ''
        const fields = body.kind === 'question' ? agentSessionPromptQuestions(body) : []
        const field = fields.length === 1 && !fields[0].multiSelect ? fields[0] : undefined
        return (
          <section className="space-y-2 border-l pl-3" key={id}>
            <p className="text-xs text-muted-foreground">
              {t('unfold.questions.pending', 'Open request')} · {d.label} · {d.host} ·{' '}
              {t('unfold.library.version', 'Version {{number}}', { number: item.revision })}
            </p>
            <p className="whitespace-pre-wrap">
              {body.kind === 'question'
                ? agentSessionPromptQuestions(body)
                    .map((q) => q.question)
                    .join('\n')
                : body.title}
            </p>
            <Button size="sm" variant="link" onClick={() => visit(line.key, source.thread.paneKey)}>
              {t('unfold.questions.open', 'Review original request')}
            </Button>
            {chat && field && !field.options.some((o) => o.preview || o.intent) && (
              <div className="flex flex-wrap gap-2">
                {field.options.map((o) => (
                  <Button
                    key={o.id}
                    variant="outline"
                    size="sm"
                    className="h-auto whitespace-normal"
                    disabled={sending}
                    onClick={() => void answer(id, '', o.id)}
                  >
                    {o.label}
                    {o.description && <> · {o.description}</>}
                  </Button>
                ))}
              </div>
            )}
            {chat && field?.freeTextQuestionId && (
              <>
                <Textarea
                  aria-label={t('unfold.questions.draft', 'Answer this question')}
                  maxLength={2000}
                  value={value}
                  disabled={sending}
                  onChange={(e) => remember(id, e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={!value.trim() || sending}
                  onClick={() => void answer(id, value)}
                >
                  {t('unfold.questions.answer', 'Send answer to {{name}}', { name: d.label })}
                </Button>
              </>
            )}
          </section>
        )
      })}
      {message && <p role="status">{message}</p>}
    </>
  )
}

export function SavedAnswers({ chat }: { chat: Chat }) {
  const t = useTranslate()
  const entries = Object.entries(chat.log.book.answers ?? {})
  if (!entries.length) {
    return null
  }
  return (
    <details>
      <summary className="cursor-pointer">
        {t('unfold.questions.saved', 'Local answer drafts, including expired questions')} ·{' '}
        {entries.length}
      </summary>
      {entries.map(([key, value]) => (
        <div key={key} className="border-t py-2">
          <p className="whitespace-pre-wrap">{value}</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              chat.log.change((b) => {
                const answers = { ...b.answers }
                delete answers[key]
                return { ...b, answers }
              })
            }
          >
            {t('unfold.guide.dismiss', 'Discard')}
          </Button>
        </div>
      ))}
    </details>
  )
}
