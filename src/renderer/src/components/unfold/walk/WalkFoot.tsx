import { useEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkChange, WorkLook } from '#shared/unfold/unfold-contract'
import { sayToAgent, useAgentWords } from '../agents/agent-words'
import { WordsField } from '../agents/WordsField'
import { LandingLine } from '../landing/LandingLine'
import { useLanding } from '../landing/landings'
import { MergeDecision, PullLine, useChangeGate } from './MergeDecision'
import {
  addRemark,
  dropRemark,
  keepWalk,
  remarksAsWords,
  useWalk,
  walkOf,
  type Remark
} from './walk-state'
import { markedLines, type WalkStop } from './walk-stops'
import { WalkRemarks } from './WalkRemarks'

const lineOf = ({ places }: WalkStop, line: string): number | undefined =>
  places.flatMap(markedLines).find(({ key }) => key === line)?.number

/** Keeps what stands in the field as a remark at the place in view. */
function keepDraft(id: string, stop: WalkStop | undefined): void {
  const { draft, line } = walkOf(id)
  const text = draft.trim()
  if (text) {
    addRemark(id, {
      stop: stop?.id ?? '',
      path: stop?.file.path ?? '',
      line: stop ? (lineOf(stop, line) ?? stop.place.at) : 0,
      text
    })
  }
}

/** Under the walk: say what is not right, go on, and at the end merge it or send it back. */
export function WalkFoot({
  look,
  change,
  stops,
  takesKeyboard,
  onGo,
  onOut,
  onLookAgain
}: {
  look: WorkLook
  change: WorkChange
  stops: readonly WalkStop[]
  takesKeyboard: number
  onGo: (at: number) => void
  onOut: () => void
  onLookAgain: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { id } = change
  const { near, at, remarks, draft, line } = useWalk(id)
  const { problem } = useAgentWords(id)
  const landing = useLanding(id)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (takesKeyboard > 0) {
      field.current?.focus({ preventScroll: true })
    }
  }, [takesKeyboard])
  const stop = near ? stops[at] : undefined
  const number = stop && line ? lineOf(stop, line) : undefined
  const here = stop ? remarks.filter((remark) => remark.stop === stop.id) : remarks
  const toTalk = (): void => keepWalk(id, { talk: true })
  const goOn = (): void => {
    if (stop) {
      onGo(at + 1)
    }
  }
  return (
    <div className="mx-auto flex w-full max-w-4xl shrink-0 flex-col gap-2 px-6 pt-1 pb-3">
      <WalkRemarks
        remarks={here}
        onDrop={(remark) => dropRemark(id, remark)}
        {...(stop
          ? {}
          : {
              onGo: (remark: Remark) => onGo(stops.findIndex((other) => other.id === remark.stop))
            })}
      />
      {look.say === 'back' && !landing ? (
        <WordsField
          fieldRef={field}
          label={t('unfold.walk.fieldLabel', 'Say what is not right: {{where}}', {
            where: stop?.file.path ?? change.title
          })}
          placeholder={
            number
              ? t('unfold.walk.askLine', 'What should be different at line {{line}}?', {
                  line: number
                })
              : stop
                ? t('unfold.walk.askHere', 'Not right? Say what should be different here')
                : t('unfold.agents.backAsk', 'Say what is not right')
          }
          value={draft}
          onChange={(words) => keepWalk(id, { draft: words })}
          onSend={() => (draft.trim() ? keepDraft(id, stop) : goOn())}
          busy={false}
          sendLabel={t('unfold.walk.keep', 'Keep this remark')}
          below={
            problem ? (
              <span role="alert" className="text-destructive">
                {problem}
              </span>
            ) : draft.trim() ? (
              t('unfold.walk.keepHint', 'Enter keeps it. The agents get it once you send it back.')
            ) : null
          }
        />
      ) : null}
      <div className="flex min-h-8 min-w-0 flex-wrap items-center justify-end gap-2">
        {landing ? (
          <LandingLine landing={landing} onSolve={toTalk} onLookAgain={onLookAgain} />
        ) : stop ? (
          <WalkSteps at={at} of={stops.length} onGo={onGo} onOut={onOut} />
        ) : (
          <Decision look={look} change={change} stops={stops} onGo={onGo} />
        )}
      </div>
    </div>
  )
}

function WalkSteps({
  at,
  of,
  onGo,
  onOut
}: {
  at: number
  of: number
  onGo: (at: number) => void
  onOut: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const last = at === of - 1
  return (
    <>
      <Button variant="ghost" size="sm" className="mr-auto" onClick={onOut}>
        {t('unfold.walk.whole', 'The whole change')}
      </Button>
      <span className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          {t('unfold.walk.at', '{{number}} of {{count}}', { number: at + 1, count: of })}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('unfold.walk.back', 'Back')}
          title={t('unfold.walk.back', 'Back')}
          disabled={at === 0}
          onClick={() => onGo(at - 1)}
        >
          <ArrowLeft />
        </Button>
        <Button size="sm" onClick={() => onGo(at + 1)}>
          {last ? t('unfold.walk.seenAll', 'Seen it all') : t('unfold.walk.next', 'Next')}
          {last ? null : <ArrowRight />}
        </Button>
      </span>
    </>
  )
}

/** Merge it, or give it back with what was not right. Remarks take the place of merging. */
function Decision({
  look,
  change,
  stops,
  onGo
}: {
  look: WorkLook
  change: WorkChange
  stops: readonly WalkStop[]
  onGo: (at: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { id } = change
  const { remarks, seen, draft } = useWalk(id)
  const { busy } = useAgentWords(id)
  const gate = useChangeGate(change)
  const next = stops.findIndex((stop) => !seen.includes(stop.id))
  const walked = next === -1
  const count = remarks.length + (draft.trim() ? 1 : 0)
  const sendBack = async (): Promise<void> => {
    keepDraft(id, undefined)
    if (await sayToAgent(look, remarksAsWords(walkOf(id).remarks))) {
      keepWalk(id, { remarks: [], talk: true })
    }
  }
  return (
    <>
      <span className="min-w-40 flex-1">
        <PullLine change={change} gate={gate} />
      </span>
      {stops.length > 0 ? (
        <Button
          variant={walked || count > 0 ? 'outline' : 'default'}
          size="sm"
          onClick={() => onGo(walked ? 0 : next)}
        >
          {walked
            ? t('unfold.walk.again', 'Walk it again')
            : seen.length > 0
              ? t('unfold.walk.goOn', 'Go on')
              : t('unfold.walk.start', 'Walk through it')}
        </Button>
      ) : null}
      {count > 0 ? (
        <Button size="sm" disabled={busy} onClick={() => void sendBack()}>
          {busy ? <LoadingSpinner className="size-3.5" /> : <Undo2 />}
          {t('unfold.walk.sendBack', 'Send it back with {{count}} remarks', {
            count,
            defaultValue_one: 'Send it back with {{count}} remark'
          })}
        </Button>
      ) : (
        <MergeDecision change={change} gate={gate} prominent={walked} />
      )}
    </>
  )
}
