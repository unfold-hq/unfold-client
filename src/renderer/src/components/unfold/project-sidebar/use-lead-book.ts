import type { LeadAgent } from '#shared/unfold/project-consultation'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { startThread } from '../../sidebar/threads/start-thread'
import { projectDestination } from './start-in-folder'
import { useLayoutEffect, useRef, useState } from 'react'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { useTranslate } from '@/i18n/use-translate'
import { inspect, readBack } from './lead-inspection'
import { accessChanges, schedule } from './lead-admission'
import type { SidebarProject, ThreadLine } from './project-rows'
import { available, destination } from './lead-session-info'
import {
  blankBook,
  capacity,
  prepareAssignments,
  type Destination,
  changed,
  packet,
  ready,
  sameDestination,
  type Activity,
  type Job,
  type LeadBook
} from './lead-book'

function useLocalBook(
  identity: string,
  chats: ThreadLine[],
  activity: Activity[],
  project?: SidebarProject
) {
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
  const current = useRef({ book, chats, activity, project })
  const mounted = useRef(true)
  useLayoutEffect(() => {
    current.current = { book, chats, activity, project }
  }, [book, chats, activity, project])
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
  return {
    key,
    book,
    error,
    warn,
    locked,
    setLocked,
    current,
    mounted,
    change,
    update,
    find,
    project
  }
}

type LocalBook = ReturnType<typeof useLocalBook>
function useDelivery(local: LocalBook) {
  const { key, locked, setLocked, current, mounted, warn, find, update } = local
  const t = useTranslate()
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
  async function deliver(row: Job, automatic = false) {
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
        const checked = original && (automatic || row.access) && (await inspect(original, t, row))
        const { book: now, chats: lines, activity: actual } = current.current
        const line = lines.find((l) => l.key === target.key)
        if (
          !checked ||
          (!automatic && !row.access) ||
          checked.busy ||
          checked.missing.length ||
          (row.access && accessChanges(row.access, checked.access).length) ||
          (row.selected && !schedule(now).some((item) => item.row === row && item.admitted)) ||
          !mounted.current ||
          !line ||
          line.archived ||
          line.snoozed ||
          !!line.thread.worktree.botOwner ||
          !!line.thread.worktree.orchestrationProvenance ||
          !sameDestination(destination(line, t), target) ||
          !available(line, t) ||
          !now.jobs.includes(row) ||
          !ready(now, row) ||
          changed(row.context, now.notes, actual).length
        ) {
          if (now.jobs.includes(row)) {
            update(row.id, {
              access: undefined,
              confirmed: false,
              reason: automatic
                ? !checked || checked.busy || !line || !available(line, t)
                  ? t('unfold.leadChats.unavailable', 'This chat is busy or unavailable.')
                  : blocked
                : row.reason
            })
          }
          if (!automatic) {
            warn(blocked)
          }
          return
        }
        if (!update(row.id, { access: checked.access, state: 'uncertain', sentAt: Date.now() })) {
          return
        }
        const result = await sendMessageToAgent({
          target: { kind: 'structured-session', sessionId: target.session },
          worktreeId: target.workspace,
          prompt: packet({ ...row, access: checked.access })
        }).catch(() => null)
        if (result && result.status !== 'unconfirmed') {
          const sent = result.status === 'sent'
          if (update(row.id, { state: sent ? 'accepted' : 'refused' }) && sent) {
            const recorded = current.current.book.jobs.find((j) => j.id === row.id)
            if (recorded && !automatic) {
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
    if (!automatic) {
      setLocked(false)
    }
  }

  return { probe, check, deliver }
}

function useDispatch(local: LocalBook, deliver: ReturnType<typeof useDelivery>['deliver']) {
  const { key, locked, setLocked, current, mounted, project, change, warn, find, update } = local
  const t = useTranslate()
  async function launch(
    row: Job,
    agent: LeadAgent,
    expected: ReturnType<typeof projectDestination> | undefined
  ) {
    await navigator.locks.request(key, async () => {
      const { book: now, activity: actual, project: scope } = current.current
      const place = scope && projectDestination(scope, true)
      if (!mounted.current || !now.jobs.includes(row) || row.to !== 'new' || !ready(now, row)) {
        return
      }
      if (!place || !expected || expected.id !== place.id || expected.hostId !== place.hostId) {
        update(row.id, {
          reason: t('unfold.leadChats.workspace', 'Choose a workspace for this project first.')
        })
        return
      }
      const { full, over } = capacity(now, row)
      if (full || over || changed(row.context, now.notes, actual).length) {
        update(row.id, {
          reason: t(
            'unfold.coordination.blocked',
            'The destination, context or capacity changed. Review the draft again.'
          )
        })
        return
      }
      const cancelled = () => {
        const project = current.current.project
        const next = project && projectDestination(project, true)
        return !mounted.current || !next || next.hostId !== place.hostId || next.id !== place.id
      }
      if (!update(row.id, { state: 'uncertain', sentAt: Date.now(), startedHere: true })) {
        return
      }
      let to: Destination | undefined
      let delivery: Promise<boolean> | undefined
      const opened = await startThread(place, cancelled, {
        agent,
        inBackground: true,
        launch: {
          requestedSurface: 'chat',
          prompt: packet(row),
          promptDelivery: 'auto-submit',
          selectedExecutionHostId: place.hostId
        },
        onSession(paneKey) {
          to = {
            key: paneKey,
            label: row.subject || row.text,
            session: chatPaneKeySessionId(paneKey) ?? '',
            host: place.hostId,
            workspace: place.id,
            agent
          }
          update(row.id, { to })
        },
        onStarted(arrived) {
          delivery = Promise.resolve(arrived)
        }
      })
      if (opened && (await delivery) && to) {
        update(row.id, { state: 'accepted' })
      }
    })
  }
  async function assign(row: Job, to: Destination | 'new', agent: LeadAgent) {
    if (
      locked ||
      !mounted.current ||
      !current.current.book.jobs.includes(row) ||
      row.state !== 'draft' ||
      row.to !== 'here' ||
      row.condition ||
      !row.subject ||
      row.selected ||
      row.browser ||
      row.tools ||
      row.folder ||
      row.requirement
    ) {
      return
    }
    const next = { ...row, to, access: undefined, reason: undefined }
    if (!change((b) => ({ ...b, jobs: b.jobs.map((j) => (j === row ? next : j)) }))) {
      return
    }
    setLocked(true)
    try {
      await (to === 'new'
        ? launch(next, agent, project && projectDestination(project, true))
        : deliver(next, true))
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
  async function dispatch(requested: Job[], agent: LeadAgent) {
    if (locked) {
      return
    }
    setLocked(true)
    return sendBatch(requested, agent).finally(() => setLocked(false))
  }
  async function sendBatch(requested: Job[], agent: LeadAgent) {
    const workspace = project && projectDestination(project, true)
    const batch = await navigator.locks.request(key, async () => {
      for (const row of current.current.book.jobs) {
        if (
          row.state !== 'accepted' ||
          !row.subject ||
          requested.some((j) => j.text === row.text)
        ) {
          continue
        }
        const line = find(row)
        if (!line || !available(line, t)) {
          continue
        }
        const proof = await readBack(line, t, row).catch(() => undefined)
        if (proof?.reply && current.current.book.jobs.includes(row)) {
          update(row.id, { ...proof, state: 'closed' })
        }
      }
      const prepared = prepareAssignments(current.current.book, requested)
      return change((b) => ({ ...b, jobs: prepared.jobs })) ? prepared : undefined
    })
    if (!batch) {
      return
    }
    for (const row of batch.added) {
      if (!mounted.current) {
        break
      }
      try {
        if (row.to === 'new') {
          await launch(row, agent, workspace)
        } else if (typeof row.to !== 'string') {
          await deliver(row, true)
        }
      } catch {
        warn(
          t(
            'unfold.coordination.unconfirmed',
            'Could not confirm delivery. Check the original chat before continuing.'
          )
        )
      }
    }
    return { assignments: batch.ids, reused: batch.reused }
  }
  return { dispatch, assign }
}

export function useLeadBook(
  identity: string,
  chats: ThreadLine[],
  activity: Activity[],
  project?: SidebarProject
) {
  const local = useLocalBook(identity, chats, activity, project)
  const delivery = useDelivery(local)
  const dispatch = useDispatch(local, delivery.deliver)
  const { book, change, update, error, locked } = local
  return { book, change, update, ...delivery, ...dispatch, error, locked }
}
