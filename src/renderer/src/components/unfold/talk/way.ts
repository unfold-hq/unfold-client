import type { TalkPiece } from '#shared/unfold/talk'
import type { ProjectWorkGroup, TicketRef, TicketRow } from '#shared/unfold/unfold-contract'
import type { Translate } from '@/i18n/use-translate'
import { ticketOf } from './pieces'

/** How the tickets of the project and the work on them stand now. */
export type Standing = {
  rowOf: (ref: TicketRef) => TicketRow | undefined
  /** Empty for work the project does not know. */
  groupOf: (workItemId: string) => ProjectWorkGroup['key'] | ''
}

/**
 * What sending a piece to agents comes to, which who has its ticket decides.
 * `starts`: agents begin on it. `tells`: agents at work hear it. `returns`: a change ready for review goes back with it.
 * `waits`: its agents wait for an answer, and these words are none. `writes`: the words go on the ticket, and nobody starts.
 */
export type PieceWay = 'starts' | 'tells' | 'returns' | 'waits' | 'writes'

export function wayOf(piece: TalkPiece, { rowOf, groupOf }: Standing): PieceWay {
  const there = ticketOf(piece)
  const taken = there && rowOf(there)?.taken
  if (!taken) {
    return 'starts'
  }
  if (taken.by !== 'agents' || !taken.workItemId) {
    return 'writes'
  }
  switch (groupOf(taken.workItemId)) {
    case 'waiting':
      return 'waits'
    case 'review':
      return 'returns'
    case 'working':
    case 'done':
    case '':
      return 'tells'
  }
}

export const reachesAgents = (way: PieceWay): boolean => way !== 'waits' && way !== 'writes'

export function goesTo(piece: TalkPiece, standing: Standing, t: Translate): string {
  const there = ticketOf(piece)
  if (!there) {
    return t('unfold.talk.goesNew', 'New ticket')
  }
  const ticket = there.identifier || there.title
  switch (wayOf(piece, standing)) {
    case 'starts':
      return t('unfold.talk.goesOn', 'Goes on {{ticket}}', { ticket })
    case 'tells':
      return t('unfold.talk.goesToAgents', 'Goes on {{ticket}}, and its agents hear it', { ticket })
    case 'returns':
      return t('unfold.talk.goesBack', 'Goes on {{ticket}}, and its change goes back with it', {
        ticket
      })
    case 'waits':
      return t('unfold.talk.goesWaiting', 'Goes on {{ticket}}. Its agents wait for you first', {
        ticket
      })
    case 'writes': {
      const taken = standing.rowOf(there)?.taken
      return taken?.by === 'you'
        ? t('unfold.talk.goesToYou', 'Goes on {{ticket}}, which you have', { ticket })
        : t('unfold.talk.goesToPerson', 'Goes on {{ticket}}, which {{name}} has', {
            ticket,
            name: taken?.name || t('unfold.talk.colleague', 'a colleague')
          })
    }
  }
}
