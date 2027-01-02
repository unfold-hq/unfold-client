import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  MessageCircle,
  Search
} from 'lucide-react'
import { agentListStatusNeedsYou } from '#shared/agent-status/presentation/agent-list-status'
import { useTranslate } from '@/i18n/use-translate'
import { RelativeTimeLabel } from '@/components/relative-time-label'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'
import { activityStatusLabel } from '../../activity/threads/activity-thread-presentation'
import { onOpenChatsChanged } from '../ticket-sheet/open-chats'
import { numberedChat } from '../ticket-sheet/sheet'
import { WordsField } from '../agents/WordsField'
import { destination, leadStatus, placeOf, transport } from './lead-session-info'
import type { ThreadLine } from './project-rows'
import type { Chat } from './LeadDialogue'
import { LeadQuestions } from './LeadQuestions'

type Props = {
  chat: Chat
  visit: (key: string, pane?: string) => void
  back: () => void
}

export function ChatTime({ line }: { line: ThreadLine }) {
  const at = line.thread.latestTimestamp
  return at > 0 ? <RelativeTimeLabel at={new Date(at).toISOString()} /> : null
}

export function ChatStatus({ line }: { line: ThreadLine }) {
  const t = useTranslate()
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      {activityStatusLabel(leadStatus(line), t)}
      {line.thread.latestTimestamp > 0 && (
        <>
          {' '}
          · <ChatTime line={line} />
        </>
      )}
    </span>
  )
}

function ChatList({ chat, select }: { chat: Chat; select: (key: string) => void }) {
  const t = useTranslate()
  const [query, search] = useState('')
  const [expanded, expand] = useState(false)
  const term = query.trim().toLowerCase()
  const visible = chat.chats.filter((l) => !l.archived && !l.snoozed)
  const labels = visible.map((l) => destination(l, t).label)
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const label of labels) {
    if (seen.has(label)) {
      repeated.add(label)
    }
    seen.add(label)
  }
  const rows = visible
    .flatMap((line, i) => {
      const label = labels[i]
      const preview = line.thread.responsePreview?.trim()
      const place = term || repeated.has(label) ? placeOf(line, t) : ''
      if (term && ![label, preview, place].some((value) => value?.toLowerCase().includes(term))) {
        return []
      }
      const state = leadStatus(line)
      const group = agentListStatusNeedsYou(state)
        ? 0
        : state === 'working' || state === 'monitoring'
          ? 1
          : 2
      return [{ line, label, place, preview, group, state }]
    })
    .sort((a, b) => b.line.thread.latestTimestamp - a.line.thread.latestTimestamp)
  const sections = [
    t('unfold.coordination.wait', 'Needs you'),
    t('unfold.chat.working', 'Working'),
    t('unfold.chat.other', 'Other chats')
  ]
  return (
    <>
      <div className="relative m-3 mb-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          aria-label={t('unfold.chat.search', 'Search chats')}
          placeholder={t('unfold.chat.search', 'Search chats')}
          className="pl-9"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek px-2 pb-4">
        {!rows.length && (
          <p className="p-3 text-sm text-muted-foreground">
            {term
              ? t('unfold.chat.noResults', 'No matching chats.')
              : t('unfold.chat.empty', 'No chats in this project yet.')}
          </p>
        )}
        {sections.map((title, i) => {
          const matches = rows.filter((r) => r.group === i)
          if (!matches.length) {
            return null
          }
          const collapse = i === 2 && !term && matches.length !== rows.length
          return (
            <section key={title} className="mt-4">
              {collapse ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                  className="text-xs text-muted-foreground"
                >
                  {expanded ? <ChevronDown /> : <ChevronRight />}
                  {title} · {matches.length}
                </Button>
              ) : (
                <h3 className="px-3 py-1 text-xs font-medium text-muted-foreground">{title}</h3>
              )}
              {(!collapse || expanded) &&
                matches.map(({ line, label, place, state, preview }) => (
                  <Button
                    key={line.key}
                    variant="ghost"
                    onClick={() => select(line.key)}
                    className="h-auto w-full items-start justify-start gap-2.5 px-3 py-2.5 text-left text-sm whitespace-normal"
                  >
                    {i === 0 ? (
                      <CircleHelp className="mt-0.5 text-agent-question-text" />
                    ) : i === 1 ? (
                      <Activity className="mt-0.5 text-agent-working-text" />
                    ) : (
                      <MessageCircle className="mt-0.5 text-muted-foreground" />
                    )}
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {label}
                      {repeated.has(label) && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {place}
                        </span>
                      )}
                      {i === 2 && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {activityStatusLabel(state, t)}
                        </span>
                      )}
                      {preview && (
                        <span className="mt-1 line-clamp-2 font-normal text-muted-foreground">
                          {preview}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs font-normal text-muted-foreground">
                      <ChatTime line={line} />
                    </span>
                  </Button>
                ))}
            </section>
          )
        })}
      </div>
    </>
  )
}

function useHistory(sessionId: string, host: string, at: number) {
  const [lines, load] = useState<{ id: string; by: string; text: string }[]>([])
  useEffect(() => {
    const target = sessionId && structuredAgentSessionTargetForHost(host)
    if (!target) {
      return
    }
    let cancelled = false
    void callStructuredAgentSession(target, 'agentSession.history', {
      sessionId,
      direction: 'tail',
      limit: 120
    })
      .then((result) => {
        if (cancelled || !result.ok || result.page.sessionId !== sessionId) {
          return
        }
        load(
          result.page.items.flatMap(({ body, itemId }) => {
            if (body.kind !== 'message' || (body.role !== 'assistant' && body.role !== 'user')) {
              return []
            }
            const text = body.blocks
              .flatMap((b) => (b.type === 'text' ? [b.text] : []))
              .join('\n\n')
              .trim()
            return text ? [{ id: itemId, by: body.role, text }] : []
          })
        )
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [sessionId, host, at])
  return lines
}

function ChatBody({ chat, visit, line }: Props & { line: ThreadLine }) {
  const t = useTranslate()
  const owner = useSyncExternalStore(onOpenChatsChanged, () => transport(line, t))
  const transcript = numberedChat(owner?.messages().slice(-160) ?? [])
  const field = useRef<HTMLTextAreaElement>(null)
  const to = destination(line, t)
  const history = useHistory(
    transcript.lines.length ? '' : (line.thread.saved?.chat ?? to.session),
    to.host,
    line.thread.latestTimestamp
  )
  const messages = transcript.lines.length
    ? transcript.lines.map((l, i) => ({ ...l, id: transcript.ids[i] }))
    : history
  const scope = JSON.stringify([to.host, to.workspace, to.session])
  const text = chat.replies[scope] ?? ''
  const canReply =
    owner?.status === 'ready' &&
    !owner.working &&
    !owner.questions?.().prompts.length &&
    !agentListStatusNeedsYou(leadStatus(line))
  const message = chat.receipts[scope]
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto scrollbar-sleek">
        <div className="space-y-4 p-4 text-sm break-words whitespace-pre-wrap">
          <div className="text-chat-foreground-faint">
            <ChatStatus line={line} />
          </div>
          {messages.length ? (
            messages.map((l) => (
              <p
                key={l.id}
                className={cn(
                  'wrap-anywhere',
                  l.by === 'user' && 'ml-auto w-fit max-w-[90%] rounded-2xl bg-muted px-4 py-2.5'
                )}
              >
                {l.text}
              </p>
            ))
          ) : (
            <>
              <p>{line.thread.responsePreview}</p>
              <p className="text-xs text-muted-foreground">
                {t('unfold.chat.preview', 'Open the original chat for the full conversation.')}
              </p>
            </>
          )}
          <LeadQuestions line={line} chat={chat} visit={visit} />
          {message && (
            <p role="status" className="text-xs text-muted-foreground">
              {message}
            </p>
          )}
        </div>
      </div>
      <div className="p-3">
        {canReply ? (
          <WordsField
            fieldRef={field}
            label={t('unfold.chat.to', 'Reply to {{name}}', { name: to.label })}
            placeholder={t('unfold.chat.reply', 'Reply in this chat…')}
            value={text}
            busy={chat.replying === scope}
            sendLabel={t('unfold.chat.send', 'Send reply')}
            onChange={(value) => chat.editReply(scope, value)}
            onSend={() => void chat.reply(line, scope)}
          />
        ) : (
          <Button variant="outline" size="sm" onClick={() => visit(line.key)}>
            {t('unfold.coordination.open', 'Open chat')}
            <ArrowUpRight />
          </Button>
        )}
      </div>
    </>
  )
}

export function LeadChats(props: Props) {
  const { chat, visit, back } = props
  const t = useTranslate()
  const selected = chat.chats.find((line) => line.key === chat.openChat)
  const title = t('unfold.chat.list', 'Chats')
  return (
    <>
      <header className="flex min-h-10 shrink-0 items-center gap-2 border-b px-3 py-1 text-sm font-medium">
        {chat.openChat && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('unfold.chat.back', 'Back to chats')}
            onClick={() => chat.showChat(undefined)}
          >
            <ChevronLeft />
          </Button>
        )}
        <span className="min-w-0 flex-1 wrap-anywhere">
          {selected ? destination(selected, t).label : title}
        </span>
        {selected && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('unfold.coordination.open', 'Open chat')}
            onClick={() => visit(selected.key)}
          >
            <ArrowUpRight />
          </Button>
        )}
        <Button variant="ghost" size="sm" className="@min-[42rem]/lead:hidden" onClick={back}>
          {t('unfold.lead.title', 'Project lead')}
        </Button>
      </header>
      <div className={cn('min-h-0 flex-1 flex-col', chat.openChat ? 'hidden' : 'flex')}>
        <ChatList chat={chat} select={chat.showChat} />
      </div>
      {selected ? (
        <ChatBody key={selected.thread.saved?.chat ?? selected.key} {...props} line={selected} />
      ) : (
        chat.openChat && (
          <p className="p-4 text-sm text-muted-foreground">
            {t('unfold.chat.gone', 'This chat is no longer available in this project.')}
          </p>
        )
      )}
    </>
  )
}
