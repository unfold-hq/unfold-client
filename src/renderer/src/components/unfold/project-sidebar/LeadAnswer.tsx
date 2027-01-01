import { LeadReadings } from './LeadReadings'
import { ArrowUpRight, MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { conditional } from '#shared/unfold/lead-division'
import { job, changed, sameDestination, type Turn } from './lead-book'
import { destination, placeOf, matchTicket } from './lead-session-info'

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
  const options = chat.chats.map((line) => ({
    d: destination(line, t),
    place: placeOf(line, t)
  }))
  return parts.map((part) => {
    const label = part.toLowerCase()
    if (part.endsWith('?') || /\b(maybe|perhaps|idea|misschien|idee)\b/iu.test(label)) {
      return job(part)
    }
    const ticket = matchTicket(part, chat.chats, t)
    if (ticket) {
      return ticket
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
    const found = options.filter(
      ({ d }) => d.label.length >= 3 && label.includes(d.label.toLowerCase())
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
      facts: turn.facts,
      question: turn.question
    })
    chat.setTab('context')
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
            {read.length} · {t('unfold.library.searched', 'Chat histories searched')} ·{' '}
            {read.filter((c) => c.searched).length}
          </summary>
          {read.map((c) => (
            <div key={c.key} className="border-b py-2">
              <span>
                {cited.includes(c.key)
                  ? t('unfold.coordination.cited', 'Cited')
                  : t('unfold.coordination.included', 'Included')}{' '}
                · {c.title}{' '}
                {c.revision ? `v${c.revision}` : c.at ? new Date(c.at).toLocaleString(locale) : ''}
                {c.searched && <> · {t('unfold.library.lookup', 'History searched')}</>}
                {c.note &&
                  chat.log.book.notes.find((n) => n.id === c.note)?.versions.length !==
                    c.revision && (
                    <>
                      {' '}
                      · {t('unfold.library.now', 'Current version')}{' '}
                      {chat.log.book.notes.find((n) => n.id === c.note)?.versions.length ?? '—'}
                    </>
                  )}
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
      </div>
      {!!turn.history?.length && (
        <details className="text-xs">
          <summary className="cursor-pointer">
            {t('unfold.readings.past', 'Prior messages included')} · {turn.history.length}
          </summary>
          <p className="whitespace-pre-wrap">{turn.history.join('\n\n')}</p>
        </details>
      )}
      {turn.read && <LeadReadings chat={chat} turn={turn} />}
    </div>
  )
}
