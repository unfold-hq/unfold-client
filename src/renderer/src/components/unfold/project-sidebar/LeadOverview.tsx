import { LeadQuestions, SavedAnswers } from './LeadQuestions'
import { useState } from 'react'
import { ArrowUpRight, AtSign, CircleHelp } from 'lucide-react'
import {
  AGENT_LIST_STATUS_RANK,
  agentListStatusNeedsYou
} from '#shared/agent-status/presentation/agent-list-status'
import { activityStatusLabel } from '../../activity/threads/activity-thread-presentation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandItem,
  CommandEmpty
} from '@/components/ui/command'
import { RelativeTimeLabel } from '@/components/relative-time-label'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { destination, leadStatus, placeOf } from './lead-session-info'
import type { Job } from './lead-book'
import type { Chat } from './LeadDialogue'

export function PickDestination({
  chat,
  select,
  close
}: {
  chat: Chat
  select: (d: Job['to']) => void
  close: () => void
}) {
  const t = useTranslate()
  function choose(d: Job['to']) {
    select(d)
    close()
  }
  return (
    <CommandDialog
      open
      title={t('unfold.coordination.dest', 'Choose a destination')}
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <CommandInput
        placeholder={t('unfold.coordination.find', 'Search chats, folders or Work Items')}
      />
      <CommandList>
        <CommandEmpty>{t('unfold.coordination.none', 'No matching chats')}</CommandEmpty>
        <CommandItem onSelect={() => choose('here')}>
          {t('unfold.coordination.here', 'Project lead')}
        </CommandItem>
        <CommandItem onSelect={() => choose('new')}>
          {t('unfold.coordination.new', 'New chat draft')}
        </CommandItem>
        <CommandItem onSelect={() => choose('managed')}>
          {t('unfold.coordination.managed', 'Managed work in Unfold')}
        </CommandItem>
        {chat.chats.map((line) => {
          const d = destination(line, t)
          const place = placeOf(line, t)
          return (
            <CommandItem
              key={line.key}
              value={line.key}
              keywords={[d.label, place]}
              className="flex-col items-start whitespace-normal wrap-anywhere"
              onSelect={() => choose(d)}
            >
              <span>{d.label}</span>
              <span className="text-xs text-muted-foreground">
                {place} · {activityStatusLabel(leadStatus(line), t)}
              </span>
              {line.thread.latestTimestamp > 0 && (
                <span className="text-xs text-muted-foreground">
                  <RelativeTimeLabel at={new Date(line.thread.latestTimestamp).toISOString()} />
                </span>
              )}
            </CommandItem>
          )
        })}
      </CommandList>
    </CommandDialog>
  )
}
export function DestinationButton({ to, open }: { to: Job['to']; open: () => void }) {
  const t = useTranslate()
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-auto min-h-8 max-w-full whitespace-normal wrap-anywhere text-left"
      title={t('unfold.coordination.dest', 'Choose a destination')}
      onClick={open}
    >
      <AtSign />
      <span className="sr-only">{t('unfold.coordination.dest', 'Choose a destination')}</span>
      {to === 'here'
        ? t('unfold.coordination.here', 'Project lead')
        : to === 'new'
          ? t('unfold.coordination.new', 'New chat draft')
          : to === 'managed'
            ? t('unfold.coordination.managed', 'Managed work in Unfold')
            : to.label}
    </Button>
  )
}
export function overview(chat: Chat) {
  const before = new Map(chat.log.book.seen.map((row) => [row.key, row]))
  const rows = chat.chats.map((line, i) => {
    const current = chat.activity[i]
    const old = before.get(line.key)
    const events = current.records.filter(
      (_, index) => !old?.events?.includes(current.events[index])
    )
    const gap = old?.events?.length && !current.events.some((e) => old.events?.includes(e))
    return {
      line,
      status: leadStatus(line),
      events,
      gap,
      old,
      updated: events.length > 0 || !old || current.at !== old.at || current.status !== old.status
    }
  })
  return {
    rows,
    waiting: rows.filter((r) => agentListStatusNeedsYou(r.status)),
    working: rows.filter((r) => r.status === 'working' || r.status === 'monitoring').length,
    unknown: rows.filter((r) => r.status === 'unconfirmed' || r.status === 'unverifiable').length,
    updated: rows.filter((r) => r.updated).length
  }
}
export function LeadOverview({ chat, visit }: { chat: Chat; visit: (key: string) => void }) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const last = chat.turns.at(-1)
  const gone = chat.log.book.seen.filter((old) => !chat.activity.some((a) => a.key === old.key))
  const { rows, waiting, unknown, working, updated } = overview(chat)
  const [filter, setFilter] = useState('')
  const [changes, onlyChanges] = useState(false)
  const [needs, onlyWaiting] = useState(waiting.length > 0)
  const visible = rows
    .filter(
      ({ updated, line, status }) =>
        (!needs || agentListStatusNeedsYou(status)) &&
        (!changes || updated) &&
        (!filter ||
          `${destination(line, t).label} ${placeOf(line, t)}`
            .toLocaleLowerCase()
            .includes(filter.trim().toLocaleLowerCase()))
    )
    .sort(
      (a, b) =>
        AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status] ||
        b.line.thread.latestTimestamp - a.line.thread.latestTimestamp
    )
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">
        {t('unfold.coordination.overview', 'All project chats')} · {rows.length}
      </h2>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Button
          size="sm"
          variant={needs ? 'secondary' : 'outline'}
          aria-pressed={needs}
          onClick={() => onlyWaiting(!needs)}
        >
          {t('unfold.coordination.wait', 'Needs you')} · {waiting.length}
        </Button>
        <span>
          {t('unfold.coordination.active', 'Active')} · {working}
        </span>
        <span>
          {t('unfold.coordination.unknown', 'Unconfirmed')} · {unknown}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          'unfold.events.scope',
          'Changes from retained session events since the last checkpoint. A history gap may hide transitions.'
        )}
      </p>
      {last?.read && (
        <p className="text-xs">
          {t('unfold.events.last', 'Last answer')} ·{' '}
          {t(
            'unfold.coordination.evidence',
            '{{count}} sources used as input · {{partial}} incomplete histories',
            { count: last.read.length, partial: last.read.filter((s) => s.partial).length }
          )}
        </p>
      )}
      {gone.map((g) => (
        <p key={g.key}>
          {t('unfold.events.gone', 'No longer in project')} · {g.label ?? g.key}
        </p>
      ))}
      <Input
        aria-label={t('unfold.coordination.find', 'Search chats, folders or Work Items')}
        placeholder={t('unfold.coordination.find', 'Search chats, folders or Work Items')}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={changes ? 'secondary' : 'ghost'}
          aria-pressed={changes}
          onClick={() => onlyChanges(!changes)}
        >
          {t('unfold.coordination.updated', 'New or changed')} · {updated}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            chat.log.change((book) => ({
              ...book,
              seen: chat.activity.map(({ key, at, status, events }, i) => ({
                key,
                at,
                status,
                events,
                label: destination(chat.chats[i], t).label
              }))
            }))
            onlyChanges(false)
          }}
        >
          {t('unfold.coordination.seen', 'Mark overview as seen')}
        </Button>
      </div>
      <SavedAnswers chat={chat} />
      {!visible.length && <p>{t('unfold.coordination.none', 'No matching chats')}</p>}
      {visible.map(({ line, status, updated, events, gap, old }) => {
        const { thread, key } = line
        const entry = thread.currentAgentEntry ?? thread.paneEntry
        const message = entry?.lastAssistantMessageIsToolOutput
          ? ''
          : entry?.lastAssistantMessage || thread.responsePreview
        const d = destination(line, t)
        const at = entry?.updatedAt || thread.latestTimestamp
        return (
          <section key={key} className="space-y-1 border-t py-2 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {updated && <span>{t('unfold.coordination.changed', 'Changed')}</span>}
              {agentListStatusNeedsYou(status) && <CircleHelp className="size-4" />}
              <span>{activityStatusLabel(status, t)}</span>
              {at > 0 && (
                <span>
                  <RelativeTimeLabel at={new Date(at).toISOString()} />
                </span>
              )}
            </div>
            <Button
              className="h-auto max-w-full whitespace-normal text-left"
              size="sm"
              variant="link"
              onClick={() => visit(key)}
            >
              {d.label}
              <ArrowUpRight />
            </Button>
            <p className="text-xs text-muted-foreground">{placeOf(line, t)}</p>
            {agentListStatusNeedsYou(status) && (
              <LeadQuestions chat={chat} line={line} visit={visit} />
            )}
            {updated && (
              <details className="text-xs">
                <summary className="cursor-pointer">
                  {old
                    ? t('unfold.events.log', 'Changes since checkpoint')
                    : t('unfold.events.first', 'First seen here')}{' '}
                  · {events.length}
                </summary>
                {old && (
                  <p>
                    {t('unfold.events.previous', 'Previous checkpoint')} · {old.status} ·{' '}
                    {new Date(old.at).toLocaleString(locale)}
                  </p>
                )}
                {!!gap && <p>{t('unfold.events.gap', 'Earlier events unavailable')}</p>}
                {events.map(({ at, status }) => (
                  <p key={JSON.stringify([at, status])}>
                    {new Date(at).toLocaleString(locale)} · {activityStatusLabel(status, t)}
                  </p>
                ))}
                {!events.length && (
                  <p>{t('unfold.events.activity', 'New activity without a status change')}</p>
                )}
              </details>
            )}
            {message && (
              <details open={agentListStatusNeedsYou(status)}>
                <summary className="cursor-pointer text-xs">
                  {t('unfold.coordination.last', 'Last reported message')}
                </summary>
                <p className="mt-1 whitespace-pre-wrap">{message}</p>
              </details>
            )}
          </section>
        )
      })}
    </div>
  )
}
