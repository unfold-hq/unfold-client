import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { incoming, type IncomingTransfer, type TransferPreview } from '#shared/unfold/transfer'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { bindings, opaque, request, type Binding } from './connection'
import { TransferReview } from './TransferReview'

type Review = { item: IncomingTransfer; checkpoint: string; data: TransferPreview }
const guard = z.object({
  phase: z.string(),
  holder: z.string(),
  target: z.string().optional(),
  epoch: z.number(),
  checkpoint: z.string().optional(),
  expires: z.number().optional()
})

function portable(link: Binding, action: string, fields: Record<string, unknown> = {}) {
  return request(link, 'portable', { protocol: 1, action, ...fields })
}

async function current(link: Binding, item: IncomingTransfer) {
  const { chat, source, target, epoch, project } = item.session
  const state = guard.parse(await portable(link, 'inspect', { chat, epoch }))
  if (
    project !== link.id ||
    target !== link.generation ||
    state.phase !== 'restoring' ||
    state.holder !== source ||
    state.target !== target ||
    state.epoch !== epoch ||
    state.expires !== item.expires ||
    item.expires <= Date.now() ||
    !state.checkpoint
  ) {
    throw new Error('Transfer unavailable')
  }
  return state.checkpoint
}

export function IncomingTransfers({ link, repo }: { link: Binding; repo: string }) {
  const t = useTranslate()
  const [items, setItems] = useState<IncomingTransfer[]>()
  const [review, setReview] = useState<Review>()
  const [address, setAddress] = useState('')
  const [path, setPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef<string | null>(null)
  const live = useRef(false)
  const target = link.generation
  const active = () =>
    live.current &&
    bindings().some(
      (row) => row.generation === target && row.server === link.server && row.id === link.id
    )
  const load = async () => incoming.parse(await portable(link, 'incoming')).transfers
  useEffect(() => {
    live.current = true
    let cancelled = false
    void portable(link, 'incoming')
      .then((value) => {
        if (!cancelled) {
          setItems(incoming.parse(value).transfers)
        }
      })
      .catch(() => undefined)
    return () => {
      live.current = false
      cancelled = true
    }
  }, [link])
  if (!items || !window.api.unfold?.transfer) {
    return null
  }
  async function perform(task: () => Promise<void>) {
    setBusy(true)
    setFailed(false)
    try {
      if (active()) {
        await task()
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  async function prepare() {
    const result = await window.api.unfold?.transfer({ action: 'prepare', repo, target })
    if (result?.kind !== 'prepared') {
      throw new Error('Key unavailable')
    }
    setAddress(JSON.stringify({ target, publicKey: result.publicKey }))
  }
  async function inspect(item: IncomingTransfer) {
    const checkpoint = await current(link, item)
    const { chat, epoch } = item.session
    const { packet } = z
      .object({ packet: z.string().max(384 * 1024) })
      .parse(await portable(link, 'download', { chat, epoch }))
    if (!active()) {
      return
    }
    const result = await window.api.unfold?.transfer({
      action: 'review',
      target,
      repo,
      packet,
      checkpoint,
      session: item.session
    })
    if (result?.kind !== 'review') {
      throw new Error('Review unavailable')
    }
    if (active()) {
      setReview({ item, checkpoint, data: result.preview })
    }
  }
  async function accept({ item, checkpoint }: Review) {
    if (
      (pending.current !== checkpoint && (await current(link, item)) !== checkpoint) ||
      !active()
    ) {
      throw new Error('Transfer changed')
    }
    const result = await window.api.unfold?.transfer({
      action: 'restore',
      repo,
      target,
      checkpoint
    })
    if (result?.kind !== 'restored' || !active()) {
      throw new Error('Restore unavailable')
    }
    const { chat, epoch } = item.session
    const operation = await opaque(JSON.stringify([chat, epoch, 'ready']))
    pending.current = checkpoint
    const state = guard.parse(
      await portable(link, 'ready', { chat, epoch, operation, verified: true, checkpoint })
    )
    if (
      state.phase !== 'active' ||
      state.holder !== target ||
      state.epoch !== epoch + 1 ||
      !active()
    ) {
      throw new Error('Ownership not confirmed')
    }
    setPath(result.path)
    setItems([])
  }
  if (path && review) {
    return (
      <div role="status" className="flex flex-col gap-2 break-words">
        <strong>
          {t('unfold.pickup.done', 'Restored here. Open this folder in Unfold to continue.')}
        </strong>
        <code className="select-text break-all">{path}</code>
        <p className="select-text whitespace-pre-wrap">
          {Object.values(review.data.notes).join('\n\n')}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {failed && (
        <p role="alert">
          {t(
            'unfold.pickup.error',
            'Could not confirm the transfer. Check the original repository, receiving key and connection before retrying. Do not start a second agent.'
          )}
        </p>
      )}
      {review ? (
        <TransferReview
          data={review.data}
          expires={review.item.expires}
          busy={busy}
          cancel={() => setReview(undefined)}
          accept={() => void perform(() => accept(review))}
        />
      ) : (
        <>
          <Button disabled={busy} variant="outline" onClick={() => void perform(prepare)}>
            {t('unfold.pickup.prepare', 'Prepare to receive a session')}
          </Button>
          {address && (
            <>
              <p>
                {t(
                  'unfold.pickup.keep',
                  'Give this public address to the sending computer. Keep this window open until the transfer finishes.'
                )}
              </p>
              <textarea
                readOnly
                aria-label={t('unfold.pickup.address', 'Public receiving address')}
                value={address}
                onFocus={(e) => e.target.select()}
                className="rounded-md border bg-background p-2 font-mono text-xs"
              />
            </>
          )}
          {(address || items.length > 0) && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => void perform(async () => setItems(await load()))}
            >
              {t('unfold.pickup.check', 'Check for transfers')}
            </Button>
          )}
          {items.map((item) => (
            <Button
              key={item.session.chat}
              disabled={busy}
              variant="outline"
              onClick={() => void perform(() => inspect(item))}
            >
              {t('unfold.pickup.review', 'Review transfer {{id}}', {
                id: item.session.chat.slice(0, 8)
              })}
            </Button>
          ))}
        </>
      )}
    </div>
  )
}
