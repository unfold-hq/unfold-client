import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Maximize2, PanelRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { WorkLook } from '#shared/unfold/unfold-contract'
import { linesWithWords, useAgentWords } from './agent-words'
import { AgentDot, AgentNow, AgentState } from './AgentHeading'
import { AgentQuestion } from './AgentQuestion'
import { LookLines } from './LookLines'
import { LookScene } from './LookScene'
import { closePeek, holdPeek, leavePeek, stayInPeek, usePeek } from './peek'
import { bringToMiddle, keepBeside } from './stage'
import { SteerField } from './SteerField'
import { useWorkLook } from './use-work-look'

const EDGE_PX = 12
const ABOVE_ROW_PX = 40

/** What an agent does right now, beside its row, for as long as the pointer rests there. */
export function AgentPeek(): React.JSX.Element | null {
  const id = usePeek((peek) => peek.id)
  return id ? <PeekCard id={id} /> : null
}

function PeekCard({ id }: { id: string }): React.JSX.Element {
  const t = useTranslate()
  const { open, title, rowTop } = usePeek()
  const { look, problem } = useWorkLook(id)
  const draft = useAgentWords(id).drafts.get(look?.question?.id ?? '') ?? ''
  const card = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const node = card.current
    const stage = node?.offsetParent
    if (!node || !stage) {
      return
    }
    const { top, height } = stage.getBoundingClientRect()
    const lowest = height - node.offsetHeight - EDGE_PX
    node.style.top = `${Math.max(EDGE_PX, Math.min(rowTop - top - ABOVE_ROW_PX, lowest))}px`
  }, [rowTop, id])
  const go = (how: (id: string) => void): void => {
    closePeek()
    how(id)
  }
  return (
    <section
      ref={card}
      aria-label={t('unfold.agents.peek', 'What the agent on {{title}} does', { title })}
      inert={!open}
      data-agent-peek=""
      onPointerEnter={stayInPeek}
      onPointerLeave={leavePeek}
      onFocus={() => holdPeek(true)}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget) && !draft.trim()) {
          holdPeek(false)
          if (!currentTarget.matches(':hover')) {
            leavePeek()
          }
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          closePeek()
        }
      }}
      className={cn(
        'absolute right-3 z-30 flex h-84 w-[min(28rem,calc(100%-1.5rem))] flex-col gap-2 rounded-xl border border-border bg-popover p-2.5 text-popover-foreground shadow-floating right-sidebar-header-no-drag motion-safe:transition-[top,opacity,translate] motion-safe:duration-300 motion-safe:ease-out starting:translate-x-3 starting:opacity-0',
        !open && 'translate-x-3 opacity-0 motion-safe:duration-150'
      )}
    >
      <header className="flex h-6 shrink-0 items-center gap-2 pl-1">
        <AgentDot look={look} />
        <h2 className="min-w-0 flex-1 truncate text-[13px] font-medium">{look?.title ?? title}</h2>
        {look ? (
          <span className="flex text-2xs text-muted-foreground">
            <AgentState look={look} />
          </span>
        ) : null}
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('unfold.agents.keep', 'Keep it in view beside your session')}
          title={t('unfold.agents.keep', 'Keep it in view beside your session')}
          onClick={() => go(keepBeside)}
        >
          <PanelRight />
        </Button>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('unfold.agents.toMiddle', 'Talk with it in the middle')}
          title={t('unfold.agents.toMiddle', 'Talk with it in the middle')}
          onClick={() => go(bringToMiddle)}
        >
          <Maximize2 />
        </Button>
      </header>
      {look ? (
        <>
          <InSight look={look} />
          <div className="shrink-0 px-1 text-2xs text-muted-foreground">
            <AgentNow look={look} />
          </div>
          <SteerField look={look} hint={draft.trim() !== ''} />
        </>
      ) : problem ? (
        <p role="status" className="px-1 text-xs wrap-anywhere text-muted-foreground">
          {problem}
        </p>
      ) : (
        <DelayedLoadingStatus
          label={t('unfold.agents.reading', 'Reading what the agent does')}
          className="m-1"
        />
      )}
    </section>
  )
}

/** The one thing worth seeing at a glance: its question, or what is under its hands with the last thing that was said. */
function InSight({ look }: { look: WorkLook }): ReactNode {
  const words = useAgentWords(look.id)
  if (look.question) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <AgentQuestion look={look} question={look.question} />
      </div>
    )
  }
  const last = linesWithWords(look, words).findLast(
    ({ kind }) => kind === 'said' || kind === 'told'
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-end gap-2 overflow-hidden">
      {look.scene ? <LookScene scene={look.scene} className="flex-1" /> : null}
      {last ? (
        <div className="max-h-16 shrink-0 overflow-hidden px-1">
          <LookLines lines={[last]} compact />
        </div>
      ) : null}
    </div>
  )
}
