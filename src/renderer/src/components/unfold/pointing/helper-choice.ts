import { useMemo } from 'react'
import { create } from 'zustand'
import type { AgentType } from '#shared/agent-status/contracts/agent-status-types'
import { formatAgentTypeLabel } from '#shared/agent-status/presentation/agent-type-label'
import { useNotesSendTargets } from '@/components/editor/review-note-delivery/use-notes-send-targets'

/** An agent of the workspace that changes what the person points at. */
export type Helper = {
  paneKey: string
  agent: AgentType | undefined
  /** What the app calls this kind of agent. */
  kind: string
  /** What its chat is about. */
  title: string
  idle: boolean
}

/** A chat of its own, which starts with the first change. */
export const NEW_HELPER = 'new'

const useChosen = create<{ byWorktree: Readonly<Record<string, string>> }>(() => ({
  byWorktree: {}
}))

export const chosenHelper = (worktreeId: string): string => {
  const chosen = useChosen.getState().byWorktree[worktreeId]
  return chosen && chosen !== NEW_HELPER ? chosen : ''
}

export const chooseHelper = (worktreeId: string, paneKey: string): void =>
  useChosen.setState(({ byWorktree }) => ({ byWorktree: { ...byWorktree, [worktreeId]: paneKey } }))

/** Who does it: the one chosen or used before, else the last one that is free, else a new one. */
export function useHelpers(worktreeId: string): {
  helpers: readonly Helper[]
  helper: Helper | null
} {
  const targets = useNotesSendTargets(worktreeId)
  const chosen = useChosen(({ byWorktree }) => byWorktree[worktreeId])
  return useMemo(() => {
    const known = targets
      .filter(({ target }) => target.status === 'eligible')
      .map(({ target, agent }) => ({
        last: agent?.entry.updatedAt ?? 0,
        helper: {
          paneKey: target.paneKey,
          agent: target.agentType ?? agent?.agentType,
          kind: formatAgentTypeLabel(target.agentType ?? agent?.agentType),
          title: target.tabTitle.trim(),
          idle: agent?.entry.state !== 'working'
        } satisfies Helper
      }))
      .toSorted((a, b) => b.last - a.last)
      .map(({ helper }) => helper)
    const helper =
      chosen === NEW_HELPER
        ? undefined
        : (known.find(({ paneKey }) => paneKey === chosen) ?? known.find(({ idle }) => idle))
    return { helpers: known, helper: helper ?? null }
  }, [targets, chosen])
}
