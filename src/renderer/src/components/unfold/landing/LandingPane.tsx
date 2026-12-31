import { useState, type CSSProperties } from 'react'
import { Send } from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProjectWorkRow, WorkChange } from '#shared/unfold/unfold-contract'
import { PaneHeader } from '../agents/PaneHeader'
import { BESIDE, PlaceBeside, type Place } from '../agents/PlaceBeside'
import { bringToMiddle, landingProjectOf, putAway } from '../agents/stage'
import { useWorkRevision } from '../connection/use-unfold'
import { useKeptAnswers, useUnfoldAnswer } from '../connection/use-unfold-answer'
import { HoldButton } from '../walk/HoldButton'
import { approvedOf } from '../walk/MergeDecision'
import { useWalked } from '../walk/use-walks'
import { keepWalk } from '../walk/walk-state'
import { nameOf } from '../walk/walk-stops'
import { landingWords } from './landing-copy'
import { LandingActions, LandingMark } from './LandingLine'
import type { FlightKind } from './glide'
import { LandingSky, type Flight } from './LandingSky'
import { letIn, useAllLandings, type Landing } from './landings'
import { ReadyRow } from './ReadyRow'
import '@/assets/unfold-landing.css'
import '@/assets/unfold-walk.css'

const NOTHING: readonly ProjectWorkRow[] = []

const kindOf = ({ phase }: Landing): FlightKind =>
  phase === 'landed' || phase === 'round' || phase === 'landing' ? phase : 'flying'

const isIn = ({ phase }: Landing): boolean => phase === 'landed'

/** The way in for everything a project has ready: planes that land on the branch one after another. */
export function LandingPane({
  id,
  place,
  style
}: {
  id: string
  place: Place
  style: CSSProperties
}): React.JSX.Element {
  const t = useTranslate()
  const { output: project } = useUnfoldAnswer(
    'project',
    { id: landingProjectOf(id) },
    useWorkRevision()
  )
  const rows = project?.groups.flatMap((group) => group.rows) ?? NOTHING
  const all = useAllLandings()
  const [openedAt] = useState(Date.now)
  const landings = all.filter(
    (landing) =>
      rows.some((row) => row.id === landing.work.id) &&
      (!isIn(landing) || landing.since >= openedAt)
  )
  const ready = (project?.groups.find(({ key }) => key === 'review')?.rows ?? NOTHING).filter(
    (row) => row.holder.by === 'agents' && !all.some(({ work }) => work.id === row.id)
  )
  const title = t('unfold.landing.title', 'Ready to go in')
  const state = landings.length > 0 ? doneWords(landings, t) : ''
  return (
    <section
      data-stage-pane={id}
      aria-label={title}
      style={style}
      className={cn(
        'native-chat-appearance relative flex min-h-0 min-w-0 flex-col overflow-clip bg-chat-pane text-chat-foreground motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0',
        BESIDE[place]
      )}
    >
      {place === 'middle' ? (
        <>
          <PaneHeader
            mark={<Send aria-hidden="true" className="size-3.5" />}
            title={title}
            state={null}
            putAwayLabel={t('unfold.landing.putAway', 'Put it away. What lands goes on')}
            onPutAway={() => putAway(id)}
          />
          <div className="scrollbar-sleek @container flex min-h-0 flex-1 flex-col overflow-y-auto">
            <Field landings={landings} ready={ready} />
          </div>
        </>
      ) : (
        <>
          <PlaceBeside
            title={title}
            mark={<Send aria-hidden="true" className="size-3" />}
            state={state}
            place={place}
            onBring={() => bringToMiddle(id)}
            onPutAway={() => putAway(id)}
          />
          {place === 'bar' ? null : (
            <ul className="flex flex-col gap-2 p-3 text-xs">
              {landings.map((landing) => (
                <li key={landing.work.id} className="flex min-w-0 items-start gap-2">
                  <LandingMark phase={landing.phase} />
                  <span className="min-w-0 truncate">{landing.work.title}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function doneWords(landings: readonly Landing[], t: Translate): string {
  return t('unfold.landing.done', '{{done}} of {{count}} landed', {
    done: landings.filter(isIn).length,
    count: landings.length
  })
}

function Field({
  landings,
  ready
}: {
  landings: readonly Landing[]
  ready: readonly ProjectWorkRow[]
}): React.JSX.Element {
  const t = useTranslate()
  const changes = useKeptAnswers(
    'work-change',
    ready.map(({ id }) => ({ id }))
  )
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({})
  const [order, setOrder] = useState<readonly string[]>([])
  const added = [...landings.map(({ work }) => work.id), ...ready.map(({ id }) => id)].filter(
    (id) => !order.includes(id)
  )
  if (added.length > 0) {
    setOrder([...order, ...added])
  }
  const walked = useWalked(changes)
  const isChosen = (index: number): boolean =>
    choices[ready[index]?.id ?? ''] ?? walked[index] ?? false
  const works = changes.flatMap((change, index) => {
    const work = change && isChosen(index) ? approvedOf(change) : null
    return work ? [work] : []
  })
  const branches = [
    ...new Set([...landings.map(({ work }) => work.into), ...changes.map((change) => change?.into)])
  ].filter(Boolean)
  const flights: Flight[] = [
    ...landings.map((landing) => ({
      id: landing.work.id,
      title: landing.work.title,
      words: landing.phase === 'round' ? '' : landingWords(landing, t),
      kind: kindOf(landing)
    })),
    ...ready.map(({ id, title }): Flight => ({
      id,
      title,
      words: '',
      kind: works.some((work) => work.id === id) ? 'chosen' : 'idle'
    }))
  ]
  const checksRun = landings.some(({ phase }) => phase === 'checks')
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-6 pb-6 @sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {headline(landings, ready.length, t)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {checksRun
            ? t(
                'unfold.landing.keepOpen',
                'Each goes in once its checks pass, as long as this app is open.'
              )
            : t(
                'unfold.landing.how',
                'They go in one after another. What no longer fits goes round and does not hold up the rest.'
              )}
        </p>
      </div>
      <LandingSky flights={flights} into={branches.join(', ')} />
      <ul className="flex min-w-0 flex-col divide-y divide-border rounded-xl border border-border">
        {order.map((id) => {
          const landing = landings.find(({ work }) => work.id === id)
          if (landing) {
            return <LandingRow key={id} landing={landing} />
          }
          const index = ready.findIndex((row) => row.id === id)
          const row = ready[index]
          return row ? (
            <ReadyRow
              key={id}
              id={id}
              title={row.title}
              walked={walked[index] ?? false}
              chosen={isChosen(index)}
              touches={touchedAbove(ready, changes, index)}
              onChoose={(chosen) => setChoices({ ...choices, [id]: chosen })}
              onLook={() => lookAt(id)}
            />
          ) : null
        })}
      </ul>
      {ready.length > 0 ? (
        <div className="flex items-center justify-end">
          <HoldButton
            again={t('unfold.walk.pressAgain', 'Press again to merge')}
            prominent
            disabled={works.length === 0}
            onHeld={() => letIn(works)}
          >
            {works.length === 0
              ? t('unfold.landing.chooseFirst', 'Choose what goes in')
              : t('unfold.landing.holdAll', 'Hold to land {{count}}', { count: works.length })}
          </HoldButton>
        </div>
      ) : null}
    </div>
  )
}

function headline(landings: readonly Landing[], ready: number, t: Translate): string {
  const landed = landings.filter(isIn).length
  if (landings.length === 0) {
    return ready === 0
      ? t('unfold.landing.none', 'Nothing is ready to go in')
      : t('unfold.landing.ready', '{{count}} pieces of work are ready', {
          count: ready,
          defaultValue_one: '{{count}} piece of work is ready'
        })
  }
  return landed === landings.length
    ? t('unfold.landing.allIn', 'All {{count}} landed', {
        count: landed,
        defaultValue_one: 'It landed'
      })
    : t('unfold.landing.someIn', '{{done}} of {{count}} landed', {
        done: landed,
        count: landings.length
      })
}

/** Work above this one in the list that changes one of the same files. */
function touchedAbove(
  ready: readonly ProjectWorkRow[],
  changes: readonly (WorkChange | undefined)[],
  index: number
): { title: string; file: string } | null {
  const own = new Set(
    changes[index]?.files.filter(({ kind }) => kind !== 'made').map(({ path }) => path)
  )
  for (const [other, change] of changes.slice(0, index).entries()) {
    const same = change?.files.find(({ path }) => own.has(path))
    if (same) {
      return { title: ready[other]?.title ?? '', file: nameOf(same.path) }
    }
  }
  return null
}

function lookAt(id: string): void {
  keepWalk(id, { talk: false, near: false })
  bringToMiddle(id)
}

function LandingRow({ landing }: { landing: Landing }): React.JSX.Element {
  const t = useTranslate()
  const { work, phase } = landing
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <LandingMark phase={phase} />
      <span className="min-w-0 flex-1 basis-36">
        <span className="block truncate text-sm text-foreground">{work.title}</span>
        <span role="status" className="block text-xs wrap-anywhere text-muted-foreground">
          {landingWords(landing, t)}
        </span>
      </span>
      <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5 empty:hidden">
        <LandingActions landing={landing} size="xs" onLookAgain={() => lookAt(work.id)} />
      </span>
    </li>
  )
}
