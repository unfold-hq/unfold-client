import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { Reading, Turn } from './lead-book'
import type { Chat } from './LeadDialogue'
import { ask } from './use-consultation'

export function LeadReadings({ chat, turn }: { chat: Chat; turn: Turn }) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [busy, working] = useState(false)
  const [error, warn] = useState('')
  const [follow, change] = useState({ a: '', b: '' })
  const inputs = turn.read ?? []
  const branches = turn.branches ?? { a: [], b: [] }
  const past = (items: Reading[]) =>
    items.slice(-3).flatMap((r) => [r.question.slice(0, 1200), r.answer.slice(0, 1200)])
  async function run(lane: 'a' | 'b') {
    const items = branches[lane]
    const question = items.length ? follow[lane].trim() : turn.question
    if (busy || !question) {
      return
    }
    working(true)
    warn('')
    const history = past(items)
    const agent = items[0]?.agent ?? chat.agent
    const result = await ask({
      kind: 'guide',
      agent,
      question,
      history,
      folders: [],
      chats: inputs.map((c) => ({
        title: c.title,
        text: c.text ?? '',
        state: 'reference',
        canRename: false,
        folder: ''
      }))
    }).catch(() => null)
    if (result?.kind === 'guide') {
      chat.appendReading(turn, lane, {
        question,
        agent,
        history,
        at: Date.now(),
        answer: result.answer,
        facts: result.facts,
        sources: result.sources
      })
      change((old) => ({ ...old, [lane]: '' }))
    } else {
      warn(t('unfold.coordination.retry', 'No independent result. Check the provider.'))
    }
    working(false)
  }
  return (
    <details open={!!(branches.a.length || branches.b.length)} className="space-y-3">
      <summary className="cursor-pointer font-medium">
        {t('unfold.readings.compare', 'Compare two independent chats')} · {branches.a.length} /{' '}
        {branches.b.length}
      </summary>
      <p className="text-xs text-muted-foreground">
        {t(
          'unfold.readings.scope',
          'Each starts with the same question and frozen sources. Follow-ups include only the last three exchanges on that side. Each request may incur charges.'
        )}
      </p>
      <details>
        <summary className="cursor-pointer">
          {t('unfold.readings.shared', 'Identical starting inputs')} · {inputs.length}
        </summary>
        <p>{turn.question}</p>
        {inputs.map((c) => (
          <p key={c.key} className="my-2 whitespace-pre-wrap">
            {c.title} ·{' '}
            {c.revision ? `v${c.revision}` : c.at && new Date(c.at).toLocaleString(locale)}
            <br />
            {c.text}
          </p>
        ))}
      </details>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
        {(['a', 'b'] as const).map((lane) => {
          const items = branches[lane]
          const label = lane.toUpperCase()
          return (
            <section key={lane} className="space-y-2 rounded-lg border p-3">
              <h3 className="font-semibold">{label}</h3>
              {items.map((item) => (
                <div key={item.at} className="space-y-2 border-t pt-2">
                  <p className="text-xs">
                    {item.agent} · {new Date(item.at).toLocaleString(locale)}
                  </p>
                  <b>{item.question}</b>
                  <p className="whitespace-pre-wrap">{item.answer}</p>
                  {!!item.sources.length && (
                    <p className="text-xs">
                      {t('unfold.coordination.sources', 'Sources cited')} ·{' '}
                      {item.sources.map((i) => inputs[i]?.title).join(', ')}
                    </p>
                  )}
                  {item.facts.map((f) => (
                    <details key={JSON.stringify(f)}>
                      <summary className="cursor-pointer">{f.statement}</summary>
                      {inputs[f.index]?.title}
                      <blockquote>{f.quote}</blockquote>
                    </details>
                  ))}
                  <details>
                    <summary className="cursor-pointer text-xs">
                      {t('unfold.readings.past', 'Prior messages included')} · {item.history.length}
                    </summary>
                    <p className="whitespace-pre-wrap">{item.history.join('\n\n')}</p>
                  </details>
                </div>
              ))}
              {!!items.length && (
                <>
                  <Textarea
                    placeholder={t('unfold.readings.follow', 'Follow up in {{lane}}', {
                      lane: label
                    })}
                    aria-label={t('unfold.readings.follow', 'Follow up in {{lane}}', {
                      lane: label
                    })}
                    maxLength={2000}
                    value={follow[lane]}
                    disabled={busy}
                    onChange={(e) => change({ ...follow, [lane]: e.target.value })}
                  />
                  <details>
                    <summary className="cursor-pointer text-xs">
                      {t('unfold.readings.next', 'Messages for the next question')} ·{' '}
                      {past(items).length}
                    </summary>
                    <p className="whitespace-pre-wrap">{past(items).join('\n\n')}</p>
                  </details>
                </>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !!chat.pending || (!!items.length && !follow[lane].trim())}
                onClick={() => void run(lane)}
              >
                {t('unfold.readings.ask', 'Ask {{agent}} in {{lane}}', {
                  agent: items[0]?.agent ?? chat.agent,
                  lane: label
                })}
              </Button>
            </section>
          )
        })}
      </div>
      {busy && <p role="status">{t('unfold.coordination.comparing', 'Comparing')}</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
