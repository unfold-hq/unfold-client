import { consultAgent, idleChat } from './consult-agent'
import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import type { LeadAgent, LeadRequest, LeadResult } from '#shared/unfold/project-consultation'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { useTranslate } from '@/i18n/use-translate'
import { readOpenChat } from '../ticket-sheet/open-chats'
import { numberedChat } from '../ticket-sheet/sheet'
import type { ThreadLine } from './project-rows'

type Mode = 'auto' | 'pick' | 'manual'
type Source = {
  key: string
  pane: string
  workspace: string
  title: string
  text: string
  preview: boolean
  reason: string
  focus: string
}
type Finding = Source & { answer?: string; quote?: string; failed?: boolean }
type Stage =
  | 'idle'
  | 'planning'
  | 'review'
  | 'reading'
  | 'combining'
  | 'complete'
  | 'stopped'
  | 'empty'
  | 'failed'
  | 'partial'
type Input = {
  chats: ThreadLine[]
  question: string
  selected: string[]
  setSelected: (keys: string[]) => void
}

export function extract({ thread, key }: ThreadLine, t: ReturnType<typeof useTranslate>): Source {
  const id = chatPaneKeySessionId(thread.paneKey)
  const open = id && !thread.saved ? readOpenChat(id, thread.worktree.id) : undefined
  const lines = open ? numberedChat(open.messages().slice(-32)).lines : []
  const text = lines
    .map(({ by, text }) => `${by} · ${text}`)
    .join('\n')
    .slice(-8000)
    .trim()
  return {
    key,
    pane: thread.paneKey,
    workspace: thread.worktree.id,
    title: threadRowTitle(thread, undefined, t).trim().slice(0, 200),
    text: text || thread.responsePreview?.trim().slice(-8000) || '',
    preview: !text,
    reason: '',
    focus: ''
  }
}

export async function ask(request: LeadRequest): Promise<LeadResult> {
  const fallback = { kind: 'unavailable' } as const
  try {
    return (await window.api.unfold?.consultProject(request)) ?? fallback
  } catch {
    return fallback
  }
}

export function rankedCandidates(
  chats: ThreadLine[],
  direct: boolean,
  t: ReturnType<typeof useTranslate>
) {
  return chats
    .filter((line) => !direct || idleChat(line))
    .toSorted((a, b) => b.thread.latestTimestamp - a.thread.latestTimestamp)
    .map((line) => extract(line, t))
    .filter((row) => row.text && row.title)
    .slice(0, 40)
}

function reviewSources(
  selected: string[],
  chats: ThreadLine[],
  plan: Source[],
  t: ReturnType<typeof useTranslate>
) {
  return selected.flatMap((key) => {
    const line = chats.find((row) => row.key === key)
    return line ? [plan.find((row) => row.key === key) ?? extract(line, t)] : []
  })
}

export function useConsultation({ chats, question, selected, setSelected }: Input) {
  const t = useTranslate()
  const [direct, setDirect] = useState(false)
  const listeners = useRef(new Set<() => void>())
  const latest = useRef(chats)
  useLayoutEffect(() => {
    latest.current = chats
    for (const hear of listeners.current) {
      hear()
    }
  }, [chats])
  const [agent, setAgent] = useState<LeadAgent>('codex')
  const [mode, setMode] = useState<Mode>('auto')
  const [stage, setStage] = useState<Stage>('idle')
  const [plan, setPlan] = useState<Source[]>([])
  const [results, setResults] = useState<Finding[]>([])
  const [answer, setAnswer] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      active.current?.abort()
    },
    []
  )
  const busy = stage === 'planning' || stage === 'reading' || stage === 'combining'
  const finished = stage === 'complete' || stage === 'partial' || stage === 'stopped'
  const stop = () => {
    active.current?.abort()
    active.current = null
    setStage('stopped')
  }
  function reset(next: Mode) {
    if (active.current) {
      return
    }
    setStage('idle')
    setPlan([])
    setResults([])
    setAnswer('')
    if (mode !== next) {
      setDirect(false)
    }
    setMode(next)
    setSelected([])
  }
  async function start(focus?: ReadonlyMap<string, string>) {
    const q = question.trim()
    if (active.current || (finished && !focus) || !q || q.length > 2000) {
      return
    }
    const run = new AbortController()
    active.current = run
    const { signal } = run
    async function execute() {
      let chosen: Source[]
      if (focus) {
        setResults([])
        setAnswer('')
        chosen = reviewSources(selected, chats, [], t).map((row) => ({
          ...row,
          focus: focus.get(row.key)?.trim() ?? ''
        }))
        if (chosen.length !== selected.length) {
          setStage('failed')
          return
        }
      } else if (mode === 'auto' || (mode === 'pick' && stage !== 'review')) {
        setStage('planning')
        const candidates = rankedCandidates(chats, direct, t)
        if (!candidates.length) {
          setStage('empty')
          return
        }
        const proposal = await ask({
          kind: 'plan',
          agent,
          question: q,
          chats: candidates.map(({ title, text }) => ({ title, text: text.slice(-500) }))
        })
        if (signal.aborted) {
          return
        }
        if (proposal.kind !== 'plan') {
          setStage('failed')
          return
        }
        chosen = proposal.picks.map(({ index, reason, focus }) => ({
          ...candidates[index],
          reason,
          focus
        }))
        setPlan(chosen)
        setSelected(chosen.map((row) => row.key))
        if (mode === 'pick') {
          setStage('review')
          return
        }
        if (!chosen.length) {
          setStage('empty')
          return
        }
      } else {
        chosen = reviewSources(selected, chats, plan, t)
      }
      if (!chosen.length || chosen.length > 6) {
        return
      }
      setStage('reading')
      const rows: Finding[] = [...chosen]
      setResults([...rows])
      for (let i = 0; i < rows.length; i += 2) {
        await Promise.all(
          rows.slice(i, i + 2).map(async (row, offset) => {
            if (direct) {
              const reply = await consultAgent(
                () =>
                  latest.current.find(
                    (line) =>
                      line.key === row.key &&
                      line.thread.paneKey === row.pane &&
                      line.thread.worktree.id === row.workspace
                  ),
                q,
                row.focus || q,
                listeners.current,
                signal
              )
              if (signal.aborted) {
                return
              }
              rows[i + offset] = reply ? { ...row, answer: reply } : { ...row, failed: true }
              setResults([...rows])
              return
            }
            const response = row.text
              ? await ask({
                  kind: 'consult',
                  agent,
                  question: q,
                  chat: { title: row.title, text: row.text },
                  focus: row.focus || q
                })
              : null
            if (signal.aborted) {
              return
            }
            rows[i + offset] =
              response?.kind === 'reply'
                ? { ...row, answer: response.answer, quote: response.quote }
                : { ...row, failed: true }
            setResults([...rows])
          })
        )
        if (signal.aborted) {
          return
        }
      }
      const replies = rows.flatMap((row) =>
        row.answer ? [{ title: row.title, text: row.answer }] : []
      )
      if (replies.length > 1) {
        setStage('combining')
        const result = await ask({ kind: 'combine', agent, question: q, replies })
        if (signal.aborted) {
          return
        }
        if (result.kind === 'summary') {
          setAnswer(result.answer)
        } else {
          setStage('partial')
          return
        }
      }
      setStage(replies.length === chosen.length ? 'complete' : 'partial')
    }
    await execute().catch(() => {
      if (!signal.aborted) {
        setStage('failed')
      }
    })
    if (active.current === run) {
      active.current = null
    }
  }
  return {
    direct,
    setDirect,
    agent,
    setAgent,
    mode,
    stage,
    busy,
    finished,
    plan,
    results,
    answer,
    reset,
    start,
    stop
  }
}
