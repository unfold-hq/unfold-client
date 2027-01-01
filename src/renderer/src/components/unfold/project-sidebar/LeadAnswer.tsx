import { useIntlLocale } from '@/i18n/use-translate'
import { useState } from 'react'
import { ArrowUpRight, MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { conditional } from '#shared/unfold/lead-division'
import { job, changed, sameDestination, type Turn } from './lead-book'
import { destination, placeOf } from './lead-session-info'
import { ask } from './use-consultation'
import type { Chat } from './LeadDialogue'

export function preview(text: string, chat: Chat, t: Translate) {
  const all = text.trim()
  if (conditional(all)) {
    return [
      job(
        all,
        'here',
        t(
          'unfold.coordination.conditional',
          'Check the condition before assigning this as a single request.'
        )
      )
    ]
  }
  const parts = all.split(/(?<=[.!?])\s+|\n+/u).filter(Boolean)
  if (parts.length > 12) {
    return [job(all)]
  }
  const options = chat.chats.map((line) => ({ d: destination(line, t), place: placeOf(line, t) }))
  return parts.map((part) => {
    const label = part.toLowerCase()
    if (part.endsWith('?') || /\b(maybe|perhaps|idea|misschien|idee)\b/iu.test(label)) {
      return job(part)
    }
    const rules = chat.log.book.rules?.filter((r) => label.includes(r.phrase.toLowerCase())) ?? []
    if (rules.length) {
      const rule = rules[0]
      const match = rules.length === 1 && options.find((o) => sameDestination(o.d, rule.to))
      return match
        ? job(
            part,
            match.d,
            t('unfold.coordination.ruleMatch', 'Project phrase matched · {{phrase}}', {
              phrase: rule.phrase
            })
          )
        : job(
            part,
            'here',
            t('unfold.coordination.ruleConflict', 'A matching destination is missing or ambiguous.')
          )
    }
    const found = options.filter(({ d, place }) =>
      [d.label, ...place.split(' · ').filter((k) => /\d/u.test(k))].some(
        (name) => name.length >= 3 && label.includes(name.toLowerCase())
      )
    )
    if (found.length === 1) {
      return job(part, found[0].d, found[0].place)
    }
    return job(
      part,
      'here',
      found.length
        ? t('unfold.coordination.ambiguous', 'Several matches. Choose a destination.')
        : t('unfold.coordination.noMatch', 'No unique match. Choose a chat or keep this here.')
    )
  })
}

type Props = {
  chat: Chat
  turn: Turn
  visit: (key: string) => void
  continueFrom: (turn: Turn) => void
}
export function LeadAnswer({ chat, turn, visit, continueFrom }: Props) {
  const locale = useIntlLocale()
  const t = useTranslate()
  const [second, setSecond] = useState('')
  const [busy, working] = useState(false)
  const read = turn.read ?? turn.sources
  const missing = read.filter((c) => c.partial)
  const older = changed(read, chat.log.book.notes, chat.activity)
  const cited = turn.sources.map((c) => c.key)
  const report = [
    turn.answer,
    ...(turn.facts ?? []).map((f) => `${f.statement} — ${read[f.index]?.title}`)
  ].join('\n\n')
  function save() {
    const name = turn.question.slice(0, 160)
    const prior = chat.log.book.notes.find(
      (n) => n.title === name && n.versions.some((v) => v.inputs.length)
    )
    chat.setEditor({
      id: prior?.id,
      title: name,
      text: report,
      inputs: read,
      question: turn.question
    })
    chat.setTab('context')
  }
  async function compare() {
    if (busy) {
      return
    }
    working(true)
    const result = await ask({
      kind: 'guide',
      agent: chat.agent,
      question: turn.question,
      history: [],
      folders: [],
      chats: read.map((c) => ({
        title: c.title,
        text: c.text ?? '',
        state: 'reference',
        canRename: false,
        folder: ''
      }))
    })
    setSecond(
      result.kind === 'guide'
        ? [
            result.answer,
            ...result.facts.map((f) => `${f.statement} — ${read[f.index]?.title}`)
          ].join('\n\n')
        : t('unfold.coordination.retry', 'No independent result. Check the provider.')
    )
    working(false)
  }
  return (
    <div className="space-y-3">
      {turn.at && (
        <p className="text-xs text-muted-foreground">
          {new Date(turn.at).toLocaleString(locale)} · {turn.agent} ·{' '}
          {t('unfold.coordination.all', 'Project chats')} · {turn.total} ·{' '}
          {t(
            'unfold.coordination.evidence',
            '{{count}} sources used as input · {{partial}} incomplete histories',
            { count: read.length, partial: missing.length }
          )}
        </p>
      )}
      {!!missing.length && (
        <p className="text-xs">
          {t('unfold.coordination.incomplete', 'Partial history')} ·{' '}
          {missing.map((c) => c.title).join(', ')}
        </p>
      )}
      {!!older.length && turn.read && (
        <p className="text-xs">
          {t('unfold.library.outdated', 'Changed or unavailable sources')} ·{' '}
          {older.map((c) => c.title).join(', ')}
        </p>
      )}
      <p className="whitespace-pre-wrap wrap-anywhere">{turn.answer}</p>
      {turn.facts?.map((f) => {
        const source = read[f.index]
        if (!source || !source.text?.includes(f.quote)) {
          return null
        }
        return (
          <div key={JSON.stringify(f)} className="border-l pl-3">
            <p>{f.statement}</p>
            <details className="whitespace-normal">
              <summary className="cursor-pointer text-xs text-muted-foreground">
                {source.title} ·{' '}
                {source.revision
                  ? `v${source.revision}`
                  : source.at
                    ? new Date(source.at).toLocaleString(locale)
                    : ''}
              </summary>
              <blockquote className="my-1 whitespace-pre-wrap">{f.quote}</blockquote>
              {!source.note && (
                <Button size="sm" variant="link" onClick={() => visit(source.key)}>
                  {t('unfold.coordination.open', 'Open chat')}
                  <ArrowUpRight />
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  continueFrom({
                    ...turn,
                    question: f.statement,
                    answer: f.quote,
                    sources: source.note ? [] : [{ ...source, quote: f.quote }]
                  })
                }
              >
                {t('unfold.coordination.continue', 'Continue from this finding')}
              </Button>
            </details>
          </div>
        )
      })}
      {!!read.length && (
        <details className="whitespace-normal">
          <summary className="cursor-pointer text-xs">
            {t('unfold.coordination.sources', 'Sources cited')} · {turn.sources.length} /{' '}
            {read.length}
          </summary>
          {read.map((c) => (
            <div key={c.key} className="border-b py-2">
              <span>
                {cited.includes(c.key)
                  ? t('unfold.coordination.cited', 'Cited')
                  : t('unfold.coordination.included', 'Included')}{' '}
                · {c.title} {c.revision ? `v${c.revision}` : ''}
              </span>
              {!c.note && (
                <Button size="sm" variant="link" onClick={() => visit(c.key)}>
                  {t('unfold.coordination.open', 'Open chat')}
                  <ArrowUpRight />
                </Button>
              )}
              <p className="text-xs whitespace-pre-wrap text-muted-foreground">{c.text}</p>
            </div>
          ))}
        </details>
      )}
      <div className="flex flex-wrap gap-2 whitespace-normal">
        <Button
          size="sm"
          variant="outline"
          onClick={() => continueFrom({ ...turn, sources: turn.sources.filter((s) => !s.note) })}
        >
          <MessagesSquare />
          {t('unfold.from.continue', 'Continue in new chat')}
        </Button>
        <Button size="sm" variant="ghost" disabled={!!chat.editor} onClick={save}>
          {t('unfold.library.saveAs', 'Save as report')}
        </Button>
        {turn.read && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void compare()}>
            {busy
              ? t('unfold.coordination.comparing', 'Comparing')
              : t(
                  'unfold.coordination.compare',
                  'Independent reading with {{agent}} · charges may apply',
                  { agent: chat.agent }
                )}
          </Button>
        )}
      </div>
      {second && (
        <section className="border-l pl-3">
          <h3 className="font-medium">
            {t('unfold.coordination.second', 'Same source versions without earlier answers')}
          </h3>
          <p className="whitespace-pre-wrap">{second}</p>
        </section>
      )}
    </div>
  )
}
