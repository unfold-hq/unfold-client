import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { available, destination, placeOf } from './lead-session-info'
import { capacity, changed, packet, ready, sameDestination, type Job } from './lead-book'
import { DestinationButton, PickDestination } from './LeadOverview'
import type { Chat } from './LeadDialogue'

type Props = {
  chat: Chat
  visit: (key: string) => void
  draft: (text: string, managed: boolean) => void
}
function Task({ chat, visit, row, draft }: { row: Job } & Props) {
  const t = useTranslate()
  const [choosing, choose] = useState(false)
  const { book, update, check, deliver, locked } = chat.log
  const { to, state } = row
  const line =
    typeof to === 'string'
      ? undefined
      : chat.chats.find((l) => l.key === to.key && sameDestination(destination(l, t), to))
  const stale = changed(row.context, book.notes, chat.activity)
  const edit = (patch: Partial<Job>) => update(row.id, { confirmed: false, ...patch })
  const canSend = line && available(line, t)
  const editable = state === 'draft'
  const live = state === 'accepted' || state === 'uncertain'
  return (
    <section className="space-y-3 border-t py-4 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2">
        {editable ? (
          <DestinationButton to={to} open={() => choose(true)} />
        ) : (
          typeof to !== 'string' && <b>{to.label}</b>
        )}
        {line && (
          <Button variant="link" size="sm" onClick={() => visit(line.key)}>
            {t('unfold.coordination.open', 'Open chat')}
          </Button>
        )}
        {!editable && (
          <span role="status">
            {state === 'accepted'
              ? t('unfold.coordination.accepted', 'Recorded in chat')
              : state === 'uncertain'
                ? t('unfold.coordination.uncertain', 'Delivery unknown')
                : state === 'verified'
                  ? t('unfold.coordination.checked', 'Result checked')
                  : state === 'closed'
                    ? t('unfold.coordination.closed', 'Closed locally')
                    : t('unfold.coordination.failed', 'Not delivered')}
          </span>
        )}
      </div>
      {line && <p className="text-xs text-muted-foreground">{placeOf(line, t)}</p>}
      {line?.thread.currentAgentState && (
        <p className="text-xs">
          {line.thread.currentAgentEntry?.lastAssistantMessage || line.thread.responsePreview}
        </p>
      )}
      {!!row.context.length && (
        <p className="text-xs">{row.context.map((c) => `${c.title} v${c.revision}`).join(' · ')}</p>
      )}
      {row.reason && <p className="text-xs text-muted-foreground">{row.reason}</p>}
      {choosing && (
        <PickDestination
          chat={chat}
          select={(next) => edit({ to: next, reason: undefined })}
          close={() => choose(false)}
        />
      )}
      {editable ? (
        <Textarea
          aria-label={t('unfold.coordination.task', 'Proposed message')}
          value={row.text}
          maxLength={2000}
          onChange={(e) => edit({ text: e.target.value })}
        />
      ) : (
        <p className="whitespace-pre-wrap">{row.text}</p>
      )}
      <Conditions chat={chat} row={row} edit={edit} />
      {editable && to !== 'here' && (
        <Availability chat={chat} row={row} visit={visit} canSend={!!canSend} />
      )}{' '}
      {row.reply && (
        <blockquote className="whitespace-pre-wrap border-l pl-3">{row.reply}</blockquote>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {editable && to !== 'here' && (
          <Button
            size="sm"
            disabled={
              locked || !!stale.length || !ready(book, row) || (typeof to !== 'string' && !canSend)
            }
            onClick={() =>
              typeof to === 'string' ? draft(packet(row), to === 'managed') : void deliver(row)
            }
          >
            {to === 'new'
              ? t('unfold.coordination.createDraft', 'Create draft')
              : to === 'managed'
                ? t('unfold.coordination.openManaged', 'Review in Unfold')
                : t('unfold.coordination.send', 'Send to this chat')}
          </Button>
        )}
        {editable && to === 'here' && (
          <Button
            size="sm"
            onClick={() => {
              if (chat.log.change((b) => ({ ...b, jobs: b.jobs.filter((j) => j.id !== row.id) }))) {
                chat.setDraft((prev) => [prev, row.text].filter(Boolean).join('\n'))
                chat.selectTarget('here')
                chat.setTab('conversation')
              }
            }}
          >
            {t('unfold.coordination.returnDraft', 'Return to Project lead draft')}
          </Button>
        )}
        {live && (
          <Button size="sm" variant="outline" disabled={locked} onClick={() => check(row)}>
            {t('unfold.coordination.verify', 'Check receipt and reply')}
          </Button>
        )}
        {state === 'accepted' && row.reply && (
          <Button size="sm" onClick={() => update(row.id, { state: 'verified' })}>
            {t('unfold.coordination.verifyResult', 'I verified the result')}
          </Button>
        )}
        {state === 'refused' && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => edit({ state: 'draft', sentAt: undefined })}
          >
            {t('unfold.coordination.correct', 'Edit draft')}
          </Button>
        )}
        {live && (
          <Button
            size="sm"
            variant="ghost"
            disabled={locked}
            onClick={() => update(row.id, { state: 'closed' })}
          >
            {t('unfold.coordination.release', 'Release slot without verifying')}
          </Button>
        )}
        {!live && !book.jobs.some((j) => j.after === row.id) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              chat.log.change((b) => ({ ...b, jobs: b.jobs.filter((j) => j.id !== row.id) }))
            }
          >
            {t('unfold.coordination.remove', 'Remove from list')}
          </Button>
        )}
      </div>
    </section>
  )
}

export function LeadTasks(props: Props) {
  const t = useTranslate()
  const { book, change } = props.chat.log
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">
        {t('unfold.coordination.review', 'Review proposed work')}
      </h2>
      <p className="text-sm">
        {t(
          'unfold.coordination.tasksHelp',
          'Each message needs your choice. Only its text and attached notes go with it. Checking a receipt never resends work.'
        )}
      </p>
      <details>
        <summary className="cursor-pointer">
          {t('unfold.coordination.capacity', 'Personal chat limits')} ·{' '}
          {book.jobs.filter((j) => j.state === 'accepted' || j.state === 'uncertain').length} /{' '}
          {book.limit}
        </summary>
        <div className="my-2 flex flex-wrap gap-3">
          <label>
            {t('unfold.coordination.slots', 'Open assignments')}
            <select
              className="ml-2 rounded-md border bg-background p-1"
              value={book.limit}
              onChange={(e) => change((b) => ({ ...b, limit: Number(e.target.value) }))}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            {t('unfold.coordination.budget', 'Planning budget in USD')}
            <Input
              inputMode="decimal"
              value={book.budget}
              onChange={(e) => change((b) => ({ ...b, budget: e.target.value }))}
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            'unfold.coordination.budgetHelp',
            'Applies to personal sends in this list. Enter estimates to plan a budget. These are not spending controls. Ploeg authorizes managed work separately.'
          )}
        </p>
      </details>
      {book.jobs.length === 0 && (
        <p>{t('unfold.coordination.empty', 'Use @ or preview a message to prepare work.')}</p>
      )}
      {book.jobs.map((row) => (
        <Task {...props} key={row.id} row={row} />
      ))}
    </div>
  )
}

function Conditions({
  chat,
  row,
  edit
}: {
  chat: Chat
  row: Job
  edit: (patch: Partial<Job>) => void
}) {
  const t = useTranslate()
  const { book } = chat.log
  const { to, state } = row
  const previous = book.jobs
    .slice(0, book.jobs.indexOf(row))
    .filter((j) => typeof j.to !== 'string' && j.state !== 'closed')
  const editable = state === 'draft'
  return (
    <>
      {' '}
      {editable && to !== 'here' && (
        <details>
          <summary className="cursor-pointer">
            {t('unfold.coordination.conditions', 'Context and conditions')} · {row.context.length}
          </summary>
          <div className="mt-2 space-y-3">
            {!!chat.references.length && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => edit({ context: chat.references })}
              >
                {t('unfold.coordination.include', 'Attach selected notes')} ·{' '}
                {chat.references.length}
              </Button>
            )}
            {!!row.context.length && (
              <Button size="sm" variant="ghost" onClick={() => edit({ context: [] })}>
                {t('unfold.coordination.detach', 'Remove notes')}
              </Button>
            )}
            {!!previous.length && (
              <label className="block">
                {t('unfold.coordination.after', 'Wait for a checked result')}
                <select
                  className="mt-1 block w-full rounded-md border bg-background p-2"
                  value={row.after ?? ''}
                  onChange={(e) => edit({ after: e.target.value })}
                >
                  <option value="">{t('unfold.coordination.independent', 'Independent')}</option>
                  {previous.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.text}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block">
              {t('unfold.coordination.needs', 'Required tools or folder')}
              <Input
                value={row.requirement ?? ''}
                maxLength={220}
                onChange={(e) => edit({ requirement: e.target.value })}
              />
            </label>
            {typeof to !== 'string' && (
              <>
                <label className="block">
                  {t('unfold.coordination.reserve', 'Exclusive resource name for this project')}
                  <Input
                    value={row.resource ?? ''}
                    maxLength={100}
                    onChange={(e) => edit({ resource: e.target.value })}
                  />
                </label>
                <label className="block">
                  {t('unfold.coordination.estimate', 'Estimated cost in USD')}
                  <Input
                    inputMode="decimal"
                    value={row.estimate ?? ''}
                    onChange={(e) => edit({ estimate: e.target.value })}
                  />
                </label>
              </>
            )}
          </div>
        </details>
      )}
      {row.requirement && editable && to !== 'here' && (
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={!!row.confirmed}
            onChange={(e) => edit({ confirmed: e.target.checked })}
          />
          {t('unfold.coordination.checkedTools', 'I checked this destination for {{needs}}.', {
            needs: row.requirement
          })}
        </label>
      )}
      {to !== 'here' && (
        <details>
          <summary className="cursor-pointer text-xs">
            {t('unfold.coordination.packet', 'Exact message and reference')}
          </summary>
          <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted p-3">{packet(row)}</p>
        </details>
      )}
    </>
  )
}
function Availability({
  chat,
  visit,
  row,
  canSend
}: Pick<Props, 'chat' | 'visit'> & { row: Job; canSend: boolean }) {
  const t = useTranslate()
  const { book } = chat.log
  const { to } = row
  const { full, over, owner, waiting, prior, total } = capacity(book, row)
  const stale = changed(row.context, book.notes, chat.activity)
  return (
    <div role="status" className="space-y-1 text-xs">
      {!!stale.length && (
        <p>
          {t(
            'unfold.coordination.stale',
            'Source changed. Replace or remove the attached version.'
          )}{' '}
          {stale.map((x) => x.title).join(', ')}
        </p>
      )}
      {waiting && (
        <p>
          {t('unfold.coordination.waitResult', 'Waiting for a checked result')} · {prior?.text}
        </p>
      )}
      {row.text.trimStart().startsWith('/') && (
        <p>{t('unfold.coordination.commands', 'Use commands directly in their own chat.')}</p>
      )}
      {typeof to !== 'string' && (
        <>
          {!canSend && (
            <p>
              {t(
                'unfold.coordination.notReady',
                'Open the destination and resolve pending work before sending. Your draft stays here.'
              )}
            </p>
          )}
          {owner && (
            <p>
              {t('unfold.coordination.busy', 'Chat or resource in use')} · {owner.text}
              {typeof owner.to !== 'string' && (
                <Button
                  size="sm"
                  variant="link"
                  onClick={() => {
                    if (typeof owner.to !== 'string') {
                      visit(owner.to.key)
                    }
                  }}
                >
                  {t('unfold.coordination.openExisting', 'Open existing work')}
                </Button>
              )}
            </p>
          )}
          {full && <p>{t('unfold.coordination.full', 'No free slots in this project.')}</p>}
          {over && (
            <p>
              {t(
                'unfold.coordination.over',
                'The estimate is missing or exceeds the planning budget.'
              )}
            </p>
          )}
          <p>
            {total === null
              ? t('unfold.coordination.noPrice', 'Cost unknown. Sending can start paid work.')
              : t(
                  'unfold.coordination.total',
                  'Estimated total including this message is {{amount}} USD. Actual charges can differ.',
                  { amount: (total / 100).toFixed(2) }
                )}
          </p>
        </>
      )}
    </div>
  )
}
