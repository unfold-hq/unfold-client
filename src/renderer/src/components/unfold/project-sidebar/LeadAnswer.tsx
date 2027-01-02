import { LeadReadings } from './LeadReadings'
import { useEffect, useRef, useState } from 'react'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { ChooseChat } from './LeadPickers'
import { ChatStatus } from './LeadChats'
import { ArrowUpRight, MessagesSquare, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { conditional } from '#shared/unfold/lead-division'
import { job, changed, sameDestination, type Evidence, type Job, type Turn } from './lead-book'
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
function AnswerDetails({ chat, turn, visit, continueFrom }: Props) {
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

type LinkProps = Pick<Props, 'chat' | 'visit'> & { source: Pick<Evidence, 'key' | 'title'> }
function ChatLink({ chat, visit, source }: LinkProps) {
  const t = useTranslate()
  const line = chat.chats.find((l) => l.key === source.key)
  if (!line) {
    return (
      <span className="text-muted-foreground">
        {source.title} · {t('unfold.leadChats.missing', 'Unavailable')}
      </span>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="cursor-pointer text-left text-theme-accent underline decoration-current/40 underline-offset-4 hover:decoration-current"
          onClick={() => visit(line.key)}
        >
          <MessageCircle className="mr-1 inline size-3.5 align-[-0.125em]" />
          {source.title}
        </button>
      </TooltipTrigger>
      <TooltipContent>
        <ChatStatus line={line} />
      </TooltipContent>
    </Tooltip>
  )
}
function Sources({
  sources,
  chat,
  visit
}: Pick<Props, 'chat' | 'visit'> & { sources: Evidence[] }) {
  const t = useTranslate()
  const [open, toggle] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const keep = () => clearTimeout(timer.current)
  const leave = () => {
    keep()
    timer.current = setTimeout(() => toggle(false), 200)
  }
  if (!sources.length) {
    return null
  }
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        keep()
        toggle(value)
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="link-muted"
          size="xs"
          onMouseEnter={() => {
            keep()
            timer.current = setTimeout(() => toggle(true), 180)
          }}
          onMouseLeave={leave}
        >
          <MessagesSquare />
          {sources.length === 1
            ? t('unfold.leadChats.fromOne', 'From 1 chat')
            : t('unfold.leadChats.from', 'From {{total}} chats', { total: sources.length })}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        onOpenAutoFocus={(e) => {
          if (!document.activeElement?.matches(':focus-visible')) {
            e.preventDefault()
          }
        }}
        onMouseEnter={keep}
        onMouseLeave={leave}
      >
        <div className="max-h-72 overflow-y-auto scrollbar-sleek">
          {sources.map((c) => (
            <div key={c.key} className="p-1.5 wrap-anywhere">
              <ChatLink
                chat={chat}
                source={c}
                visit={(key) => {
                  toggle(false)
                  visit(key)
                }}
              />
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function Assignment({
  row,
  chat,
  visit,
  existing
}: Pick<Props, 'chat' | 'visit'> & { row: Job; existing: boolean }) {
  const t = useTranslate()
  const to = row.to
  const label =
    typeof to === 'string' ? (
      row.subject || row.text
    ) : (
      <ChatLink
        chat={chat}
        visit={visit}
        source={{ key: to.key, title: row.startedHere && row.subject ? row.subject : to.label }}
      />
    )
  const review = (
    <Button
      size="inline"
      variant="link"
      onClick={() => {
        chat.setFocusJob(row.id)
        chat.setTab('tasks')
        chat.setViewing(false)
      }}
    >
      {t('unfold.leadChats.review', 'Review draft')}
    </Button>
  )
  if (row.state === 'draft') {
    return (
      <p>
        {label} ·{' '}
        {row.reason ||
          (row.to === 'here'
            ? t('unfold.leadChats.which', 'Which chat should I use?')
            : t('unfold.leadChats.held', 'I saved this for later.'))}{' '}
        {row.to === 'here' &&
        row.subject &&
        !row.condition &&
        !row.selected &&
        !row.browser &&
        !row.tools &&
        !row.folder &&
        !row.requirement ? (
          <ChooseChat row={row} chat={chat} />
        ) : (
          review
        )}
      </p>
    )
  }
  if (row.state === 'refused' || row.state === 'uncertain') {
    return (
      <p>
        {label} ·{' '}
        {row.state === 'refused'
          ? t('unfold.lead.refused', 'Chat unavailable. Open it to continue.')
          : t(
              'unfold.lead.unknown',
              'Delivery uncertain. Check the original chat before trying again.'
            )}
      </p>
    )
  }
  if (row.state === 'closed' && !row.sentAt) {
    return (
      <p>
        {label} · {t('unfold.leadChats.closed', 'Closed without sending.')}
      </p>
    )
  }
  if (existing) {
    return (
      <p>
        {label} · {t('unfold.leadChats.already', 'Already sent. I skipped this one.')}
      </p>
    )
  }
  return (
    <p>
      {row.startedHere
        ? t('unfold.leadChats.created', 'Started a new chat for')
        : t('unfold.leadChats.used', 'Sent to')}{' '}
      {label}.
    </p>
  )
}
export function LeadAnswer(props: Props) {
  const { chat, visit, turn } = props
  const t = useTranslate()
  const [details, expand] = useState(false)
  const read = turn.read ?? turn.sources
  const facts = (turn.facts ?? []).filter((f) => f.quote && read[f.index]?.text?.includes(f.quote))
  const sources = [
    ...new Map(
      [...turn.sources, ...facts.map((f) => read[f.index])]
        .filter((s) => !s.note)
        .map((s) => [s.key, s])
    ).values()
  ]
  return (
    <div className="space-y-2.5">
      <Sources sources={sources} chat={chat} visit={visit} />
      {turn.answer && <p className="whitespace-pre-wrap wrap-anywhere">{turn.answer}</p>}
      {facts.map(({ index, statement, quote }) => {
        const source = read[index]
        return (
          <p key={JSON.stringify([index, statement, quote])}>
            {source.note ? source.title : <ChatLink chat={chat} visit={visit} source={source} />} ·{' '}
            <span className="whitespace-pre-wrap">{statement}</span>
          </p>
        )
      })}
      {turn.assignments?.map((id) => {
        const row = chat.log.book.jobs.find((j) => j.id === id)
        return row ? (
          <Assignment
            key={id}
            row={row}
            chat={chat}
            visit={visit}
            existing={!!turn.reused?.includes(id)}
          />
        ) : (
          <p key={id}>{t('unfold.leadChats.removed', 'This assignment was removed.')}</p>
        )
      })}
      {!turn.assignments && (
        <div>
          <Button
            variant="link-muted"
            size="xs"
            aria-expanded={details}
            onClick={() => expand(!details)}
          >
            {t('unfold.leadChats.details', 'Details')}
          </Button>
          {details && <AnswerDetails {...props} />}
        </div>
      )}
    </div>
  )
}
