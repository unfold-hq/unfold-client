import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { WorkChange } from '#shared/unfold/unfold-contract'
import { canLandAt, type Approved, type Gate, type Stand } from '../landing/gate'
import { letIn } from '../landing/landings'
import { useGate } from '../landing/use-gate'
import { HoldButton } from './HoldButton'

/** The change as it goes to its branch, at the commit that is on screen. */
export const approvedOf = (change: WorkChange): Approved | null =>
  change.commit && change.project && change.pullRequest && canLandAt(change.pullRequest.url)
    ? {
        id: change.id,
        title: change.title,
        project: change.project,
        branch: change.branch,
        into: change.into,
        commit: change.commit,
        url: change.pullRequest.url,
        paths: change.files.map(({ path }) => path)
      }
    : null

const STANDS_IN_THE_WAY = new Set<Stand>(['conflict', 'behind', 'moved', 'shut', 'failed'])

function holdWords(stand: Stand | undefined, t: Translate): string {
  if (stand === 'checks') {
    return t('unfold.walk.holdWhen', 'Hold to merge once checks pass')
  }
  return stand === 'failed'
    ? t('unfold.walk.holdAnyway', 'Hold to merge anyway')
    : t('unfold.walk.holdToMerge', 'Hold to merge')
}

/** Where the pull request stands, in a line of its own. */
export function PullLine({
  change,
  gate
}: {
  change: WorkChange
  gate: Gate | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const { pullRequest, checks, into } = change
  const inTheWay = gate && STANDS_IN_THE_WAY.has(gate.stand) ? gate.why : ''
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
      {pullRequest ? (
        <Button
          variant="link"
          size="inlineText"
          onClick={() => void openAppHttpLink(pullRequest.url)}
        >
          {pullRequest.label}
          <ExternalLink />
        </Button>
      ) : null}
      {into ? <span>{t('unfold.walk.into', 'into {{into}}', { into })}</span> : null}
      {inTheWay ? (
        <span className="text-status-warning-foreground">{inTheWay}</span>
      ) : checks ? (
        <span>{checks.label}</span>
      ) : null}
    </span>
  )
}

/** Merges the change that was walked through, or leads to where that can be done. */
export function MergeDecision({
  change,
  gate,
  prominent
}: {
  change: WorkChange
  gate: Gate | undefined
  prominent: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const work = approvedOf(change)
  const { pullRequest } = change
  if (!work) {
    return pullRequest ? (
      <Button
        variant={prominent ? 'default' : 'outline'}
        size="sm"
        onClick={() => void openAppHttpLink(pullRequest.url)}
      >
        {t('unfold.walk.mergeThere', 'Open it to merge')}
        <ExternalLink />
      </Button>
    ) : null
  }
  return (
    <HoldButton
      again={t('unfold.walk.pressAgain', 'Press again to merge')}
      prominent={prominent}
      disabled={gate?.stand === 'shut'}
      onHeld={() => letIn([work], gate?.stand === 'failed')}
    >
      {holdWords(gate?.stand, t)}
    </HoldButton>
  )
}

export const useChangeGate = (change: WorkChange | undefined): Gate | undefined =>
  useGate(change ? approvedOf(change) : null)
