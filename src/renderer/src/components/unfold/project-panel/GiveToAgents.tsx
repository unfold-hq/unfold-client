import { useId, useRef, useState, type ReactNode } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapse } from '@/components/ui/collapse'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { TicketTeam } from '#shared/unfold/unfold-contract'

/** Both ways a ticket starts. Agents need to know when it is done; a person can start on any ticket. */
export function GiveToAgents({
  teams,
  problem,
  asksWhenDone,
  busy,
  giving,
  onGive,
  self,
  link
}: {
  /** Undefined while they are read. */
  teams: readonly TicketTeam[] | undefined
  problem: string
  asksWhenDone: boolean
  busy: boolean
  giving: boolean
  onGive: (team: string, doneWhen: string, from: Element | null) => void
  self: ReactNode
  link: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const field = useId()
  const button = useRef<HTMLButtonElement>(null)
  const [asking, setAsking] = useState(false)
  const [doneWhen, setDoneWhen] = useState('')
  const [chosen, setChosen] = useState('')
  const team = teams?.find(({ id }) => id === chosen) ?? teams?.[0]
  const needsAnswer = asksWhenDone && !doneWhen.trim()
  const start = (): void => {
    if (!team || busy) {
      return
    }
    if (needsAnswer) {
      setAsking(true)
      return
    }
    onGive(team.id, doneWhen.trim(), button.current)
  }
  return (
    <div className="flex flex-col">
      <Collapse open={asking} allowFocusRingOverflow>
        <div className="flex flex-col gap-1 pb-2.5">
          <label htmlFor={field} className="text-xs font-medium text-foreground">
            {t('unfold.ticket.whenDone', 'How do we know it is done?')}
          </label>
          <Textarea
            id={field}
            autoFocus
            rows={2}
            value={doneWhen}
            onChange={(event) => setDoneWhen(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                start()
              }
            }}
            placeholder={t('unfold.ticket.whenDoneHint', 'The total matches the invoice')}
            className="min-h-0 resize-none"
          />
        </div>
      </Collapse>
      <div className="flex flex-wrap items-center gap-1.5">
        {self}
        <Button
          ref={button}
          variant="outline"
          size="xs"
          disabled={busy || !team || (asking && needsAnswer)}
          onClick={start}
        >
          {giving ? <LoadingSpinner className="size-3" /> : <Send />}
          {t('unfold.tickets.agents', 'Agents')}
        </Button>
        {teams && teams.length > 1 && team ? (
          <Select value={team.id} onValueChange={setChosen} disabled={busy}>
            <SelectTrigger size="xs" aria-label={t('unfold.ticket.team', 'Team')} className="h-6">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {teams.map(({ id }) => (
                <SelectItem key={id} value={id}>
                  {id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {link}
      </div>
      {team ? (
        <p className="pt-1.5 text-2xs text-muted-foreground">{team.spend}</p>
      ) : problem ? (
        <p className="pt-1.5 text-2xs text-muted-foreground">{problem}</p>
      ) : null}
    </div>
  )
}
