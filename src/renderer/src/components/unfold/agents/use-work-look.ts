import { useCallback, useEffect, useMemo } from 'react'
import { useAnsweredQuestion } from './agent-words'
import type { WorkLook } from '#shared/unfold/unfold-contract'
import { installWindowVisibilityTimeoutPoller } from '@/lib/window-activity/window-visibility-timeout-poller'
import { readAnswer, useKeptAnswer, useUnfoldAnswer } from '../connection/use-unfold-answer'

const CLOSE_MS = 2_000
const FROM_AFAR_MS = 6_000
const AT_REST_MS = 15_000

type Watched = { close: number; afar: number; working: boolean; stop: () => void }
const watched = new Map<string, Watched>()

function watch(id: string, near: boolean): () => void {
  const one = watched.get(id) ?? begin(id)
  const side = near ? 'close' : 'afar'
  one[side] += 1
  return () => {
    one[side] -= 1
    if (one.close + one.afar === 0) {
      one.stop()
      watched.delete(id)
    }
  }
}

function begin(id: string): Watched {
  const one: Watched = { close: 0, afar: 0, working: true, stop: () => undefined }
  watched.set(id, one)
  one.stop = installWindowVisibilityTimeoutPoller({
    run: async () => {
      one.working = await readAnswer('work-look', { id }).then(
        ({ working }) => working,
        () => false
      )
    },
    getDelayMs: () => (one.working ? (one.close > 0 ? CLOSE_MS : FROM_AFAR_MS) : AT_REST_MS)
  })
  return one
}

/** What the agents of a Work Item do now, read again and again for as long as somebody looks. */
export function useWorkLook(id: string): {
  look: WorkLook | undefined
  problem: string
  again: () => Promise<void>
} {
  const { output, problem, again } = useUnfoldAnswer('work-look', id ? { id } : null)
  useEffect(() => (id ? watch(id, true) : undefined), [id])
  return { look: useCurrentLook(id, output), problem, again: useCallback(() => again(), [again]) }
}

/** The same for a row in a list, which reads less often and says nothing when it cannot. */
export function useWorkGlance(id: string): WorkLook | undefined {
  useEffect(() => (id ? watch(id, false) : undefined), [id])
  return useCurrentLook(id, useKeptAnswer('work-look', id ? { id } : null))
}

function useCurrentLook(id: string, look: WorkLook | undefined): WorkLook | undefined {
  const answered = useAnsweredQuestion(id, look?.question?.id)
  return useMemo<WorkLook | undefined>(
    () => (look && answered ? { ...look, question: null, say: '' } : look),
    [look, answered]
  )
}
