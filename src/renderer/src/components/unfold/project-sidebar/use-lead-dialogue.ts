import { changeRouting, routingAgent } from './project-routing'
import { toast } from 'sonner'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { LeadAgent } from '#shared/unfold/project-consultation'
import { searchProject } from './lead-search'
import { directRequest } from './lead-request'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { ask } from './use-consultation'
import { organize, projectSnapshot, proposedChanges, type Change } from './lead-organization'
import type { ThreadLine } from './project-rows'

type Turn = {
  id: number
  question: string
  answer: string
  sources: { key: string; title: string }[]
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
export function useLeadDialogue(
  project: string,
  chats: ThreadLine[],
  agent: LeadAgent,
  identity: string
) {
  const key = `unfold-lead:${identity}`
  const [saved] = useState(() => restore(key))
  const [handoff, setHandoff] = useState<{ key: string; title: string; prompt: string }>()
  const [partial, setPartial] = useState(0)
  const t = useTranslate()
  const [routing, setRouting] = useState(() => routingAgent(project))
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
  async function deliver(line: ThreadLine, question: string, prompt: string) {
    if (locked.current || !prompt.trim()) {
      return
    }
    const sessionId = chatPaneKeySessionId(line.thread.paneKey)
    if (!sessionId || line.thread.saved || !current.current.includes(line)) {
      setError(t('unfold.lead.refused', 'Chat unavailable. Open it to continue.'))
      return
    }
    const id = ++serial.current
    const title = threadRowTitle(line.thread, undefined, t)
    locked.current = true
    setSaving(true)
    setError('')
    setHandoff(undefined)
    const answer = await sendToChat(sessionId, line.thread.worktree.id, prompt, t)
    if (serial.current !== id) {
      return
    }
    setTurns((old) => [...old, { id, question, answer, sources: [{ key: line.key, title }] }])
    setDraft((value) => (value.trim() === question ? '' : value))
    locked.current = false
    setSaving(false)
  }
  async function send() {
    const question = draft.trim()
    if (!question || locked.current) {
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
    if (direct) {
      return deliver(direct.line, question, direct.prompt)
    }
    setHandoff(undefined)
    setPartial(0)
    const id = ++serial.current
    locked.current = true
    setError('')
    setPending(question)
    setDraft('')
    const { matches, partial: missing } = await searchProject(
      chats,
      question,
      t,
      () => id === serial.current
    ).catch(() => ({
      matches: new Map<string, { score: number; text: string }>(),
      partial: chats.length
    }))
    if (id !== serial.current) {
      return
    }
    setPartial(missing)
    const snapshot = projectSnapshot(project, current.current, t, matches)
    const result = await ask({
      kind: 'guide',
      agent,
      question,
      chats: snapshot.rows.map((r) => r.data),
      folders: snapshot.folders,
      history: turns
        .slice(-3)
        .flatMap((turn) => [turn.question.slice(0, 1200), turn.answer.slice(0, 1200)])
    })
    if (id !== serial.current) {
      return
    }
    locked.current = false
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
    const sources = result.sources
      .map((index) => snapshot.rows[index])
      .map(({ line, title }) => ({ key: line.key, title }))
    if (result.handoff) {
      const row = snapshot.rows[result.handoff.index]
      if (row) {
        setHandoff({ key: row.line.key, title: row.title, prompt: result.handoff.prompt })
      }
    }
    const changes = proposedChanges(snapshot, result.edits)
    setTurns((old) => [...old, { id, question, answer: result.answer, sources }])
    if (changes.length) {
      setProposal({ snapshot, changes, selected: changes, status: 'review' })
    }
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
    routing,
    toggleRouting: (value: boolean) => {
      changeRouting(project, value ? agent : undefined)
      setRouting(routingAgent(project))
    },
    draft,
    setDraft,
    turns,
    handoff,
    setHandoff,
    partial,
    confirm() {
      const line = current.current.find((item) => item.key === handoff?.key)
      if (!line || !handoff) {
        setError(t('unfold.lead.refused', 'Chat unavailable. Open it to continue.'))
        return
      }
      return deliver(line, handoff.prompt, handoff.prompt)
    },
    pending,
    stop,
    send,
    error,
    proposal,
    setProposal,
    saving,
    apply
  }
}
