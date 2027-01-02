import { useLayoutEffect, useRef, useState } from 'react'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { useTranslate } from '@/i18n/use-translate'
import type { ThreadLine } from './project-rows'
import type { useLeadBook } from './use-lead-book'
import { inspect } from './lead-inspection'
import { job, sameDestination } from './lead-book'
import { destination, available } from './lead-session-info'

export function useLeadChats(chats: ThreadLine[], log: ReturnType<typeof useLeadBook>) {
  const t = useTranslate()
  const current = useRef(chats)
  const latest = useRef(log.book)
  useLayoutEffect(() => {
    latest.current = log.book
  }, [log.book])
  useLayoutEffect(() => {
    current.current = chats
    return () => {
      current.current = []
    }
  }, [chats])
  const [openChat, open] = useState<string>()
  const [viewing, setViewing] = useState(false)
  const [receipts, report] = useState<Record<string, string>>({})
  const [replying, setReplying] = useState<string>()
  const inFlight = useRef(false)
  function showChat(next?: string) {
    open(next)
    setViewing(true)
  }
  function editReply(scope: string, value: string) {
    log.change((b) => ({ ...b, replies: { ...b.replies, [scope]: value } }))
  }
  async function reply(line: ThreadLine, scope: string) {
    const value = log.book.replies?.[scope]?.trim()
    if (!value || inFlight.current || line.key !== openChat) {
      return
    }
    const to = destination(line, t)
    if (!to.session || scope !== JSON.stringify([to.host, to.workspace, to.session])) {
      return
    }
    inFlight.current = true
    setReplying(scope)
    let message = t('unfold.lead.refused', 'Chat unavailable. Open it to continue.')
    try {
      const check = await inspect(line, t, job(value, to)).catch(() => undefined)
      const here = current.current.find((l) => l.key === line.key)
      if (
        check &&
        !check.busy &&
        here &&
        available(here, t) &&
        sameDestination(destination(here, t), to) &&
        latest.current.replies?.[scope]?.trim() === value &&
        log.change((b) => ({ ...b, replies: { ...b.replies, [scope]: '' } }))
      ) {
        message = t(
          'unfold.lead.unknown',
          'Delivery uncertain. Check the original chat before trying again.'
        )
        const result = await sendMessageToAgent({
          target: { kind: 'structured-session', sessionId: to.session },
          worktreeId: to.workspace,
          prompt: value
        }).catch(() => null)
        if (result?.status === 'sent') {
          message = ''
        } else if (result && result.status !== 'unconfirmed') {
          log.change((b) =>
            b.replies?.[scope] ? b : { ...b, replies: { ...b.replies, [scope]: value } }
          )
          message = t('unfold.lead.refused', 'Chat unavailable. Open it to continue.')
        }
      }
    } catch {
      message = t(
        'unfold.lead.unknown',
        'Delivery uncertain. Check the original chat before trying again.'
      )
    }
    report((prev) => ({ ...prev, [scope]: message }))
    inFlight.current = false
    setReplying(undefined)
  }
  return {
    viewing,
    setViewing,
    openChat,
    showChat,
    editReply,
    replying,
    reply,
    receipts,
    replies: log.book.replies ?? {}
  }
}
