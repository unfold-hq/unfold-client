import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'
import { arrivedSession, linkTicket } from '../session-tickets'
import { sessionKeysOf, type ThreadLine } from './project-rows'

/** Ties a ticket to the session started for it, and keeps it tied once the session has its saved key. */
export function useSessionTicketKeys(
  projectKey: string,
  threads: readonly ThreadLine[],
  records: ThreadRecords
): void {
  const known = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    const before = known.current
    known.current = new Set(threads.map(({ key }) => key))
    for (const { key, thread } of threads) {
      const [saved, pane] = sessionKeysOf(thread, records)
      if (before && !before.has(key)) {
        arrivedSession(projectKey, saved)
      }
      const tickets = useAppStore.getState().settings?.sessionTickets
      if (pane && tickets?.[pane] && !tickets[saved]) {
        linkTicket(saved, tickets[pane])
      }
    }
  }, [projectKey, threads, records])
}
