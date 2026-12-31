import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { HelperNow } from './ask-helper'
import type { PointedStep } from './pointed-changes'

const agentOf = (helper: HelperNow | null, t: Translate): string =>
  helper?.kind || t('unfold.pointing.agent', 'An agent')

/** Where a change stands, while its agent has it. */
export function StepLine({
  step,
  helper,
  doing
}: {
  step: PointedStep
  helper: HelperNow | null
  doing: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const words = {
    queued: t('unfold.pointing.queued', 'Waits for the one before it'),
    waiting: t('unfold.pointing.waiting', 'Goes to an agent'),
    busy: doing,
    asks: t('unfold.pointing.asks', '{{agent}} asks you something', { agent: agentOf(helper, t) }),
    done: '',
    nothing: t('unfold.pointing.nothing', 'No file changed'),
    failed: ''
  }[step]
  return words ? (
    <span
      className={cn(
        'min-w-0 truncate',
        step !== 'asks' &&
          step !== 'nothing' &&
          'shimmer shimmer-steps-30 motion-reduce:animate-none'
      )}
    >
      {words}
    </span>
  ) : null
}

export const changesIt = (helper: HelperNow | null, t: Translate): string =>
  t('unfold.pointing.busy', '{{agent}} changes it', { agent: agentOf(helper, t) })

export const triesIt = (helper: HelperNow | null, t: Translate): string =>
  t('unfold.pointing.tries', '{{agent}} tries it out', { agent: agentOf(helper, t) })
