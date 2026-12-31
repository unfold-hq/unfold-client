import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import { useWorkRevision } from '../connection/use-unfold'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { approvedOf } from '../walk/MergeDecision'
import type { Gate } from './gate'
import { useGate } from './use-gate'

const WORTH_TELLING = new Set<Gate['stand']>(['conflict', 'behind', 'failed', 'shut'])

/** Work that is ready to go in and does not have the person's yes yet. */
export function ReadyRow({
  id,
  title,
  walked,
  chosen,
  touches,
  onChoose,
  onLook
}: {
  id: string
  title: string
  walked: boolean
  chosen: boolean
  /** Work above it that changes one of the same files. */
  touches: { title: string; file: string } | null
  onChoose: (chosen: boolean) => void
  onLook: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const name = useId()
  const { output: change, problem } = useUnfoldAnswer('work-change', { id }, useWorkRevision())
  const work = change ? approvedOf(change) : null
  const gate = useGate(work)
  const inTheWay =
    gate?.stand === 'checks'
      ? t('unfold.landing.checksRun', 'checks still run')
      : gate && WORTH_TELLING.has(gate.stand)
        ? gate.why
        : ''
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <Checkbox
        aria-labelledby={name}
        checked={chosen && work !== null}
        disabled={!work}
        onCheckedChange={(checked) => onChoose(checked === true)}
      />
      <span className="min-w-0 flex-1 basis-36">
        <span id={name} className="block truncate text-sm text-foreground">
          {title}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {[
            walked
              ? t('unfold.landing.walked', 'You walked through it')
              : t('unfold.landing.unseen', 'You did not walk through it yet'),
            inTheWay ||
              (touches
                ? t('unfold.landing.touches', 'also changes {{file}}, like “{{title}}”', touches)
                : ''),
            change && !work ? t('unfold.landing.there', 'to be merged on its own page') : '',
            change ? '' : problem
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <Button variant={walked ? 'ghost' : 'outline'} size="xs" className="ml-auto" onClick={onLook}>
        {walked
          ? t('unfold.walk.again', 'Walk it again')
          : t('unfold.walk.start', 'Walk through it')}
      </Button>
    </li>
  )
}
