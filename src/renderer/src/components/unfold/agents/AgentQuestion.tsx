import { useTranslate } from '@/i18n/use-translate'
import type { WorkLook, WorkQuestion } from '#shared/unfold/unfold-contract'
import { useAgentWords, writeToAgent } from './agent-words'

export function AgentQuestion({
  look,
  question
}: {
  look: WorkLook
  question: WorkQuestion
}): React.JSX.Element {
  const t = useTranslate()
  const { busy, drafts } = useAgentWords(look.id)
  return (
    <section
      aria-label={t('unfold.agents.question', 'Question of the agent')}
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 text-sm"
    >
      <p className="font-medium wrap-anywhere text-foreground">{question.text}</p>
      {question.options.map(({ answer, consequence, advised }) => (
        <button
          key={answer}
          type="button"
          disabled={busy}
          aria-pressed={drafts.get(question.id) === answer}
          onClick={() => writeToAgent(look.id, answer, question.id)}
          className="flex w-full min-w-0 cursor-pointer flex-col rounded-lg border border-border px-3 py-2 text-left outline-none hover:bg-accent aria-pressed:border-ring aria-pressed:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50"
        >
          <span className="flex w-full items-baseline gap-2">
            <span className="min-w-0 flex-1 wrap-anywhere text-foreground">{answer}</span>
            {advised ? (
              <span className="shrink-0 text-2xs text-muted-foreground">
                {t('unfold.agents.advised', 'Its advice')}
              </span>
            ) : null}
          </span>
          {consequence ? (
            <span className="text-xs wrap-anywhere text-muted-foreground">{consequence}</span>
          ) : null}
        </button>
      ))}
    </section>
  )
}
