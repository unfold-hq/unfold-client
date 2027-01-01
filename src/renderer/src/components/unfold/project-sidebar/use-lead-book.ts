import { useLayoutEffect, useRef, useState } from 'react'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { useTranslate } from '@/i18n/use-translate'
import { inspect, readBack } from './lead-inspection'
import { accessChanges, schedule } from './lead-admission'
import type { ThreadLine } from './project-rows'
import { available, destination } from './lead-session-info'
import {
  blankBook,
  changed,
  packet,
  ready,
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
  function find(row: Job) {
    const target = row.to
    return typeof target === 'string'
      ? undefined
      : current.current.chats.find(
          (l) => l.key === target.key && sameDestination(destination(l, t), target)
        )
  }
  async function check(row: Job, verify = false) {
    const line = find(row)
    if (!line) {
      return
    }
    const proof = await readBack(line, t, row).catch(() => undefined)
    if (!mounted.current || !current.current.book.jobs.includes(row)) {
      return
    }
    if (!proof) {
      update(row.id, { reply: undefined, receiptAt: undefined })
      warn(
        t(
          'unfold.coordination.missingReceipt',
          'No matching message in the open chat. Check its history. Nothing was resent.'
        )
      )
      return
    }
    const approved = verify && !!proof.reply && proof.reply === row.reply && !proof.mismatch.length
    update(row.id, { ...proof, state: approved ? 'verified' : 'accepted' })
  }
  async function probe(row: Job) {
    const line = find(row)
    const result = line && (await inspect(line, t, row).catch(() => undefined))
    if (!mounted.current || !current.current.book.jobs.includes(row)) {
      return
    }
    if (!result || result.busy) {
      update(row.id, { access: undefined })
      warn(
        t(
          'unfold.access.offline',
          'The session is offline, unavailable or busy. Reconnect and check again.'
        )
      )
      return
    }
    update(row.id, {
      access: result.missing.length ? undefined : result.access,
      mismatch: result.missing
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
        const original = find(row)
        const checked = original && row.access && (await inspect(original, t, row))
        const { book: now, chats: lines, activity: actual } = current.current
        const line = lines.find((l) => l.key === target.key)
        if (
          !checked ||
          !row.access ||
          checked.busy ||
          checked.missing.length ||
          accessChanges(row.access, checked.access).length ||
          (row.selected && !schedule(now).some((item) => item.row === row && item.admitted)) ||
          !mounted.current ||
          !line ||
          !sameDestination(destination(line, t), target) ||
          !available(line, t) ||
          !now.jobs.includes(row) ||
          !ready(now, row) ||
          changed(row.context, now.notes, actual).length
        ) {
          if (now.jobs.includes(row)) {
            update(row.id, { access: undefined, confirmed: false })
          }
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
          const sent = result.status === 'sent'
          if (update(row.id, { state: sent ? 'accepted' : 'refused' }) && sent) {
            const recorded = current.current.book.jobs.find((j) => j.id === row.id)
            if (recorded) {
              await check(recorded)
            }
          }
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
  return { book, change, update, probe, check, deliver, error, locked }
}
