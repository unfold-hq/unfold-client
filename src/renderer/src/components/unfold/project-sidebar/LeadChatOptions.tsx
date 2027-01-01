import { MessageSquare, ArrowUpRight, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { ConsultChats } from './ConsultChats'
import type { LeadState } from './ProjectLead'

export function LeadChatOptions({
  lead,
  from,
  actions
}: {
  from: () => void
  lead: LeadState
  actions: UnifiedThreadActions
}) {
  const {
    t,
    route,
    live,
    setLive,
    sending,
    done,
    question,
    setQuestion,
    setSelected,
    setOpen,
    suggested,
    sources,
    receipts,
    setReceipts,
    sendQuestions,
    targets
  } = lead
  return (
    <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,7fr)_minmax(0,3fr)] sm:grid-cols-[minmax(0,1fr)_minmax(230px,32%)] sm:grid-rows-1">
      <ConsultChats
        from={from}
        route={route}
        live={live}
        switchLive={() => setLive((value) => !value)}
        locked={sending || done}
        question={question}
        change={setQuestion}
        chats={lead.chats}
        selected={lead.selected}
        remove={(key) => setSelected((keys) => keys.filter((item) => item !== key))}
        visit={(line) => {
          setOpen(false)
          actions.open(line.thread)
        }}
      >
        <div className="mt-4">
          <h2 className="text-lg font-medium">
            {t('unfold.lead.compare', 'Ask once and compare replies')}
          </h2>
          <p className="my-2 text-muted-foreground">
            {t(
              'unfold.lead.select',
              'Select open chats in this project. Each receives only the question below, with its normal tools and costs.'
            )}
          </p>
          <textarea
            className="mt-3 w-full resize-none rounded-lg border bg-muted/40 p-3"
            rows={3}
            disabled={sending || done || route.busy || route.finished}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={t('unfold.lead.question', 'What do you need to know?')}
            aria-label={t('unfold.lead.question', 'What do you need to know?')}
          />
          {!done && !sending && suggested.length > 0 && (
            <div className="my-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {t('unfold.lead.matches', 'Named in your question')}
              </span>
              {suggested.map(({ key, thread }) => (
                <Button
                  variant="outline"
                  size="xs"
                  key={key}
                  onClick={() => setSelected((keys) => [...keys, key])}
                >
                  + {threadRowTitle(thread, undefined, t)} · {thread.worktree.displayName}
                </Button>
              ))}
            </div>
          )}
          {sources.map(({ key, thread }) => {
            const session = chatPaneKeySessionId(thread.paneKey)
            return (
              <section className="my-3 rounded-lg border p-4" key={key}>
                <div className="flex items-center justify-between gap-2">
                  <strong className="break-words">{threadRowTitle(thread, undefined, t)}</strong>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setOpen(false)
                      actions.open(thread)
                    }}
                  >
                    {t('unfold.lead.visit', 'Open chat')}
                  </Button>
                </div>
                <p role="status" className="my-2 text-xs text-muted-foreground">
                  {!session || thread.saved
                    ? t('unfold.lead.unavailable', 'Open a native chat to send a question.')
                    : receipts[session]?.message || thread.worktree.displayName}
                </p>
                <p className="text-xs font-medium">
                  {session && receipts[session]
                    ? receipts[session]?.previous === thread.responsePreview
                      ? t('unfold.lead.earlier', 'Earlier preview')
                      : t('unfold.lead.updated', 'Updated preview')
                    : t('unfold.lead.recent', 'Latest preview')}
                </p>
                <p className="whitespace-pre-wrap break-words">
                  {thread.responsePreview ||
                    t('unfold.lead.noReply', 'No reply preview available.')}
                </p>
              </section>
            )
          })}
          {done ? (
            <Button
              disabled={sending}
              onClick={() => {
                setReceipts({})
                setQuestion('')
                setSelected([])
              }}
            >
              {t('unfold.lead.next', 'New question')}
            </Button>
          ) : (
            <Button
              disabled={
                sending || !question.trim() || !targets.size || targets.size !== sources.length
              }
              onClick={() => void sendQuestions()}
            >
              {t('unfold.lead.sendTo', 'Send to selected chats ({{count}})', {
                count: sources.length
              })}
            </Button>
          )}
        </div>
      </ConsultChats>
      <ChatList lead={lead} actions={actions} />
    </div>
  )
}
function ChatList({
  lead,
  actions
}: {
  lead: LeadState
  actions: UnifiedThreadActions
}): React.JSX.Element {
  const {
    t,
    filter,
    setFilter,
    selected,
    setSelected,
    sending,
    chats,
    waiting,
    done,
    route,
    setOpen
  } = lead
  return (
    <aside className="min-h-0 overflow-y-auto scrollbar-sleek border-t bg-muted/25 p-4 sm:border-t-0 sm:border-l">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <MessageSquare className="size-4" />
        {t('unfold.lead.chats', 'Project chats')} · {chats.length}
      </h3>
      <p className="my-2 text-xs text-muted-foreground">
        {route.finished || done
          ? t('unfold.consult.fixed', 'Start a new question to change sources.')
          : route.busy || sending
            ? t('unfold.consult.working', 'Selection is locked while the question is running.')
            : t('unfold.consult.list', 'Select a chat to choose sources manually.')}
      </p>
      {chats.length === 0 && (
        <p className="my-4 text-sm text-muted-foreground">
          {t('unfold.lead.empty', 'Open a chat in this project to include it here.')}
        </p>
      )}
      {chats.length > 0 && (
        <label className="mb-3 flex items-center gap-2 rounded-md border bg-background px-2 py-1.5">
          <Search className="size-3.5" />
          <input
            className="min-w-0 flex-1 bg-transparent text-sm"
            placeholder={t('unfold.lead.find', 'Find a chat')}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
      )}
      {[...waiting, ...chats.filter((line) => !waiting.includes(line))].map((line) => {
        const { key, thread } = line
        const name = threadRowTitle(thread, undefined, t)
        if (!name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())) {
          return null
        }
        return (
          <div key={key} className="flex items-start gap-2 border-b py-3 text-sm">
            <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-1"
                disabled={sending || done || route.busy || route.finished}
                checked={selected.includes(key)}
                onChange={() => {
                  if (
                    route.mode === 'auto' ||
                    (route.mode === 'pick' && route.stage !== 'review')
                  ) {
                    route.reset('manual')
                  }
                  setSelected((keys) =>
                    keys.includes(key) ? keys.filter((id) => id !== key) : [...keys, key]
                  )
                }}
              />
              <span className="min-w-0 break-words">
                {name}
                <span className="block text-xs text-muted-foreground">
                  {thread.worktree.displayName}
                </span>
                {waiting.includes(line) && (
                  <span className="text-xs text-agent-question-text">
                    {t('unfold.lead.waiting', 'Needs attention')}
                  </span>
                )}
              </span>
            </label>
            <Button
              size="xs"
              variant="ghost"
              aria-label={t('unfold.lead.open', 'Open {{name}}', { name })}
              onClick={() => {
                setOpen(false)
                actions.open(thread)
              }}
            >
              <ArrowUpRight className="size-4" />
            </Button>
          </div>
        )
      })}
    </aside>
  )
}
