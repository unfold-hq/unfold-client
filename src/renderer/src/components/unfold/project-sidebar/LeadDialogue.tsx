import { useEffect, useRef } from 'react'
import { ArrowUpRight, FolderOpen, MessagesSquare, ListChecks, Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { WordsField } from '../agents/WordsField'
import type { useLeadDialogue } from './use-lead-dialogue'

type Chat = ReturnType<typeof useLeadDialogue>
type Props = {
  chat: Chat
  continueFrom: (turn: Chat['turns'][number]) => void
  visit: (key: string) => void
  count: number
  provider: string
  setupVoice: () => void
}
export function LeadDialogue({ chat, continueFrom, visit, count, provider, setupVoice }: Props) {
  const t = useTranslate()
  const voice = useAppStoreKey('settings', (settings) => settings?.voice?.enabled === true)
  const field = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const { draft, setDraft, turns, pending, proposal, saving, error } = chat
  const busy = !!pending || saving
  useEffect(() => {
    field.current?.focus()
  }, [])
  useEffect(() => {
    if (turns.length || pending) {
      const element = end.current
      if (proposal?.status === 'review' && !pending) {
        element?.previousElementSibling?.scrollIntoView({ block: 'nearest' })
      } else {
        element?.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [turns, pending, proposal?.status])
  const prompts = [
    {
      icon: FolderOpen,
      label: t('unfold.guide.organize', 'Suggest folders and titles for my chats')
    },
    { icon: ListChecks, label: t('unfold.guide.todo', 'What needs my attention?') },
    { icon: MessagesSquare, label: t('unfold.guide.progress', 'What changed recently?') }
  ]
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-sleek px-6 pt-5 text-sm">
        {!turns.length && !pending && (
          <div className="mx-auto my-auto w-full max-w-lg space-y-5 py-5">
            <div className="space-y-2">
              <h2 className="text-xl font-semibold">
                {t('unfold.guide.hello', 'How can I help with this project?')}
              </h2>
              <p className="text-muted-foreground">
                {count
                  ? t(
                      'unfold.guide.intro',
                      'Ask about any project chat. To send work directly, type “Send to Chat title: your task”. Other handoffs are drafts.'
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
                  onClick={() => {
                    setDraft(label)
                    field.current?.focus()
                  }}
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  {label}
                </Button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-5" aria-live="polite">
          {turns.map((turn) => (
            <section key={turn.id} className="space-y-3">
              <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2.5">
                {turn.question}
              </p>
              <p className="whitespace-pre-wrap break-words leading-relaxed">{turn.answer}</p>
              {!!turn.sources.length && (
                <div className="flex flex-wrap gap-2">
                  {turn.sources.map((source) => (
                    <Button
                      key={source.key}
                      variant="outline"
                      size="sm"
                      className="h-auto min-h-8 max-w-full whitespace-normal break-all text-left"
                      onClick={() => visit(source.key)}
                    >
                      {source.title}
                      <ArrowUpRight className="size-3" />
                    </Button>
                  ))}
                </div>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => continueFrom(turn)}
              >
                <MessagesSquare />
                {t('unfold.from.continue', 'Continue in new chat')}
              </Button>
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
        {chat.handoff && <HandoffReview chat={chat} busy={busy} />}
        <div ref={end} className="h-2 shrink-0" />
      </div>
      <div className="space-y-2 px-5 pb-4 pt-2">
        {chat.partial > 0 && (
          <p className="text-xs text-muted-foreground">
            {t(
              'unfold.guide.partialHistory',
              'Full history unavailable for {{count}} chats. I used available excerpts.',
              { count: chat.partial }
            )}
          </p>
        )}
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
        <WordsField
          fieldRef={field}
          label={t('unfold.lead.ask', 'Ask the project lead')}
          placeholder={t('unfold.guide.placeholder', 'Ask a question or tell me what to organize…')}
          value={draft}
          onChange={setDraft}
          busy={busy}
          onSend={() => void chat.send()}
          sendLabel={t('unfold.guide.send', 'Send message')}
        />
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={!!chat.routing}
            disabled={busy}
            onChange={(event) => chat.toggleRouting(event.target.checked)}
          />
          {t(
            'unfold.guide.routing',
            'Automatically route plain messages from other open chats while the project sidebar is active. {{provider}} checks up to 40 chat excerpts per message. Matching text can start work in another chat. Charges may apply.',
            { provider: chat.routing ?? provider }
          )}
        </label>
        <p className="text-xs text-muted-foreground">
          {t(
            'unfold.guide.notice',
            'Project history is searched locally through your connected hosts. {{provider}} receives recent turns, folder names and up to 40 excerpts. Sending work can incur charges.',
            { provider }
          )}
        </p>
      </div>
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

function HandoffReview({ chat, busy }: { chat: Chat; busy: boolean }) {
  const t = useTranslate()
  if (!chat.handoff) {
    return null
  }
  return (
    <div className="my-4 space-y-3 rounded-xl border p-4">
      <label className="block text-sm">
        {t('unfold.guide.reviewSend', 'Review message to {{title}}', {
          title: chat.handoff.title
        })}
        <textarea
          className="mt-2 block w-full rounded-md border bg-background p-3"
          rows={4}
          maxLength={2000}
          value={chat.handoff.prompt}
          onChange={(event) => {
            const prompt = event.target.value
            chat.setHandoff((old) => old && { ...old, prompt })
          }}
        />
      </label>
      <Button
        size="sm"
        disabled={busy || !chat.handoff.prompt.trim()}
        onClick={() => void chat.confirm()}
      >
        {t('unfold.guide.send', 'Send message')}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => chat.setHandoff(undefined)}>
        {t('unfold.guide.dismissSend', 'Dismiss')}
      </Button>
    </div>
  )
}
