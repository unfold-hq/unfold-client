import { useEffect, useSyncExternalStore, useMemo } from 'react'
import { sessionKeysOf, type ThreadLine } from './project-rows'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'

type Links = { target: string[]; sources: string[][] }

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener('unfold-chat-sources', refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener('unfold-chat-sources', refresh)
  }
}
function snapshot(scope: string) {
  try {
    return localStorage.getItem(scope)
  } catch {
    return null
  }
}
function save(scope: string, rows: Links[]) {
  try {
    localStorage.setItem(scope, JSON.stringify(rows))
    window.dispatchEvent(new Event('unfold-chat-sources'))
    return true
  } catch {
    return false
  }
}
function readLinks(raw: string | null): Links[] {
  try {
    const rows: unknown = JSON.parse(raw ?? '[]')
    const keys = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every((key) => typeof key === 'string')
    return Array.isArray(rows)
      ? rows.filter(
          (row) => keys(row?.target) && Array.isArray(row.sources) && row.sources.every(keys)
        )
      : []
  } catch {
    return []
  }
}

export function useChatSources(
  scope: string,
  threads: readonly ThreadLine[],
  records: ThreadRecords,
  frontKey?: string
) {
  const raw = useSyncExternalStore(subscribe, () => snapshot(scope))
  const links = useMemo(() => readLinks(raw), [raw])
  useEffect(() => {
    if (!links.length) {
      return
    }
    const saved = new Map<string, string>()
    for (const { thread } of threads) {
      const [id, pane] = sessionKeysOf(thread, records)
      if (pane) {
        saved.set(pane, id)
      }
    }
    let changed = false
    function resolve(keys: string[]) {
      const id = saved.get(keys.at(-1) ?? '')
      if (!id || keys.includes(id)) {
        return keys
      }
      changed = true
      return [id, ...keys]
    }
    const next = links.map((row) => ({
      target: resolve(row.target),
      sources: row.sources.map(resolve)
    }))
    if (changed && snapshot(scope) === raw) {
      save(scope, next)
    }
  }, [links, threads, records, scope, raw])
  const front = threads.find((line) => line.key === frontKey)
  const current =
    front &&
    links.find((row) =>
      sessionKeysOf(front.thread, records).some((key) => row.target.includes(key))
    )
  return {
    sources: current?.sources.map((keys) => ({
      id: keys[0],
      line: threads.find((line) =>
        sessionKeysOf(line.thread, records).some((key) => keys.includes(key))
      )
    })),
    remember: (pane: string, lines: ThreadLine[]) =>
      save(scope, [
        { target: [pane], sources: lines.map(({ thread }) => [...sessionKeysOf(thread, records)]) },
        ...readLinks(snapshot(scope))
      ])
  }
}
