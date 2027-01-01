import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { preview } from './LeadAnswer'
import { destination, placeOf } from './lead-session-info'
import type { Chat } from './LeadDialogue'

export type Transfer = { from: string; to: string; scope: string; expires: number; text: string }
export type Exchange = {
  scope: string
  project: string
  others: { key: string; name: string }[]
  offer?: Transfer
  setOffer: (next?: Transfer) => void
}

export function ShareNote({ exchange, chat }: { exchange: Exchange; chat: Chat }) {
  const t = useTranslate()
  const { offer, project, scope, others, setOffer } = exchange
  const now = useNowSnapshot(60000, (value) => value)
  const active =
    offer?.scope === scope &&
    offer.expires > now &&
    others.some((p) => p.key === offer.from || p.key === offer.to)
  const [text, change] = useState('')
  const [recipient, choose] = useState('')
  useEffect(() => {
    if (!offer) {
      return
    }
    const timer = setTimeout(() => setOffer(undefined), Math.max(0, offer.expires - Date.now()))
    return () => clearTimeout(timer)
  }, [offer, setOffer])
  if (active && offer.to === project) {
    return (
      <div className="space-y-2 rounded-lg border p-3">
        <p>
          {t('unfold.library.once', 'One-time decision from {{name}}', {
            name: others.find((p) => p.key === offer.from)?.name
          })}
        </p>
        <Button
          size="sm"
          disabled={!!chat.editor}
          onClick={() => {
            if (offer.expires > Date.now()) {
              chat.setEditor({
                title: t('unfold.library.decision', 'Decision text only'),
                text: offer.text,
                inputs: []
              })
            }
            setOffer(undefined)
          }}
        >
          {t('unfold.library.open', 'Open as a local draft')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOffer(undefined)}>
          {t('unfold.library.reject', 'Decline')}
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {active && offer.from === project && (
        <Button size="sm" variant="outline" onClick={() => setOffer(undefined)}>
          {t('unfold.library.revoke', 'Revoke one-time access')}
        </Button>
      )}
      {!active && others.length > 0 && (
        <details>
          <summary className="cursor-pointer">
            {t('unfold.library.share', 'Pass a decision to another local project')}
          </summary>
          <p className="my-2 text-xs">
            {t(
              'unfold.library.rules',
              'Only the text below becomes available once, for ten minutes in this window. No chat, source names or access to future changes.'
            )}
          </p>
          <select
            className="max-w-full rounded-md border bg-background p-2"
            aria-label={t('unfold.library.to', 'Receiving project')}
            value={recipient}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{t('unfold.library.choose', 'Choose a project')}</option>
            {others.map((p) => (
              <option value={p.key} key={p.key}>
                {p.name}
              </option>
            ))}
          </select>
          <Textarea
            className="my-2"
            maxLength={800}
            aria-label={t('unfold.library.decision', 'Decision text only')}
            value={text}
            onChange={(e) => change(e.target.value)}
          />
          <Button
            size="sm"
            disabled={!text.trim() || !others.some((p) => p.key === recipient)}
            onClick={() => {
              setOffer({ from: project, to: recipient, scope, expires: Date.now() + 600000, text })
              change('')
            }}
          >
            {t('unfold.library.grant', 'Allow once')}
          </Button>
        </details>
      )}
    </div>
  )
}

export function RoutingRules({ chat }: { chat: Chat }) {
  const t = useTranslate()
  const { book, change } = chat.log
  const rules = book.rules ?? []
  const [phrase, setPhrase] = useState('')
  const [key, select] = useState('')
  const [sample, tryText] = useState('')
  const line = chat.chats.find((row) => row.key === key)
  return (
    <details>
      <summary className="cursor-pointer">
        {t('unfold.library.rulesTitle', 'Local routing rules')} · {rules.length}
      </summary>
      <div className="my-2 space-y-2">
        <p>
          {t(
            'unfold.library.dry',
            'Try a message here. Rules only suggest destinations in the local preview. Nothing is sent.'
          )}
        </p>
        {rules.map((r) => (
          <p key={r.phrase} className="wrap-anywhere">
            {r.phrase} → {r.to.label}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                change((b) => ({
                  ...b,
                  rules: b.rules?.filter((rule) => rule.phrase !== r.phrase)
                }))
              }
            >
              {t('unfold.library.remove', 'Remove')}
            </Button>
          </p>
        ))}
        <label>
          {t('unfold.library.phrase', 'When the message contains')}
          <Input value={phrase} maxLength={100} onChange={(e) => setPhrase(e.target.value)} />
        </label>
        <select
          className="block w-full rounded-md border bg-background p-2"
          aria-label={t('unfold.coordination.dest', 'Choose a destination')}
          value={key}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{t('unfold.coordination.dest', 'Choose a destination')}</option>
          {chat.chats.map((row) => (
            <option key={row.key} value={row.key}>
              {destination(row, t).label} · {placeOf(row, t)}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="outline"
          disabled={
            !line ||
            phrase.trim().length < 2 ||
            rules.some((r) => r.phrase.toLowerCase() === phrase.trim().toLowerCase())
          }
          onClick={() => {
            if (
              line &&
              change((b) => ({
                ...b,
                rules: [...rules, { phrase: phrase.trim(), to: destination(line, t) }]
              }))
            ) {
              setPhrase('')
            }
          }}
        >
          {t('unfold.library.addRule', 'Save rule')}
        </Button>
        <label className="block">
          {t('unfold.library.test', 'Try a message locally')}
          <Textarea value={sample} maxLength={2000} onChange={(e) => tryText(e.target.value)} />
        </label>
        {sample.trim() &&
          preview(sample, chat, t).map((row) => (
            <p key={row.id}>
              {row.text} →{' '}
              {typeof row.to === 'string' ? t('unfold.lead.title', 'Project lead') : row.to.label} ·{' '}
              {row.reason}
            </p>
          ))}
      </div>
    </details>
  )
}
