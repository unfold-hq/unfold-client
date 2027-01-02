import { capacity, changed, type Job } from './lead-book'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { askUnfold } from '../connection/unfold-client'
import { schedule } from './lead-admission'
import { ticketFor } from './lead-session-info'

import type { Chat } from './LeadDialogue'

export function Workspace({
  row,
  chat,
  edit
}: {
  row: Job
  chat: Chat
  edit: (patch: Partial<Job>) => void
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const { to } = row
  if (typeof to === 'string') {
    return null
  }
  const line = chat.chats.find((l) => l.key === to.key)
  const access = row.access
  return (
    <section className="space-y-2 text-xs">
      {row.state === 'draft' && (
        <>
          <details className="space-y-2">
            <summary className="cursor-pointer">
              {t('unfold.access.required', 'Check folder, browser and tools')}
            </summary>
            <label className="block">
              {t('unfold.access.path', 'Required workspace path')}
              <Input
                placeholder={line?.thread.worktree.path}
                value={row.folder ?? ''}
                onChange={(e) => edit({ folder: e.target.value })}
              />
            </label>
            <label className="block">
              {t('unfold.access.names', 'Required MCP tools, separated by commas')}
              <Input value={row.tools ?? ''} onChange={(e) => edit({ tools: e.target.value })} />
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!!row.browser}
                onChange={(e) => edit({ browser: e.target.checked })}
              />
              {t('unfold.access.browser', 'Require a connected browser navigation tool')}
            </label>
          </details>
          <div>
            {to.host} · {line?.thread.worktree.path}
          </div>
          <p>
            {t('unfold.access.files', 'No workspace files will be transferred. Included notes')} ·{' '}
            {row.context.length}
          </p>
          {row.context.map((c) => (
            <details key={c.key}>
              <summary className="cursor-pointer">
                {c.title} ·{' '}
                {t('unfold.library.version', 'Version {{number}}', { number: c.revision ?? '—' })}
              </summary>
              <p className="whitespace-pre-wrap">{c.text}</p>
            </details>
          ))}
          <Button size="sm" variant="outline" onClick={() => void chat.log.probe(row)}>
            {t('unfold.access.check', 'Check destination')}
          </Button>
        </>
      )}
      {access && (
        <p>
          {t('unfold.access.mode', 'Reported settings')} ·{' '}
          {access.modes.join(' · ') || t('unfold.access.unknown', 'Permissions unknown')} ·{' '}
          {access.tools.join(', ')}
        </p>
      )}
      {row.receiptAt && (
        <p>
          {t('unfold.access.read', 'Read from destination journal')} ·{' '}
          {new Date(row.receiptAt).toLocaleString(locale)}
        </p>
      )}
      {!!row.mismatch?.length && (
        <div role="alert">
          <b>{t('unfold.access.missing', 'Missing or changed at destination')}</b>
          {row.mismatch.map((item, i) => (
            <p key={JSON.stringify([item, i])}>
              {item === '≠' ? t('unfold.access.differ', 'Extra text or a different order') : item}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}

export function Planner({ chat }: { chat: Chat }) {
  const t = useTranslate()
  const { book, update, change } = chat.log
  const usd = new Intl.NumberFormat(useIntlLocale(), {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'code'
  })
  const drafts = book.jobs.filter((j) => j.state === 'draft' && typeof j.to !== 'string')
  const plan = schedule(book)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [allowances, setAllowances] = useState<string[]>([])
  async function tracker() {
    const id = chat.projectId
    if (!id || loading) {
      return
    }
    setLoading(true)
    setMessage('')
    setAllowances([])
    const result = await askUnfold('project-tickets', { id }).catch(() => undefined)
    const list = result?.lists.flatMap((l) => (l.problem ? [] : l.tickets)) ?? []
    const order = new Map<string, number>()
    for (const row of drafts) {
      const to = row.to
      const line = typeof to === 'string' ? undefined : chat.chats.find((l) => l.key === to.key)
      const ticket = line && ticketFor(line, t)
      if (!ticket) {
        continue
      }
      const index = list.findIndex((r) => r.id === ticket.taskId && r.source === ticket.sourceId)
      if (index !== -1) {
        order.set(row.id, index + 1)
      }
    }
    change((b) => ({
      ...b,
      jobs: b.jobs.map((j) => (drafts.includes(j) ? { ...j, rank: order.get(j.id) } : j))
    }))
    setMessage(
      result
        ? t(
            'unfold.plan.ranked',
            'Tracker list positions found for {{count}} drafts. Unranked drafts follow in creation order.',
            { count: order.size }
          )
        : t('unfold.plan.fail', 'Tracker order is unavailable.')
    )
    setLoading(false)
  }
  async function teams(row: Job) {
    const to = row.to
    const line = typeof to === 'string' ? undefined : chat.chats.find((l) => l.key === to.key)
    const ticket = line && ticketFor(line, t)
    if (!ticket || !chat.projectId) {
      return
    }
    setAllowances([])
    setLoading(true)
    const result = await askUnfold('ticket-teams', {
      source: ticket.sourceId,
      id: ticket.taskId,
      project: chat.projectId
    }).catch(() => undefined)
    setAllowances([
      ticket.identifier ?? ticket.title,
      ...(result?.teams.length
        ? result.teams.map((team) => `${team.id} · ${team.spend}`)
        : [t('unfold.plan.noLimit', 'No team allowance reported')])
    ])
    setLoading(false)
  }
  if (!drafts.length) {
    return null
  }
  return (
    <details open={plan.length > 0} className="space-y-2">
      <summary className="cursor-pointer">
        {t('unfold.plan.try', 'Plan a combination')} · {plan.filter((p) => p.admitted).length} /{' '}
        {plan.length}
      </summary>
      <p className="text-xs">
        {t(
          'unfold.plan.explain',
          'This checks slots, estimated spend, dependencies and reservations. Check each destination separately before sending. Managed starts need approval from Ploeg.'
        )}
      </p>
      {chat.projectId && (
        <Button size="sm" disabled={loading} variant="outline" onClick={() => void tracker()}>
          {t('unfold.plan.order', 'Refresh tracker order')}
        </Button>
      )}
      {message && <p>{message}</p>}
      {drafts.map((j) => (
        <div key={j.id} className="space-y-1">
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={!!j.selected}
              onChange={(e) => update(j.id, { selected: e.target.checked })}
            />
            {j.rank && `#${j.rank}`} {j.text} ·{' '}
            {j.estimate && /^\d{1,7}(?:[.,]\d{1,2})?$/.test(j.estimate)
              ? usd.format(Number(j.estimate.replace(',', '.')))
              : t('unfold.plan.unknown', 'Cost unknown')}
          </label>
          {chat.projectId && j.rank && (
            <Button variant="link" size="sm" disabled={loading} onClick={() => void teams(j)}>
              {t('unfold.plan.teams', 'Check managed team allowances')}
            </Button>
          )}
        </div>
      ))}
      {!!allowances.length && <p>{allowances.join(' · ')}</p>}
      {plan.map((p) => (
        <div key={p.row.id} className="border-t pt-2">
          <b>
            {p.admitted
              ? t('unfold.plan.fits', 'Fits')
              : p.full
                ? t('unfold.coordination.full', 'No free slots in this project.')
                : p.over
                  ? t(
                      'unfold.coordination.over',
                      'The estimate is missing or exceeds the planning budget.'
                    )
                  : p.owner
                    ? t('unfold.coordination.busy', 'Chat or resource in use')
                    : t('unfold.plan.hold', 'Waiting for conditions')}
          </b>{' '}
          · {p.row.text}
          <p className="text-xs">
            {p.pending + Number(p.admitted)} / {book.limit} ·{' '}
            {t('unfold.plan.if', 'Estimate including this request')} ·{' '}
            {p.total === null
              ? t('unfold.plan.unknown', 'Cost unknown')
              : usd.format(p.total / 100)}
          </p>
        </div>
      ))}
    </details>
  )
}

export function Availability({
  chat,
  visit,
  row,
  canSend
}: {
  chat: Chat
  visit: (key: string) => void
  row: Job
  canSend: boolean
}) {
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
      {row.joined && (
        <div>
          <p>
            {t('unfold.plan.joined', 'Following this assignment without starting a second one')} ·{' '}
            {prior?.text}
          </p>
          {prior?.reply && <blockquote>{prior.reply}</blockquote>}
          {prior?.state === 'verified' &&
            !stale.length &&
            (!row.after || book.jobs.some((j) => j.id === row.after && j.state === 'verified')) &&
            prior.resource?.trim().toLowerCase() === row.resource?.trim().toLowerCase() && (
              <Button
                size="sm"
                onClick={() => chat.log.update(row.id, { state: 'verified', reply: prior.reply })}
              >
                {t('unfold.plan.use', 'Accept the checked result for this assignment')}
              </Button>
            )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => chat.log.update(row.id, { joined: undefined })}
          >
            {t('unfold.plan.leave', 'Leave and keep draft')}
          </Button>
        </div>
      )}
      {waiting && !row.joined && (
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
              {t('unfold.coordination.busy', 'Chat or resource in use')} · {owner.text} ·{' '}
              {typeof owner.to !== 'string' && owner.to.label}
              {!row.joined &&
                !!row.resource?.trim() &&
                row.resource.trim().toLowerCase() === owner.resource?.trim().toLowerCase() && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      chat.log.update(row.id, {
                        joined: owner.id,
                        access: undefined,
                        selected: false
                      })
                    }
                  >
                    {t('unfold.plan.join', 'Join existing test')}
                  </Button>
                )}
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
