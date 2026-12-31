import { Suspense, type CSSProperties } from 'react'
import { PanelRightOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { openUnfoldPanel } from '../connection/unfold-panel-route'
import { useWalks } from '../walk/use-walks'
import { keepWalk } from '../walk/walk-state'
import { AgentDot, AgentState } from './AgentHeading'
import { AgentTalk } from './AgentTalk'
import { PaneHeader } from './PaneHeader'
import { BESIDE, PlaceBeside, type Place } from './PlaceBeside'
import { bringToMiddle, putAway, useStage } from './stage'
import { useWorkLook } from './use-work-look'

const WorkWalk = lazyWithRetry(() =>
  import('../walk/WorkWalk').then(({ WorkWalk: walk }) => ({ default: walk }))
)

/** The talk of one agent on the stage, in the middle or beside it. */
export function AgentPane({
  id,
  place,
  style
}: {
  id: string
  place: Place
  style: CSSProperties
}): React.JSX.Element {
  const t = useTranslate()
  const { look, problem } = useWorkLook(id)
  const brought = useStage((stage) => stage.brought)
  const middle = place === 'middle'
  const walk = useWalks(id)
  const title = look?.title ?? t('unfold.agents.anAgent', 'An agent')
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
      {middle ? (
        <PaneHeader
          mark={<AgentDot look={look} />}
          title={title}
          state={
            look ? (
              <>
                <AgentState look={look} />
                {look.team ? <span className="min-w-0 truncate">· {look.team}</span> : null}
              </>
            ) : null
          }
          putAwayLabel={t('unfold.agents.putAway', 'Put it away. The agent goes on')}
          onPutAway={() => putAway(id)}
        >
          {walk.can ? (
            <Button variant="ghost" size="xs" onClick={() => keepWalk(id, { talk: walk.does })}>
              {walk.does
                ? t('unfold.walk.toTalk', 'Look at the talk')
                : t('unfold.walk.toChange', 'Look at the change')}
            </Button>
          ) : null}
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.agents.details', 'Everything about this work')}
            title={t('unfold.agents.details', 'Everything about this work')}
            onClick={() => void openUnfoldPanel(id).catch(() => undefined)}
          >
            <PanelRightOpen />
          </Button>
        </PaneHeader>
      ) : (
        <PlaceBeside
          title={title}
          mark={<AgentDot look={look} />}
          state={look ? <AgentState look={look} /> : null}
          place={place}
          onBring={() => bringToMiddle(id)}
          onPutAway={() => putAway(id)}
        />
      )}
      {place === 'bar' ? null : middle && walk.does && look ? (
        <Suspense fallback={null}>
          <WorkWalk look={look} takesKeyboard={brought} />
        </Suspense>
      ) : (
        <AgentTalk
          look={look}
          problem={problem}
          middle={middle}
          takesKeyboard={middle ? brought : 0}
        />
      )}
    </section>
  )
}
