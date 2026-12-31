import { changeRouting, routeMessage, routingAgent } from './project-routing'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { LeadAgent } from '#shared/unfold/project-consultation'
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
export function useLeadDialogue(project: string, chats: ThreadLine[], agent: LeadAgent) {
  const t = useTranslate()
  const [routing, setRouting] = useState(() => routingAgent(project))
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [proposal, setProposal] = useState<Proposal>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [saving, setSaving] = useState(false)
  const current = useRef(chats)
  const serial = useRef(0)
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
  async function send() {
    const question = draft.trim()
    if (!question || locked.current) {
      return
    }
    if (question.length > 2000) {
      setError(t('unfold.guide.long', 'Shorten your message to 2,000 characters.'))
      return
    }
    const snapshot = projectSnapshot(project, chats, t)
    const id = ++serial.current
    locked.current = true
    setError('')
    setPending(question)
    setDraft('')
    if (routingAgent(project)) {
      setSaving(true)
      const routed = await routeMessage(project, question, () => id === serial.current)
      setSaving(false)
      if (id !== serial.current) {
        return
      }
      if (routed) {
        locked.current = false
        setPending('')
        if ('error' in routed) {
          setDraft(question)
          setError(routed.error)
        } else {
          const { answer, sources, remaining } = routed
          setDraft(remaining)
          setTurns((old) => [...old, { id, question, answer, sources }].slice(-30))
        }
        return
      }
    }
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
    const changes = proposedChanges(snapshot, result.edits)
    setTurns((old) => [...old, { id, question, answer: result.answer, sources }].slice(-30))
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
