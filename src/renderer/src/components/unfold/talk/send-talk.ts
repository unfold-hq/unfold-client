import { toast } from 'sonner'
import { create } from 'zustand'
import type { TalkPiece } from '#shared/unfold/talk'
import type { SayTo, TicketRef } from '#shared/unfold/unfold-contract'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { askUnfold } from '../connection/unfold-client'
import { readAnswer } from '../connection/use-unfold-answer'
import { flyPlane } from '../flight'
import { whyNot } from '../ticket-sheet/why-not'
import { pieceText, saidText, ticketOf, withoutSent, withPiece } from './pieces'
import { changeTalk, readTalk } from './talks'
import { reachesAgents, wayOf, type PieceWay, type Standing } from './way'

export type Sending = { state: 'sending' } | { state: 'failed'; message: string }

type Sendings = {
  /** By piece. */
  byPiece: Readonly<Record<string, Sending>>
  /** How many left since the pane was empty last, by project. */
  gone: Readonly<Record<string, { started: number; written: number }>>
}

export const useSendings = create<Sendings>(() => ({ byPiece: {}, gone: {} }))

const settle = (id: string, sending: Sending | null): void =>
  useSendings.setState(({ byPiece }) => {
    const { [id]: _before, ...others } = byPiece
    return { byPiece: sending ? { ...others, [id]: sending } : others }
  })

export type SendTo = {
  projectId: string
  /** The list new tickets go in. */
  listId: string
  /** Empty when only the tickets are wanted. */
  team: string
  standing: Standing
}

async function onTicket(piece: TalkPiece, { projectId, listId }: SendTo): Promise<TicketRef> {
  if (piece.made) {
    return piece.made
  }
  const text = pieceText(piece, readTalk(projectId).language)
  const there = ticketOf(piece)
  if (there) {
    const ref = { source: there.source, id: there.id }
    await askUnfold('ticket-add', { ...ref, text })
    return ref
  }
  const { source, id } = await askUnfold('ticket-make', {
    source: listId,
    title: piece.title,
    text
  })
  return { source, id }
}

/** What the agents of a Work Item do with words that are no answer to a question of theirs. */
const HEARD: ReadonlySet<SayTo> = new Set(['note', 'correct', 'later'])

/** Whether agents took it. */
async function toAgents(
  piece: TalkPiece,
  ref: TicketRef,
  way: PieceWay,
  to: SendTo
): Promise<boolean> {
  const workItemId = to.standing.rowOf(ref)?.taken?.workItemId
  if (workItemId) {
    const { say } = await askUnfold('work-look', { id: workItemId })
    if (!HEARD.has(say) && !(way === 'returns' && say === 'back')) {
      return false
    }
    await askUnfold('work-say', { id: workItemId, text: saidText(piece), questionId: '' })
    return true
  }
  const { revision } = await askUnfold('ticket', ref)
  await askUnfold('ticket-give', {
    ...ref,
    project: to.projectId,
    team: to.team,
    revision,
    // A new ticket says so itself.
    ...(ticketOf(piece) ? { doneWhen: piece.done, note: saidText(piece) } : { doneWhen: '' })
  })
  return true
}

const cardOf = (id: string): Element | null =>
  document.querySelector(`[data-piece="${CSS.escape(id)}"]`)

async function leave(piece: TalkPiece, to: SendTo): Promise<void> {
  const { projectId, team, standing } = to
  const way = wayOf(piece, standing)
  let taken = false
  settle(piece.id, { state: 'sending' })
  try {
    const ref = await onTicket(piece, to)
    // Trying again after what follows failed must not write it twice.
    changeTalk(projectId, (talk) => withPiece(talk, piece.id, { made: ref }))
    if (team && reachesAgents(way)) {
      taken = await toAgents(piece, ref, way, to)
    }
  } catch (error) {
    settle(piece.id, { state: 'failed', message: whyNot(error) })
    return
  }
  const started = taken && way !== 'tells'
  const tab = document.querySelector(
    `[data-activity-item-id="${taken ? 'unfold-work' : 'unfold-tickets'}"]`
  )
  void flyPlane(cardOf(piece.id), tab)
  changeTalk(projectId, (talk) => withoutSent(talk, piece.id))
  settle(piece.id, null)
  useSendings.setState(({ gone }) => {
    const before = gone[projectId] ?? { started: 0, written: 0 }
    return {
      gone: {
        ...gone,
        [projectId]: {
          started: before.started + (started ? 1 : 0),
          written: before.written + (started ? 0 : 1)
        }
      }
    }
  })
  void readAnswer(team ? 'project' : 'project-tickets', { id: projectId }).catch(() => undefined)
}

/** Every piece becomes a ticket or goes on its own, one after another so that they stand in the order they were said. */
export async function sendTalk(to: SendTo): Promise<void> {
  const { projectId, team } = to
  const { pieces } = readTalk(projectId)
  useSendings.setState(({ byPiece, gone }) =>
    // Trying again counts on from what left the first time.
    pieces.some(({ id }) => byPiece[id])
      ? {}
      : { gone: { ...gone, [projectId]: { started: 0, written: 0 } } }
  )
  if (useAppStore.getState().rightSidebarOpen) {
    appStoreActions.setRightSidebarTab(team ? 'unfold-work' : 'unfold-tickets')
  }
  for (const { id } of pieces) {
    const piece = readTalk(projectId).pieces.find((one) => one.id === id)
    if (piece) {
      await leave(piece, to)
    }
  }
  void readAnswer('project-tickets', { id: projectId }).catch(() => undefined)
  const { byPiece } = useSendings.getState()
  const stayed = pieces.filter(({ id }) => byPiece[id]?.state === 'failed').length
  if (stayed > 0) {
    toast.error(
      translate('unfold.talk.stayed', '{{count}} pieces did not leave', {
        count: stayed,
        defaultValue_one: 'One piece did not leave'
      }),
      { description: translate('unfold.talk.stayedHint', 'They stand here with the reason.') }
    )
  }
}
