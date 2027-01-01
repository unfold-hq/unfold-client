import { useLayoutEffect, useRef, useState } from 'react'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { useTranslate } from '@/i18n/use-translate'
import { numberedChat } from '../ticket-sheet/sheet'
import type { ThreadLine } from './project-rows'
import { available, destination, transport } from './lead-session-info'
import {
  blankBook,
  changed,
  packet,
  ready,
  receipt,
  sameDestination,
  type Activity,
  type Job,
  type LeadBook
} from './lead-book'

export function useLeadBook(identity: string, chats: ThreadLine[], activity: Activity[]) {
  const key = `unfold-coordination:${identity}`
  const t = useTranslate()
  const [error, warn] = useState('')
  const [book, setBook] = useState<LeadBook>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? blankBook()
    } catch {
      return blankBook()
    }
  })
  const [locked, setLocked] = useState(false)
  const current = useRef({ book, chats, activity })
  const mounted = useRef(true)
  useLayoutEffect(() => {
    current.current = { book, chats, activity }
  }, [book, chats, activity])
  useLayoutEffect(() => {
    mounted.current = true
    const reload = (e: StorageEvent) => {
      if (e.key === key) {
        try {
          setBook(JSON.parse(e.newValue ?? 'null') ?? blankBook())
        } catch {
          setLocked(true)
        }
      }
    }
    window.addEventListener('storage', reload)
    return () => {
      mounted.current = false
      window.removeEventListener('storage', reload)
    }
  }, [key])
  function change(fn: (old: LeadBook) => LeadBook) {
    if (!mounted.current) {
      return false
    }
    try {
      const before = current.current.book
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') ?? blankBook()
      if (JSON.stringify(saved) !== JSON.stringify(before)) {
        setBook(saved)
        warn(
          t('unfold.coordination.conflict', 'Project changed elsewhere. Review the latest draft.')
        )
        return false
      }
      const next = fn(before)
      localStorage.setItem(key, JSON.stringify(next))
      current.current.book = next
      setBook(next)
      warn('')
      return true
    } catch {
      warn(
        t(
          'unfold.coordination.saveFailed',
          'Could not save this change. Check local storage before continuing.'
        )
      )
      return false
    }
  }
  function update(id: string, patch: Partial<Job>) {
    return change((old) => ({
      ...old,
      jobs: old.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j))
    }))
  }
  function check(row: Job) {
    const target = row.to
    if (typeof target === 'string') {
      return
    }
    const line = current.current.chats.find((l) => l.key === target.key)
    const chat = line && sameDestination(destination(line, t), target) && transport(line, t)
    const proof = chat && receipt(row, numberedChat(chat.messages()).lines)
    if (!proof) {
      warn(
        t(
          'unfold.coordination.missingReceipt',
          'No matching message in the open chat. Check its history. Nothing was resent.'
        )
      )
      return
    }
    update(row.id, {
      state: 'accepted',
      reply: chat.working ? undefined : proof.reply.slice(0, 2000)
    })
  }
  async function deliver(row: Job) {
    if (locked || typeof row.to === 'string') {
      return
    }
    const target = row.to
    const blocked = t(
      'unfold.coordination.blocked',
      'The destination, context or capacity changed. Review the draft again.'
    )
    setLocked(true)
    try {
      await navigator.locks.request(key, async () => {
        const { book: now, chats: lines, activity: actual } = current.current
        const line = lines.find((l) => l.key === target.key)
        if (
          !mounted.current ||
          !line ||
          !sameDestination(destination(line, t), target) ||
          !available(line, t) ||
          !now.jobs.includes(row) ||
          !ready(now, row) ||
          changed(row.context, now.notes, actual).length
        ) {
          warn(blocked)
          return
        }
        if (!update(row.id, { state: 'uncertain', sentAt: Date.now() })) {
          return
        }
        const result = await sendMessageToAgent({
          target: { kind: 'structured-session', sessionId: target.session },
          worktreeId: target.workspace,
          prompt: packet(row)
        }).catch(() => null)
        if (result && result.status !== 'unconfirmed') {
          update(row.id, { state: result.status === 'sent' ? 'accepted' : 'refused' })
        }
      })
    } catch {
      warn(
        t(
          'unfold.coordination.unconfirmed',
          'Could not confirm delivery. Check the original chat before continuing.'
        )
      )
    }
    setLocked(false)
  }
  return { book, change, update, check, deliver, error, locked }
}
