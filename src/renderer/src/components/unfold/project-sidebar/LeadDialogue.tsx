import { LeadOverview, DestinationButton, PickDestination, overview } from './LeadOverview'
import { LeadTasks } from './LeadTasks'
import { LeadLibrary, type Exchange } from './LeadLibrary'
import { destination } from './lead-session-info'
import { LeadAnswer, preview } from './LeadAnswer'
import { useEffect, useRef, useState } from 'react'
import { FolderOpen, ListChecks, Mic, MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { WordsField } from '../agents/WordsField'
import type { useLeadDialogue } from './use-lead-dialogue'

export type Chat = ReturnType<typeof useLeadDialogue>
type Props = {
  chat: Chat
  continueFrom: (turn: Chat['turns'][number]) => void
  visit: (key: string) => void
  count: number
  exchange: Exchange
  draft: (text: string, managed: boolean) => void
  provider: string
  setupVoice: () => void
}
export function LeadDialogue({
  chat,
  continueFrom,
  visit,
  count,
  provider,
  setupVoice,
  exchange,
  draft: stageDraft
}: Props) {
  const t = useTranslate()

  const field = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const { setDraft, turns, pending, proposal, saving } = chat
  const { tab, setTab } = chat
  const status = overview(chat)
  const selected = chat.picked.length + chat.references.length + chat.history.length
  const due = useNowSnapshot(
    60000,
    (now) => chat.log.book.notes.filter((n) => n.repeat && n.repeat.due <= now).length
  )
  const review = chat.review
  useEffect(() => {
    field.current?.focus()
  }, [tab])
  useEffect(() => {
    if (turns.length || pending) {
      const element = end.current
      if (proposal?.status === 'review' && !pending) {
        element?.previousElementSibling?.scrollIntoView({ block: 'nearest' })
      } else {
        element?.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [turns, pending, proposal?.status, tab])
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col">
      <nav className="flex flex-wrap gap-1 border-b px-2 py-2">
        {(
          [
            ['conversation', t('unfold.coordination.talk', 'Chat')],
            [
              'status',
              `${t('unfold.coordination.wait', 'Needs you')} · ${status.waiting.length} / ${count}`
            ],
            ['context', `${t('unfold.coordination.sourcesTab', 'Sources')} · ${selected}`],
            [
              'tasks',
              `${t('unfold.coordination.tasks', 'Work')} · ${
                chat.log.book.jobs.filter((j) => j.state === 'draft').length
              }`
            ]
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}

            size="sm"
            variant={tab === id ? 'secondary' : 'ghost'}
            aria-pressed={tab === id}
            onClick={() => {
              chat.setReview(undefined)
              setTab(id)
            }}
          >
            {label}
          </Button>
        ))}
      </nav>
      {!!due && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            chat.setReview(undefined)
            setTab('context')
          }}
        >
          {t('unfold.library.due', 'Reports due for review')} · {due}
        </Button>
      )}
      {chat.log.error && (
        <p role="alert" className="px-4 py-2 text-sm">
          {chat.log.error}
        </p>
      )}
      <div
        key={review ? 'review' : tab}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-sleek px-4 py-4 text-sm wrap-anywhere"
      >
        {tab === 'context' && <LeadLibrary chat={chat} exchange={exchange} />}
        {tab === 'tasks' && <LeadTasks chat={chat} visit={visit} draft={stageDraft} />}
        {tab === 'status' && <LeadOverview chat={chat} visit={visit} />}
        {tab === 'conversation' && review && <ReviewInput chat={chat} review={review} />}
        {tab === 'conversation' && !review && (
          <>
            {status.waiting.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {t('unfold.coordination.wait', 'Needs you')}
                {status.waiting.slice(0, 3).map(({ line }) => (
                  <Button
                    key={line.key}
                    variant="link"
                    size="sm"
                    className="max-w-full h-auto whitespace-normal text-left"
                    onClick={() => visit(line.key)}
                  >
                    {destination(line, t).label}
                  </Button>
                ))}
              </div>
            )}
            {!turns.length && !pending && (
              <Introduction
                count={count}
                apply={(label) => {
                  setDraft(label)
                  if (count && !selected) {
                    setTab('context')
                  }
                  field.current?.focus()
                }}
              />
            )}
            <div className="space-y-5" aria-live="polite">
              {turns.map((turn) => (
                <section key={turn.id} className="space-y-3">
                  <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2.5">
                    {turn.question}
                  </p>
                  <LeadAnswer turn={turn} chat={chat} visit={visit} continueFrom={continueFrom} />
                </section>
              ))}
              {pending && (
                <>
                  <p className="ml-auto w-fit max-w-[88%] break-words rounded-2xl bg-muted px-4 py-2.5">
                    {pending}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-muted-foreground">
                    {t('unfold.guide.reading', 'Thinking about your question…')}
                    <Button variant="outline" size="sm" disabled={saving} onClick={chat.stop}>
                      {t('unfold.guide.stop', 'Stop')}
                    </Button>
                  </div>
                </>
              )}
            </div>
            {proposal && !pending && <Suggestions chat={chat} proposal={proposal} />}

            <div ref={end} className="h-2 shrink-0" />
          </>
        )}
      </div>
      {tab === 'conversation' && !review && (
        <Compose
          chat={chat}
          field={field}
          provider={provider}
          selected={selected}
          setupVoice={setupVoice}
        />
      )}
    </div>
  )
}
function ReviewInput({ chat, review }: { chat: Chat; review: NonNullable<Chat['review']> }) {
  const t = useTranslate()
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">
        {t('unfold.coordination.reviewInput', 'Review what goes to {{agent}}', {
          agent: review.agent
        })}
      </h2>
      <p className="whitespace-pre-wrap">{review.question}</p>
      {[...review.read, ...review.notes].map((c, i) => {
        const data = review.snapshot.rows[i]?.data
        return (
          <details key={c.key} className="border-t py-2">
            <summary className="cursor-pointer">
              {c.title} ·{' '}
              {c.revision
                ? `v${c.revision}`
                : [data?.folder, data?.state].filter(Boolean).join(' · ')}{' '}
              {c.partial && t('unfold.coordination.incomplete', 'Partial history')}
            </summary>
            <p className="whitespace-pre-wrap py-2">{c.text}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                chat.pick((rows) => rows.filter((key) => key !== c.key))
                chat.selectNotes((rows) => rows.filter((note) => note.key !== c.key))
                chat.setReview(undefined)
              }}
            >
              {t('unfold.coordination.removeSource', 'Remove and return')}
            </Button>
          </details>
        )
      })}
      {review.earlier.map((text, i) => (
        <p key={JSON.stringify([text, i])} className="border-l pl-3 whitespace-pre-wrap">
          {text}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        {t(
          'unfold.coordination.charge',
          'Model charges may apply. Assignments require separate confirmation.'
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void chat.submit(review)}>
          {t('unfold.coordination.sendInput', 'Ask {{agent}}', { agent: review.agent })}
        </Button>
        <Button size="sm" variant="outline" onClick={() => chat.setReview(undefined)}>
          {t('unfold.coordination.back', 'Back to draft')}
        </Button>
      </div>
    </section>
  )
}
function Introduction({ count, apply }: { count: number; apply: (label: string) => void }) {
  const t = useTranslate()
  const prompts = [
    {
      icon: FolderOpen,
      label: t('unfold.guide.organize', 'Suggest folders and titles for my chats')
    },
    { icon: ListChecks, label: t('unfold.guide.todo', 'What needs my attention?') },
    { icon: MessagesSquare, label: t('unfold.guide.progress', 'What changed recently?') }
  ]
  return (
    <div className="mx-auto my-auto w-full max-w-lg space-y-3 py-3">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold">
          {t('unfold.coordination.hello', 'What should we work on?')}
        </h2>
        <p className="text-muted-foreground">
          {count
            ? t(
                'unfold.coordination.intro',
                'Choose sources for a briefing or use @ to prepare an assignment.'
              )
            : t(
                'unfold.guide.none',
                'There are no chats here yet. Tell me what you’re working on and I’ll help you get started.'
              )}
        </p>
      </div>
      <div className="space-y-2">
        {(count
          ? prompts
          : [
              {
                icon: ListChecks,
                label: t('unfold.guide.start', 'Help me plan the first steps.')
              }
            ]
        ).map(({ icon: Icon, label }) => (
          <Button
            key={label}
            variant="outline"
            className="h-auto w-full justify-start whitespace-normal text-left"
            onClick={() => apply(label)}
          >
            <Icon className="size-4 shrink-0 text-muted-foreground" />
            {label}
          </Button>
        ))}
      </div>
    </div>
  )
}
function Compose({
  chat,
  field,
  provider,
  selected,
  setupVoice
}: Pick<Props, 'chat' | 'provider' | 'setupVoice'> & {
  selected: number
  field: React.RefObject<HTMLTextAreaElement | null>
}) {
  const t = useTranslate()
  const voice = useAppStoreKey('settings', (settings) => settings?.voice?.enabled === true)
  const { draft, setDraft, pending, saving, error, setTab } = chat
  const busy = !!pending || saving
  const [choose, pick] = useState(false)
  const routing = chat.target !== 'here'
  return (
    <div className="space-y-2 border-t px-4 pb-4 pt-2">
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {!voice && (
        <Button variant="ghost" size="xs" disabled={busy} onClick={setupVoice}>
          <Mic className="size-3.5" />
          {t('unfold.guide.voice', 'Set up dictation')}
        </Button>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <DestinationButton to={chat.target} open={() => pick(true)} />
        {choose && (
          <PickDestination
            chat={chat}
            select={chat.selectTarget}
            close={() => {
              pick(false)
              field.current?.focus()
            }}
          />
        )}
        {!routing && (
          <Button size="sm" variant="ghost" onClick={() => setTab('context')}>
            {t('unfold.coordination.context', 'Selected sources')} · {selected}
          </Button>
        )}
        {draft.trim() && !routing && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (chat.stage(preview(draft, chat, t))) {
                setDraft('')
              }
            }}
          >
            {t('unfold.coordination.preview', 'Preview routes locally')}
          </Button>
        )}
      </div>
      <WordsField
        fieldRef={field}
        label={t('unfold.lead.ask', 'Ask the project lead')}
        placeholder={t('unfold.guide.placeholder', 'Ask a question or tell me what to organize…')}
        value={draft}
        onChange={(value) => {
          if (value === '@') {
            pick(true)
            return
          }
          setDraft(value)
        }}
        busy={busy}
        onSend={() => void chat.send()}
        sendLabel={
          routing
            ? t('unfold.coordination.prepare', 'Prepare draft')
            : selected
              ? t('unfold.coordination.check', 'Review sources')
              : t('unfold.guide.send', 'Send message')
        }
      />
      <p className="text-xs text-muted-foreground">
        {routing
          ? t(
              'unfold.coordination.reviewHint',
              'Review the draft before sending. No context is attached automatically.'
            )
          : t(
              'unfold.coordination.privacy',
              '{{provider}} receives this question and only the context you select. Model charges may apply.',
              { provider }
            )}
      </p>
    </div>
  )
}
function Suggestions({ chat, proposal }: { chat: Chat; proposal: NonNullable<Chat['proposal']> }) {
  const t = useTranslate()
  const { status, changes, selected } = proposal
  const busy = chat.saving || !!chat.pending
  const loose = t('unfold.guide.loose', 'No folder')
  if (status !== 'review') {
    return (
      <div
        role="status"
        className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3"
      >
        {status === 'undone'
          ? t('unfold.guide.undone', 'Undo requested. Original titles may take a moment to return.')
          : status === 'partial'
            ? t('unfold.guide.partial', 'Some titles changed in the meantime. Check your chats.')
            : t('unfold.guide.applied', 'Changes submitted. Titles may take a moment to update.')}
        {status === 'applied' && (
          <ul className="w-full space-y-1">
            {selected.map(({ row, title, folder }) => (
              <li className="break-words" key={row.line.key}>
                {title || row.title}
                {folder && <> → {folder}</>}
              </li>
            ))}
          </ul>
        )}
        {status === 'applied' && (
          <Button disabled={busy} size="sm" variant="outline" onClick={() => void chat.apply()}>
            {t('unfold.guide.undo', 'Undo')}
          </Button>
        )}
      </div>
    )
  }
  return (
    <section className="mt-4 rounded-xl border">
      <h3 className="px-4 py-3 font-medium">{t('unfold.guide.preview', 'Suggested changes')}</h3>
      {changes.map((change) => (
        <label
          key={change.row.line.key}
          className="flex cursor-pointer items-start gap-3 border-t px-4 py-3"
        >
          <input
            type="checkbox"
            className="mt-1"
            checked={selected.includes(change)}
            disabled={busy}
            onChange={(event) =>
              chat.setProposal({
                ...proposal,
                selected: event.target.checked
                  ? [...selected, change]
                  : selected.filter((item) => item !== change)
              })
            }
          />
          <span className="min-w-0 break-words">
            <span className="block font-medium">{change.title || change.row.title}</span>
            {change.title && (
              <span className="block text-xs text-muted-foreground">
                {t('unfold.guide.was', 'Previously “{{title}}”', { title: change.row.title })}
              </span>
            )}
            {change.folder && (
              <span className="mt-1 block text-muted-foreground">
                {change.row.folder || loose} → {change.folder}
              </span>
            )}
          </span>
        </label>
      ))}
      <div className="sticky bottom-0 flex flex-wrap gap-2 rounded-b-xl border-t bg-background p-3">
        <Button size="sm" disabled={busy || !selected.length} onClick={() => void chat.apply()}>
          {t('unfold.guide.apply', 'Apply changes ({{count}})', { count: selected.length })}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => chat.setProposal(undefined)}
        >
          {t('unfold.guide.dismiss', 'Discard')}
        </Button>
      </div>
    </section>
  )
}
