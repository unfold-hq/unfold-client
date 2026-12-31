import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { request, type Binding, type Conversation } from './connection'

export function ShareChat({
  chat,
  link,
  busy,
  perform
}: {
  chat: Conversation
  link: Binding
  busy: boolean
  perform: (action: () => Promise<void>) => Promise<void>
}) {
  const t = useTranslate()
  const dutch = useIntlLocale().startsWith('nl')
  const [confirming, confirm] = useState(false)
  return (
    <>
      {confirming && !chat.access && (
        <p>
          {dutch
            ? 'Ingelogde apps van je Unfold-account met projecttoegang kunnen de laatste 50 berichten en 20 opdrachten lezen en deze agent opdrachten geven. Dat kan geld kosten.'
            : t(
                'unfold.chat.shareWarning',
                'Signed-in apps on your Unfold account with project access can read the last 50 entries and 20 instructions and direct this agent. This can incur costs.'
              )}
        </p>
      )}
      <Button
        variant="outline"
        className="h-auto whitespace-normal"
        disabled={busy}
        onClick={() => {
          if (!chat.access && !confirming) {
            confirm(true)
            return
          }
          confirm(false)
          void perform(async () => {
            await request(link, 'portable', {
              protocol: 1,
              chat: chat.chat,
              ...(chat.access
                ? { action: 'unshare', access: chat.access }
                : { action: 'share', shareRevision: chat.shareRevision ?? 0, confirmed: true })
            })
          })
        }}
      >
        {chat.access
          ? dutch
            ? 'Delen stoppen'
            : t('unfold.chat.unshare', 'Stop sharing')
          : confirming
            ? dutch
              ? 'Lezen en aansturen toestaan'
              : t('unfold.chat.confirmShare', 'Allow reading and steering')
            : dutch
              ? 'Chat delen met mijn apparaten'
              : t('unfold.chat.share', 'Share chat with my devices')}
      </Button>
      {confirming && !chat.access && (
        <Button variant="ghost" onClick={() => confirm(false)}>
          {t('unfold.chat.cancel', 'Cancel')}
        </Button>
      )}
    </>
  )
}
