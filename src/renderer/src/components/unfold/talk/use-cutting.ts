import { useEffect } from 'react'
import { create } from 'zustand'
import type { CutTalk, PieceTicket } from '#shared/unfold/talk'
import { listedAgentIds } from '#shared/agent-launch/picker/agent-launch-picker-listing'
import { ensureDetectedAgentsForTarget } from '@/lib/agent-session/launch/inventory/agent-detection-target-inventory'
import { useAppStore } from '@/store'
import { whyNot } from '../ticket-sheet/why-not'
import { askedOf, cutByHand, cuttingOf, freshOf, withCut } from './pieces'
import { isEnded } from './sentences'
import { changeTalk, readTalk, useTalk } from './talks'

/** Somebody who talks pauses between sentences; a sentence without an end gets longer to go on. */
const REST_MS = { ended: 800, open: 2_200 }

export type Cutting =
  | { state: 'cutting'; fresh: readonly string[] }
  | { state: 'failed'; fresh: readonly string[]; message: string }
  | { state: 'by-hand' }

const useCuttings = create<{ byProject: Readonly<Record<string, Cutting>> }>(() => ({
  byProject: {}
}))

const settle = (projectId: string, cutting: Cutting | null): void =>
  useCuttings.setState(({ byProject }) => {
    const { [projectId]: _before, ...others } = byProject
    return { byProject: cutting ? { ...others, [projectId]: cutting } : others }
  })

/** The user's own agents on this computer, the one they chose first. */
async function ownAgents(): Promise<readonly string[]> {
  const state = useAppStore.getState()
  const chosen = state.settings?.defaultTuiAgent
  const detected = await ensureDetectedAgentsForTarget(state, { kind: 'local' }).catch(() => [])
  const listed = listedAgentIds({ detected, disabled: state.settings?.disabledTuiAgents })
  return chosen && chosen !== 'blank'
    ? [chosen, ...listed.filter((agent) => agent !== chosen)]
    : listed
}

/** Gives the new sentences their place. One at a time for each project. */
export async function cutTalk(projectId: string, tickets: readonly PieceTicket[]): Promise<void> {
  const asked = askedOf(readTalk(projectId), tickets)
  if (
    asked.fresh.length === 0 ||
    useCuttings.getState().byProject[projectId]?.state === 'cutting'
  ) {
    return
  }
  settle(projectId, { state: 'cutting', fresh: asked.fresh })
  const cut: CutTalk = await ownAgents()
    .then(
      (agents) =>
        window.api.unfold?.cutTalk(cuttingOf(asked, agents)) ?? {
          ok: false as const,
          reason: 'no-agent' as const,
          message: ''
        }
    )
    .catch((error: unknown) => ({ ok: false, reason: 'failed', message: whyNot(error) }))
  if (cut.ok) {
    changeTalk(projectId, (talk) => withCut(talk, asked, cut))
    settle(projectId, null)
  } else if (cut.reason === 'no-agent') {
    changeTalk(projectId, cutByHand)
    settle(projectId, { state: 'by-hand' })
  } else {
    settle(projectId, { state: 'failed', fresh: asked.fresh, message: cut.message })
  }
}

export function cutBySentence(projectId: string): void {
  changeTalk(projectId, cutByHand)
  settle(projectId, null)
}

/** Cuts along while the user talks. `tickets` is undefined until the project's tickets are read. */
export function useCutting(
  projectId: string,
  tickets: readonly PieceTicket[] | undefined
): Cutting | null {
  const talk = useTalk(projectId)
  const cutting = useCuttings(({ byProject }) => byProject[projectId] ?? null)
  const fresh = freshOf(talk)
  const busy = cutting?.state === 'cutting'
  const gaveUp = cutting?.state === 'failed' && cutting.fresh.join('\n') === fresh.join('\n')
  const waits = fresh.length > 0 && tickets !== undefined && !busy && !gaveUp
  const { words } = talk
  useEffect(() => {
    if (!waits) {
      return
    }
    const soon = setTimeout(
      () => void cutTalk(projectId, tickets ?? []),
      isEnded(words) ? REST_MS.ended : REST_MS.open
    )
    return () => clearTimeout(soon)
  }, [projectId, tickets, waits, words])
  return cutting
}
