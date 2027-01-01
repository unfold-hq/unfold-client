import { openContext } from './open-context'
import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import type { ThreadLine } from './project-rows'
import type { Props, ChatSeed } from './ChatFrom'
import { ask, extract, rankedCandidates, useConsultation } from './use-consultation'
export function useChatFrom(props: Props) {
  const { project, seed, folder, close } = props
  const t = useTranslate()
  const [question, setQuestion] = useState(seed.question ?? '')
  const [filter, setFilter] = useState('')
  const [limit, showMore] = useState(40)
  const [selected, setSelected] = useState(() => seed.sources.map((row) => row.key))
  const [notes, setNotes] = useState(
    () => new Map(seed.sources.map((row) => [row.key, row.focus ?? '']))
  )
  const [expanded, expand] = useState(new Set<string>())
  const [reasons, setReasons] = useState(new Map<string, string>())
  const [error, setError] = useState('')
  const [planning, setPlanning] = useState(false)
  const [opening, setOpening] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const chats = project.threads.filter(
    (line) => !line.thread.plainTerminal && line.key !== seed.target
  )
  const byKey = new Map(chats.map((line) => [line.key, line]))
  const route = useConsultation({ chats, question, selected, setSelected })
  const [previous, savePrevious] = useState<ChatSeed | null>(null)
  const [review, setReview] = useState(seed.answer ? seed : null)
  const [text, setText] = useState(seed.answer ?? '')
  const busy = route.busy || planning || opening
  const sources = selected.map((key) => chats.find((line) => line.key === key))
  const valid =
    question.trim() &&
    selected.length &&
    selected.length <= 6 &&
    sources.every((line) => line && extract(line, t).text)
  const label = (line: ThreadLine) => threadRowTitle(line.thread, undefined, t)
  const remaining = chats.filter(
    (line) =>
      !selected.includes(line.key) &&
      `${label(line)} ${folder(line)}`
        .toLocaleLowerCase()
        .includes(filter.trim().toLocaleLowerCase())
  )
  const results = route.results.filter((row) => row.answer)
  const summary = route.answer || results.map((row, i) => `[${i + 1}] ${row.answer}`).join('\n\n')
  const ready = route.finished && !!summary
  const preview =
    review ??
    (ready
      ? { sources: results, answer: summary, snippet: results.some((row) => row.preview) }
      : null)
  const value = review ? text : summary
  const title = seed.target
    ? t('unfold.from.again', 'Ask these sources…')
    : t('unfold.from.title', 'New chat from…')
  const fail = t(
    'unfold.from.failed',
    'Could not prepare context. Check the sources and try again.'
  )
  function reset() {
    if (preview) {
      savePrevious({ ...preview, question, answer: value })
    }
    const keys = [...selected]
    route.reset('manual')
    setSelected(keys)
    setReview(null)
    setError('')
  }
  async function suggest() {
    setPlanning(true)
    setError('')
    const candidates = rankedCandidates(chats, false, t)
    const result = candidates.length
      ? await ask({
          kind: 'plan',
          agent: route.agent,
          question: question.trim(),
          chats: candidates.map(({ title, text }) => ({ title, text: text.slice(-500) }))
        })
      : null
    if (!mounted.current) {
      return
    }
    setPlanning(false)
    if (result?.kind !== 'plan' || !result.picks.length) {
      setError(
        result?.kind === 'plan'
          ? t('unfold.from.noMatch', 'No related chats found. Select chats below.')
          : fail
      )
      return
    }
    const next = new Set(selected)
    const focus = new Map(notes)
    const why = new Map(reasons)
    for (const pick of result.picks) {
      const key = candidates[pick.index].key
      if (next.size >= 6 && !next.has(key)) {
        continue
      }
      next.add(key)
      why.set(key, pick.reason)
      if (!focus.get(key)) {
        focus.set(key, pick.focus)
      }
    }
    setReasons(why)
    setSelected([...next])
    setNotes(focus)
  }

  function submit() {
    if (preview) {
      setOpening(true)
      setError('')
      void openContext(
        props,
        { sources: preview.sources, question, answer: value },
        route.agent,
        () => !mounted.current
      )
        .then(close)
        .catch((reason: unknown) => {
          setOpening(false)
          setError(reason instanceof Error ? reason.message : fail)
        })
    } else {
      setError('')

      void route.start(notes)
    }
  }
  return {
    t,
    question,
    setQuestion,
    filter,
    setFilter,
    limit,
    showMore,
    selected,
    setSelected,
    notes,
    setNotes,
    expanded,
    expand,
    reasons,
    setReasons,
    error,
    planning,
    opening,
    chats,
    byKey,
    route,
    previous,
    setReview,
    setText,
    busy,
    valid,
    label,
    remaining,
    preview,
    value,
    title,
    fail,
    reset,
    suggest,
    submit
  }
}
