import { ArrowRight, Check, Send, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { sayToAgent } from '../agents/agent-words'
import { bringToMiddle } from '../agents/stage'
import { landingWords } from './landing-copy'
import { askToSolve, letIn, takeBack, type Landing } from './landings'
import { useNextReady } from './use-next-ready'

const SOLVED_BY_AGENTS = new Set<Landing['stand']>(['conflict', 'behind', 'failed'])

/** Sends work back to the agents with what stood in its way. */
async function letAgentsSolve(landing: Landing, onSolve?: () => void): Promise<void> {
  const { id, title } = landing.work
  const sent = await sayToAgent({ id, say: 'back', question: null }, askToSolve(landing))
  if (sent) {
    takeBack(id)
    onSolve?.()
    toast.success(translate('unfold.landing.solving', 'The agents make it fit'), {
      description: title
    })
  } else {
    toast.error(translate('unfold.landing.notSolving', 'The agents did not get it'), {
      description: title
    })
  }
}

export function LandingMark({ phase }: Pick<Landing, 'phase'>): React.JSX.Element {
  if (phase === 'landed') {
    return <Check aria-hidden="true" className="size-4 shrink-0 text-status-success" />
  }
  return phase === 'round' ? (
    <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-status-warning-foreground" />
  ) : (
    <Send
      aria-hidden="true"
      className={cn('size-4 shrink-0', phase === 'landing' ? '' : 'text-muted-foreground')}
    />
  )
}

/** What a person can still do about work on its way in. */
export function LandingActions({
  landing,
  size,
  onSolve,
  onLookAgain
}: {
  landing: Landing
  size: 'sm' | 'xs'
  /** After the agents got it back. */
  onSolve?: () => void
  onLookAgain: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { work, phase, stand } = landing
  const solvable = SOLVED_BY_AGENTS.has(stand)
  if (phase === 'landing' || phase === 'landed') {
    return null
  }
  if (phase !== 'round') {
    return (
      <Button variant="outline" size={size} onClick={() => takeBack(work.id)}>
        {t('unfold.landing.takeBack', 'Take it back')}
      </Button>
    )
  }
  return (
    <>
      <Button variant="ghost" size={size} onClick={() => takeBack(work.id)}>
        {t('unfold.landing.leave', 'Leave it')}
      </Button>
      {stand === 'moved' ? (
        <Button
          size={size}
          onClick={() => {
            takeBack(work.id)
            onLookAgain()
          }}
        >
          {t('unfold.landing.lookAgain', 'Look at it again')}
        </Button>
      ) : (
        <Button
          variant={solvable ? 'outline' : 'default'}
          size={size}
          onClick={() => letIn([work])}
        >
          {t('unfold.landing.again', 'Try again')}
        </Button>
      )}
      {solvable ? (
        <Button size={size} onClick={() => void letAgentsSolve(landing, onSolve)}>
          {t('unfold.landing.letSolve', 'Let the agents solve it')}
        </Button>
      ) : null}
    </>
  )
}

/** How far one piece of work is on its way in, with what a person can still do about it. */
export function LandingLine({
  landing,
  onSolve,
  onLookAgain
}: {
  landing: Landing
  onSolve: () => void
  onLookAgain: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ready = useNextReady(landing.work.id)
  const next = landing.phase === 'landing' || landing.phase === 'landed' ? ready : undefined
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <span role="status" className="mr-1 flex min-w-40 flex-1 items-center gap-2 text-sm">
        <LandingMark phase={landing.phase} />
        <span className="min-w-0 wrap-anywhere text-foreground">{landingWords(landing, t)}</span>
      </span>
      <LandingActions landing={landing} size="sm" onSolve={onSolve} onLookAgain={onLookAgain} />
      {next ? (
        <Button size="sm" className="max-w-full" onClick={() => bringToMiddle(next.id)}>
          <span className="truncate">
            {t('unfold.landing.next', 'Next: {{title}}', { title: next.title })}
          </span>
          <ArrowRight />
        </Button>
      ) : null}
    </div>
  )
}
