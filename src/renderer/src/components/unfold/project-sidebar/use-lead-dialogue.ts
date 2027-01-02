import type { Editor } from './LeadLibrary'
import { toast } from 'sonner'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { assignments, projectUpdate } from './lead-assignments'
import { statusQuestion } from './lead-intent'
import type { LeadAgent } from '#shared/unfold/project-consultation'
import { searchProject } from './lead-search'
import { directRequest } from './lead-request'

import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { ask } from './use-consultation'
import { organize, projectSnapshot, proposedChanges, type Change } from './lead-organization'
import type { SidebarProject, ThreadLine } from './project-rows'

import { job, type Evidence, type Job, type Reading, type Turn } from './lead-book'
import { activityOf, destination } from './lead-session-info'
import { useLeadBook } from './use-lead-book'
import { useLeadChats } from './use-lead-chats'
type Review = {
  question: string
  snapshot: ReturnType<typeof projectSnapshot>
  read: Evidence[]
  notes: Evidence[]
  earlier: string[]
  agent: LeadAgent
  work: Job[]
}
type Proposal = {
  snapshot: ReturnType<typeof projectSnapshot>
  changes: Change[]
  selected: Change[]
  status: 'review' | 'applied' | 'undone' | 'partial'
}
function restore(key: string): { draft: string; turns: Turn[] } {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof saved?.draft === 'string' && Array.isArray(saved.turns)) {
      return saved
    }
  } catch {}
  return { draft: '', turns: [] }
}
export async function sendToChat(
  sessionId: string,
  worktreeId: string,
  prompt: string,
  t: ReturnType<typeof useTranslate>
) {
  let answer = t(
    'unfold.lead.unknown',
    'Delivery uncertain. Check the original chat before trying again.'
  )
  try {
    const result = await sendMessageToAgent({
      target: { kind: 'structured-session', sessionId },
      worktreeId,
      prompt: prompt.trim()
    })
    if (result.status === 'sent') {
      answer = t('unfold.lead.accepted', 'Accepted by chat. Open the chat to verify the answer.')
    } else if (result.status !== 'unconfirmed') {
      answer = t('unfold.lead.refused', 'Chat unavailable. Open it to continue.')
    }
  } catch {}
  return answer
}

function useSaveConversation(key: string, turns: Turn[], draft: string) {
  const t = useTranslate()
  useLayoutEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ turns, draft }))
    } catch {
      toast.error(
        t('unfold.guide.noStorage', 'This conversation could not be saved on this device.'),
        { id: 'lead-storage' }
      )
    }
  }, [key, turns, draft, t])
}
function useLeadState(
  chats: ThreadLine[],
  agent: LeadAgent,
  identity: string,
  workspace?: SidebarProject
) {
  const key = `unfold-lead:${identity}`
  const [saved] = useState(() => restore(key))
  const t = useTranslate()
  const activity = chats.map(activityOf)
  const log = useLeadBook(identity, chats, activity, workspace)
  const side = useLeadChats(chats, log)
  const [editor, setEditor] = useState<Editor>()
  const [focusJob, setFocusJob] = useState<string>()
  const [picked, pick] = useState<string[]>([])
  const [references, selectNotes] = useState<Evidence[]>([])
  const [history, includeHistory] = useState<number[]>([])
  const [review, setReview] = useState<Review>()
  const [target, selectTarget] = useState<Job['to']>('here')
  const [tab, setTab] = useState<'conversation' | 'context' | 'tasks' | 'status'>('conversation')
  const [draft, setDraft] = useState(saved.draft)
  const [turns, setTurns] = useState<Turn[]>(saved.turns)
  const [proposal, setProposal] = useState<Proposal>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [saving, setSaving] = useState(false)
  const current = useRef(chats)
  const serial = useRef(saved.turns.at(-1)?.id ?? 0)
  useSaveConversation(key, turns, draft || pending)
  const locked = useRef(false)
  useLayoutEffect(() => {
    current.current = chats
  }, [chats])
  useLayoutEffect(
    () => () => {
      serial.current++
      current.current = []
    },
    []
  )
  function stop() {
    serial.current++
    locked.current = false
    setPending('')
    setDraft((value) => value || pending)
  }
  function stage(jobs: Job[]) {
    if (!jobs.length || !log.change((book) => ({ ...book, jobs: [...book.jobs, ...jobs] }))) {
      return false
    }
    setFocusJob(undefined)
    setTab('tasks')
    return true
  }
  async function apply() {
    if (!proposal || locked.current || !proposal.selected.length) {
      return
    }
    const undo = proposal.status === 'applied'
    locked.current = true
    setSaving(true)
    setError('')
    try {
      const skipped = await organize(
        proposal.snapshot,
        proposal.selected,
        () => current.current,
        undo,
        t
      )
      setProposal({ ...proposal, status: skipped ? 'partial' : undo ? 'undone' : 'applied' })
    } catch {
      setError(
        t(
          'unfold.guide.conflict',
          'I couldn’t save these changes. Check the current titles and folders, then ask for a new suggestion.'
        )
      )
    }
    locked.current = false
    setSaving(false)
  }
  return {
    begin: () => {
      locked.current = true
      return ++serial.current
    },
    finish: () => {
      locked.current = false
    },
    active: (id: number) => serial.current === id,
    busy: () => locked.current,
    currentChats: () => current.current,
    setTurns,
    setPending,
    setError,
    data: {
      ...side,
      chats,
      agent,
      editor,
      setEditor,
      log,
      activity,
      tab,
      setTab,
      focusJob,
      setFocusJob,
      picked,
      pick,
      references,
      selectNotes,
      history,
      includeHistory,
      target,
      selectTarget,
      draft,
      setDraft,
      turns,
      clearTurns: () => {
        setTurns([])
        includeHistory([])
        setProposal(undefined)
        setReview(undefined)
      },
      stage,
      pending,
      review,
      setReview,
      stop,
      error,
      proposal,
      setProposal,
      saving,
      apply
    }
  }
}

function askPrepared({ notes, question, agent, snapshot, earlier }: Review) {
  const material = notes.map((r) => ({
    title: r.title,
    text: r.text ?? '',
    folder: '',
    canRename: false,
    state: 'reference'
  }))
  return ask({
    kind: 'guide',
    agent,
    question,
    chats: [...snapshot.rows.map((r) => r.data), ...material],
    folders: snapshot.folders,
    history: earlier
  })
}
function useLeadSubmit(state: ReturnType<typeof useLeadState>) {
  const t = useTranslate()
  const { busy, begin, active, finish, setTurns, setPending, setError, data } = state
  const { chats, agent, log, setReview, setDraft, setProposal, includeHistory, pick, selectNotes } =
    data
  async function submit(prepared: Review) {
    if (busy()) {
      return
    }
    const { snapshot, question, read, notes } = prepared
    if (
      prepared.agent !== agent ||
      notes.some(
        (r) =>
          !log.book.notes.some((note) => note.id === r.note && note.versions.length === r.revision)
      ) ||
      read.some((c) => !chats.some((line) => line.key === c.key))
    ) {
      setReview(undefined)
      setError(
        t(
          'unfold.guide.reviewChanged',
          'Sources or provider changed. Please review the request again.'
        )
      )
      return
    }
    const id = begin()
    setPending(question)
    setDraft('')
    setReview(undefined)
    if (
      prepared.work.length ||
      (!read.length && !notes.length && !prepared.earlier.length && statusQuestion(question))
    ) {
      const result = prepared.work.length
        ? await log.dispatch(prepared.work, agent).catch(() => undefined)
        : projectUpdate(chats, t, question)
      if (!active(id)) {
        return
      }
      finish()
      setPending('')
      if (!result) {
        setDraft((v) => v || question)
        setError(t('unfold.leadChats.check', 'Check saved work before trying again.'))
        return
      }
      setTurns((old) => [
        ...old,
        {
          id,
          question,
          at: Date.now(),
          total: chats.length,
          ...('answer' in result
            ? result
            : { answer: '', sources: [], read: [...read, ...notes], ...result })
        }
      ])
      setProposal(undefined)
      includeHistory([])
      pick([])
      selectNotes([])
      return
    }
    const result = await askPrepared(prepared)
    if (!active(id)) {
      return
    }
    finish()
    setPending('')
    if (result.kind !== 'guide') {
      setDraft((value) => value || question)
      setError(
        t(
          'unfold.guide.failed',
          'I couldn’t get an answer. Check your AI connection or choose a different provider in More.'
        )
      )
      return
    }
    const evidence = [...read, ...notes]
    const sources = result.sources.map((i) => evidence[i]).filter(Boolean)
    const changes = proposedChanges(
      snapshot,
      result.edits.filter((e) => e.index < read.length)
    )
    setTurns((old) => [
      ...old,
      {
        id,
        question,
        answer: result.answer,
        agent,
        at: Date.now(),
        total: chats.length,
        sources,
        history: prepared.earlier,
        read: evidence,
        facts: result.facts
      }
    ])
    setProposal(
      changes.length ? { snapshot, changes, selected: changes, status: 'review' } : undefined
    )
    includeHistory([])
    pick([])
    selectNotes([])
  }
  return submit
}

export function useLeadDialogue(
  project: string,
  chats: ThreadLine[],
  agent: LeadAgent,
  identity: string,
  projectId?: string,
  workspace?: SidebarProject
) {
  const t = useTranslate()
  const state = useLeadState(chats, agent, identity, workspace)
  const submit = useLeadSubmit(state)
  const { begin, finish, active, busy, currentChats, setTurns, setPending, setError, data } = state
  const {
    draft,
    setDraft,
    target,
    selectTarget,
    stage,
    picked,
    references,
    history,
    turns,
    setReview,
    setTab,
    log
  } = data
  async function send() {
    const question = draft.trim()
    if (!question || busy() || log.locked) {
      return
    }
    if (question.length > 2000) {
      setError(t('unfold.guide.long', 'Shorten your message to 2,000 characters.'))
      return
    }
    const direct = directRequest(
      question,
      chats.map((line) => ({ line, title: threadRowTitle(line.thread, undefined, t) }))
    )
    setError('')
    if (target !== 'here' || direct) {
      if (picked.length || references.length || history.length) {
        setError(
          t(
            'unfold.leadChats.explicit',
            'Remove the attachments first. You can add sources when you review the draft.'
          )
        )
        return
      }
      if (target === 'here' && !direct?.line) {
        setError(
          t('unfold.guide.chooseExplicit', 'No unique match. Choose the destination with @.')
        )
        return
      }
      const route = target === 'here' && direct?.line ? destination(direct.line, t) : target
      const task = job(target === 'here' && direct ? direct.prompt : question, route)
      if (stage([task])) {
        setDraft('')
        selectTarget('here')
      }
      return
    }
    const input = chats.filter((line) => picked.includes(line.key))
    if (
      input.length !== picked.length ||
      picked.length + references.length > 40 ||
      references.some((r) => (r.text?.length ?? 0) > 800) ||
      references.some(
        (r) =>
          !log.book.notes.some((note) => note.id === r.note && note.versions.length === r.revision)
      )
    ) {
      setError(
        t(
          'unfold.guide.sourceChanged',
          'A source changed or disappeared. Choose the context again.'
        )
      )
      setTab('context')
      return
    }
    const id = begin()
    setPending(question)
    setDraft('')
    const { matches, partial, searched } = await searchProject(input, question, t, () =>
      active(id)
    ).catch(() => ({
      matches: new Map<string, { text: string; score: number }>(),
      searched: new Set<string>(),
      partial: new Set(picked)
    }))
    if (!active(id)) {
      return
    }
    const snapshot = projectSnapshot(project, input, t, matches)
    const read: Evidence[] = snapshot.rows.map(({ line, data }) => ({
      key: line.key,
      title: data.title,
      at: line.thread.latestTimestamp,
      text: data.text,
      searched: searched.has(line.key),
      partial: partial.has(line.key)
    }))
    const earlier = turns
      .filter((turn) => history.includes(turn.id))
      .slice(-3)
      .flatMap((turn) => [turn.question.slice(0, 1200), turn.answer.slice(0, 1200)])
    const work = earlier.length
      ? []
      : assignments(question, currentChats(), log.book, [...read, ...references], t)
    const prepared = { question, snapshot, read, notes: references, earlier, agent, work }
    finish()
    setPending('')
    if (read.length || references.length || earlier.length) {
      setReview(prepared)
      setDraft(question)
      setTab('conversation')
      return
    }
    await submit(prepared)
  }
  function appendReading(turn: Turn, lane: 'a' | 'b', item: Reading) {
    setTurns((old) =>
      old.map((origin) => {
        if (origin !== turn) {
          return origin
        }
        const branches = origin.branches ?? { a: [], b: [] }
        return { ...origin, branches: { ...branches, [lane]: [...branches[lane], item] } }
      })
    )
  }
  return { ...data, send, submit, appendReading, projectId }
}
