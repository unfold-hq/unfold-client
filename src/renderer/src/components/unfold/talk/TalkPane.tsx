import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AudioLines } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { PaneHeader } from '../agents/PaneHeader'
import { BESIDE, PlaceBeside, type Place } from '../agents/PlaceBeside'
import { bringToMiddle, putAway, talkedProjectOf } from '../agents/stage'
import { useWorkRevision } from '../connection/use-unfold'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { PanelProblem } from '../project-panel/PanelNotice'
import { PieceList } from './PieceList'
import { freshOf, withWords } from './pieces'
import { useSendings } from './send-talk'
import { TalkFoot } from './TalkFoot'
import { TalkMic } from './TalkMic'
import { TalkWords } from './TalkWords'
import { changeTalk, useTalk } from './talks'
import type { Standing } from './way'
import { cutBySentence, cutTalk, useCutting, type Cutting } from './use-cutting'
import { useSpokenWords } from './use-spoken-words'
import '@/assets/unfold-talk.css'

const NONE: ReadonlySet<string> = new Set()

/** Somebody says everything they want in a project, and it falls apart into pieces of work beside their words. */
export function TalkPane({
  id,
  place,
  style
}: {
  id: string
  place: Place
  style: CSSProperties
}): React.JSX.Element {
  const t = useTranslate()
  const projectId = talkedProjectOf(id)
  const { pieces } = useTalk(projectId)
  const title = t('unfold.talk.open', 'Talk it out')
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
            mark={<AudioLines aria-hidden="true" className="size-3.5" />}
            title={title}
            state={null}
            putAwayLabel={t('unfold.talk.putAway', 'Put it away. Your words stay')}
            onPutAway={() => putAway(id)}
          />
          <Field projectId={projectId} />
        </>
      ) : (
        <>
          <PlaceBeside
            title={title}
            mark={<AudioLines aria-hidden="true" className="size-3" />}
            state={pieces.length > 0 ? pieces.length : null}
            place={place}
            onBring={() => bringToMiddle(id)}
            onPutAway={() => putAway(id)}
          />
          {place === 'bar' ? null : (
            <ul className="flex flex-col gap-2 p-3 text-xs">
              {pieces.map((piece) => (
                <li key={piece.id} className="min-w-0 truncate">
                  {piece.title}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

/** The microphone was started while the caret stood here, so what it hears lands here. */
function useHears(field: React.RefObject<HTMLTextAreaElement | null>): boolean {
  const listening = useAppStoreKey(
    'dictationState',
    (state) => state === 'starting' || state === 'listening'
  )
  const [hears, setHears] = useState(false)
  useEffect(() => {
    setHears(listening && document.activeElement === field.current)
  }, [field, listening])
  return hears
}

function Field({ projectId }: { projectId: string }): React.JSX.Element {
  const talk = useTalk(projectId)
  const field = useRef<HTMLTextAreaElement>(null)
  const spoken = useRef<HTMLDivElement>(null)
  useSpokenWords(spoken, field, projectId)
  const hears = useHears(field)
  const [lit, setLit] = useState('')
  const revision = useWorkRevision()
  const { output, problem } = useUnfoldAnswer('project-tickets', { id: projectId }, revision)
  const { output: project } = useUnfoldAnswer('project', { id: projectId }, revision)
  const rows = useMemo(() => output?.lists.flatMap(({ tickets }) => tickets), [output])
  const tickets = useMemo(
    () =>
      rows?.map(({ source, id, identifier, title }) => ({ source, id, identifier, title })) ??
      (problem ? [] : undefined),
    [rows, problem]
  )
  const standing: Standing = {
    rowOf: (ref) => rows?.find(({ source, id }) => source === ref.source && id === ref.id),
    groupOf: (workItemId) =>
      project?.groups.find(({ rows: work }) => work.some(({ id }) => id === workItemId))?.key ?? ''
  }
  const cutting = useCutting(projectId, tickets)
  const reading = useMemo(
    () => (cutting?.state === 'cutting' ? new Set(cutting.fresh) : NONE),
    [cutting]
  )
  const litSaid = talk.pieces.find(({ id }) => id === lit)?.said
  const litWords = useMemo(() => (litSaid ? new Set(litSaid) : NONE), [litSaid])
  const waits = freshOf(talk).length > 0
  return (
    <div className="@container flex min-h-0 flex-1">
      <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1.2fr)] @2xl:grid-cols-[minmax(0,1fr)_minmax(280px,40%)] @2xl:grid-rows-1">
        <div ref={spoken} className="flex min-h-0 min-w-0 flex-col">
          <TalkWords
            field={field}
            talk={talk}
            reading={reading}
            lit={litWords}
            hears={hears}
            onWords={(words) => changeTalk(projectId, (now) => withWords(now, words))}
          />
          <div className="shrink-0 px-7 pt-3 pb-6">
            <TalkMic field={field} />
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col border-t border-border @2xl:border-t-0 @2xl:border-l">
          <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto px-3 py-3">
            {problem ? <PanelProblem>{problem}</PanelProblem> : null}
            <Cut
              projectId={projectId}
              cutting={cutting}
              onAgain={() => void cutTalk(projectId, tickets ?? [])}
            />
            {talk.pieces.length > 0 || talk.out.length > 0 ? (
              <PieceList
                projectId={projectId}
                talk={talk}
                standing={standing}
                lit={lit}
                onLit={setLit}
              />
            ) : cutting?.state === 'cutting' || waits ? null : (
              <Nothing projectId={projectId} />
            )}
          </div>
          {talk.pieces.length > 0 ? (
            <TalkFoot
              projectId={projectId}
              talk={talk}
              lists={output?.lists ?? []}
              standing={standing}
              waits={waits}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** What became of the cutting, when the words cannot tell it by themselves. */
function Cut({
  projectId,
  cutting,
  onAgain
}: {
  projectId: string
  cutting: Cutting | null
  onAgain: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (cutting?.state === 'by-hand') {
    return (
      <p className="px-1 text-xs text-muted-foreground">
        {t(
          'unfold.talk.byHand',
          'No agent on this computer can cut your words, so every sentence is a piece. Drag one onto another to join them.'
        )}
      </p>
    )
  }
  if (cutting?.state !== 'failed') {
    return null
  }
  return (
    <div className="flex flex-col items-start gap-2 px-1 pb-1">
      <p role="status" className="text-xs wrap-anywhere text-foreground">
        {t('unfold.talk.notCut', 'Your words are not in pieces yet.')}{' '}
        <span className="text-muted-foreground">{cutting.message}</span>
      </p>
      <span className="flex flex-wrap gap-1.5">
        <Button variant="outline" size="xs" onClick={onAgain}>
          {t('unfold.talk.again', 'Try again')}
        </Button>
        <Button variant="ghost-muted" size="xs" onClick={() => cutBySentence(projectId)}>
          {t('unfold.talk.perSentence', 'A piece per sentence')}
        </Button>
      </span>
    </div>
  )
}

const goneWords = ({ started, written }: { started: number; written: number }, t: Translate) =>
  [
    started > 0 && t('unfold.talk.started', '{{count}} at work', { count: started }),
    written > 0 && t('unfold.talk.written', '{{count}} in the tracker', { count: written })
  ]
    .filter(Boolean)
    .join(', ')

function Nothing({ projectId }: { projectId: string }): React.JSX.Element {
  const t = useTranslate()
  const gone = useSendings((sendings) => sendings.gone[projectId])
  const left = gone ? goneWords(gone, t) : ''
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center text-xs text-muted-foreground">
      <p className="text-[13px] font-medium text-foreground">
        {left || t('unfold.talk.none', 'Nothing said yet')}
      </p>
      <p className="max-w-64 leading-relaxed">
        {left
          ? t('unfold.talk.more', 'Say more whenever you like.')
          : t(
              'unfold.talk.how',
              'Each thing you want becomes a piece of work here. What belongs to a ticket that is there goes on that ticket.'
            )}
      </p>
    </div>
  )
}
