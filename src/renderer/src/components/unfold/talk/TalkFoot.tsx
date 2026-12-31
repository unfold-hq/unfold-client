import { Send } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { Talk } from '#shared/unfold/talk'
import type { TicketList } from '#shared/unfold/unfold-contract'
import { keepList, useKeptList } from '../aside/list-choice'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { ticketOf } from './pieces'
import { sendTalk, useSendings } from './send-talk'
import { reachesAgents, wayOf, type Standing } from './way'

/** What it comes to, and both ways to let it go. */
export function TalkFoot({
  projectId,
  talk,
  lists,
  standing,
  waits
}: {
  projectId: string
  talk: Talk
  lists: readonly TicketList[]
  standing: Standing
  /** Some of the words have no place yet. */
  waits: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { pieces } = talk
  const list = useKeptList(projectId, lists) ?? lists[0]
  const first = lists[0]?.id ?? ''
  const teams = useUnfoldAnswer(
    'ticket-teams',
    first ? { source: first, id: '', project: projectId } : null
  )
  const [chosen, setChosen] = useState('')
  const choices = teams.output?.teams ?? []
  const team = choices.find(({ id }) => id === chosen) ?? choices[0]
  const busy = useSendings(({ byPiece }) =>
    pieces.some(({ id }) => byPiece[id]?.state === 'sending')
  )
  const onTickets = pieces.filter((piece) => ticketOf(piece)).length
  const starts = pieces.filter((piece) => reachesAgents(wayOf(piece, standing))).length
  const noDone = pieces.filter((piece) => !piece.done && !ticketOf(piece)).length
  const asksList = lists.length > 1 && onTickets < pieces.length
  const send = (teamId: string): void =>
    void sendTalk({ projectId, listId: list?.id ?? '', team: teamId, standing })
  const stopped = busy || waits || pieces.length === 0 || !list
  return (
    <footer className="flex shrink-0 flex-col gap-2.5 border-t border-border px-4 py-3">
      <p role="status" className="text-xs text-muted-foreground">
        <span className="text-foreground">
          {t('unfold.talk.pieces', '{{count}} pieces', {
            count: pieces.length,
            defaultValue_one: '{{count}} piece'
          })}
        </span>
        {[
          onTickets > 0 &&
            t('unfold.talk.onTickets', '{{count}} on tickets that are there', {
              count: onTickets,
              defaultValue_one: '{{count}} on a ticket that is there'
            }),
          noDone > 0 &&
            t('unfold.talk.noDone', '{{count}} do not say when they are done', {
              count: noDone,
              defaultValue_one: '{{count}} does not say when it is done'
            })
        ]
          .filter(Boolean)
          .map((words) => `, ${words}`)
          .join('')}
      </p>
      {asksList || choices.length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {asksList && list ? (
            <Select value={list.id} onValueChange={(id) => keepList(projectId, id)} disabled={busy}>
              <SelectTrigger size="xs" aria-label={t('unfold.talk.list', 'New tickets go in')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {lists.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {choices.length > 1 && team ? (
            <Select value={team.id} onValueChange={setChosen} disabled={busy}>
              <SelectTrigger size="xs" aria-label={t('unfold.ticket.team', 'Team')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {choices.map(({ id }) => (
                  <SelectItem key={id} value={id}>
                    {id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={stopped || !team || starts === 0}
          onClick={() => send(team?.id ?? '')}
        >
          <Send />
          {starts > 0
            ? t('unfold.talk.startAll', 'Start {{count}}', { count: starts })
            : t('unfold.talk.startNone', 'Start')}
        </Button>
        <Button variant="outline" size="sm" disabled={stopped} onClick={() => send('')}>
          {t('unfold.talk.onlyTickets', 'Only the tickets')}
        </Button>
      </div>
      <p className="text-2xs text-muted-foreground empty:hidden">
        {team?.spend || teams.output?.problem || teams.problem}
      </p>
    </footer>
  )
}
