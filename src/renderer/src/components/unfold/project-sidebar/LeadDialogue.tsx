import { LeadOverview, DestinationButton, PickDestination } from './LeadOverview'
import { LeadTasks } from './LeadTasks'
import { LeadLibrary, type Exchange } from './LeadLibrary'
import { Attach } from './LeadPickers'
import { LeadAnswer, preview } from './LeadAnswer'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { LeadChats } from './LeadChats'
import { conditional } from '#shared/unfold/lead-division'
import { cn } from '@/lib/class-names'
import { WordsField } from '../agents/WordsField'
import type { useLeadDialogue } from './use-lead-dialogue'
export type Chat = ReturnType<typeof useLeadDialogue>
type Props = {
  chat: Chat
  continueFrom: (turn: Chat['turns'][number]) => void
  visit: (key: string, pane?: string) => void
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
  const selected = chat.picked.length + chat.references.length + chat.history.length
  const review = chat.review
  useEffect(() => {
    if (!chat.viewing && tab === 'conversation') {
      field.current?.focus()
    }
  }, [tab, chat.viewing, review])
  useEffect(() => {
    if (turns.length || pending) {
      end.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [turns, pending, proposal?.status, tab])
  return (
    <div className="@container/lead flex min-h-0 min-w-0 flex-1">
      <div
        className={cn(
          'min-h-0 min-w-0 flex-1 flex-col @min-[42rem]/lead:flex',
          chat.viewing ? 'hidden' : 'flex'
        )}
      >
        <div
          className={cn(
            'flex items-center justify-between px-3 py-1',
            tab === 'conversation' && '@min-[42rem]/lead:hidden'
          )}
        >
          {tab !== 'conversation' && (
            <Button size="sm" variant="ghost" onClick={() => setTab('conversation')}>
              <ChevronLeft />
              {t('unfold.lead.title', 'Project lead')}
            </Button>
          )}
          <Button
            size="sm"
            className="ml-auto @min-[42rem]/lead:hidden"
            variant="ghost"
            onClick={() => chat.setViewing(true)}
          >
            {t('unfold.leadChats.list', 'Chats')}
            <ChevronRight />
          </Button>
        </div>
        {chat.log.error && (
          <p role="alert" className="px-4 py-2 text-sm">
            {chat.log.error}
          </p>
        )}
        <div
          key={review ? 'review' : tab}
          className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek"
        >
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-5 py-5 text-sm wrap-anywhere">
            {tab === 'context' && <LeadLibrary chat={chat} exchange={exchange} />}
            {tab === 'tasks' && <LeadTasks chat={chat} visit={visit} draft={stageDraft} />}
            {tab === 'status' && <LeadOverview chat={chat} visit={visit} />}
            {tab === 'conversation' && review && <ReviewInput chat={chat} review={review} />}
            {tab === 'conversation' && !review && (
              <>
                {!turns.length && !pending && (
                  <div className="my-auto space-y-3 self-center py-4">
                    <h2 className="text-xl font-semibold">
                      {t('unfold.coordination.hello', 'What should we work on?')}
                    </h2>
                    <p className="max-w-sm text-muted-foreground">
                      {t(
                        'unfold.leadChats.intro',
                        'Ask about this project or give me a task. I’ll use an existing chat or start one if needed.'
                      )}
                    </p>
                    {!!count && (
                      <Button
                        variant="link"
                        size="inline"
                        onClick={() => {
                          setDraft(t('unfold.leadChats.example', 'What’s waiting on me?'))
                          field.current?.focus()
                        }}
                      >
                        {t('unfold.leadChats.example', 'What’s waiting on me?')}
                      </Button>
                    )}
                  </div>
                )}
                <div className="space-y-7 leading-relaxed" aria-live="polite">
                  {turns.map((turn) => (
                    <section key={turn.id} className="space-y-3">
                      <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2.5">
                        {turn.question}
                      </p>
                      <LeadAnswer
                        turn={turn}
                        chat={chat}
                        visit={chat.showChat}
                        continueFrom={continueFrom}
                      />
                    </section>
                  ))}
                  {pending && (
                    <>
                      <p className="ml-auto w-fit max-w-[88%] break-words rounded-2xl bg-muted px-4 py-2.5">
                        {pending}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-muted-foreground">
                        {chat.log.locked
                          ? t('unfold.leadChats.checking', 'Checking chats…')
                          : t('unfold.guide.reading', 'Thinking about your question…')}
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={saving || chat.log.locked}
                          onClick={chat.stop}
                        >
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
      <aside
        aria-label={t('unfold.leadChats.panel', 'Project chats')}
        className={cn(
          'min-h-0 min-w-0 flex-1 flex-col @min-[42rem]/lead:flex @min-[42rem]/lead:border-l @min-[42rem]/lead:flex-[0.86]',
          chat.viewing ? 'flex' : 'hidden'
        )}
      >
        <LeadChats chat={chat} visit={visit} back={() => chat.setViewing(false)} />
      </aside>
    </div>
  )
}
function ReviewInput({ chat, review }: { chat: Chat; review: NonNullable<Chat['review']> }) {
  const t = useTranslate()
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">
        {review.work.length
          ? t('unfold.leadChats.checkContext', 'Review what goes to each chat')
          : t('unfold.coordination.reviewInput', 'Review what goes to {{agent}}', {
              agent: review.agent
            })}
      </h2>
      <p className="whitespace-pre-wrap">{review.question}</p>
      {review.work.map((row) => (
        <p key={row.id} className="text-sm">
          {row.subject} ·{' '}
          {typeof row.to !== 'string'
            ? row.to.label
            : row.to === 'new'
              ? t('unfold.leadChats.start', 'New chat')
              : t('unfold.leadChats.choose', 'Choose a chat')}
        </p>
      ))}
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
        {t('unfold.leadChats.charges', 'Model charges may apply.')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void chat.submit(review)}>
          {review.work.length
            ? t('unfold.guide.send', 'Send message')
            : t('unfold.coordination.sendInput', 'Ask {{agent}}', { agent: review.agent })}
        </Button>
        <Button size="sm" variant="outline" onClick={() => chat.setReview(undefined)}>
          {t('unfold.coordination.back', 'Back to draft')}
        </Button>
      </div>
    </section>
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
  const { draft, setDraft, pending, saving, error } = chat
  const busy = !!pending || saving || chat.log.locked
  const [choose, pick] = useState(false)
  const routing = chat.target !== 'here'
  return (
    <div className="mx-auto w-full max-w-3xl shrink-0 space-y-2 p-4 pt-2">
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {routing && <DestinationButton to={chat.target} open={() => pick(true)} />}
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
      {conditional(draft) && !routing && !selected && (
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          aria-label={t('unfold.coordination.preview', 'Preview routes locally')}
          onClick={() => {
            if (chat.stage(preview(draft, chat, t))) {
              setDraft('')
            }
          }}
        >
          {t('unfold.leadChats.draft', 'Review draft')}
        </Button>
      )}
      <WordsField
        leading={
          !routing && (
            <Attach chat={chat} selected={selected} provider={provider} setupVoice={setupVoice} />
          )
        }
        fieldRef={field}
        label={t('unfold.lead.ask', 'Ask the project lead')}
        placeholder={t('unfold.leadChats.ask', 'Ask a question or describe a task…')}
        value={draft}
        onChange={(value) => {
          if (value === '@' && !selected) {
            pick(true)
          } else {
            setDraft(value)
          }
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
