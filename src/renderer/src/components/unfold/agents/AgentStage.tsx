import { Suspense, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useElementSize } from '@/hooks/use-element-size'
import { animateListFold } from '@/components/ui/list-fold-transition'
import { cn } from '@/lib/class-names'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import { useUnfoldFollowed } from '../connection/use-unfold'
import { useProjectSelection } from '../project-sidebar/project-selection'
import { bringsProjectAlong } from '../project-sidebar/show-in-project'
import { useWalks } from '../walk/use-walks'
import { AgentPane } from './AgentPane'
import { AgentPeek } from './AgentPeek'
import { useFrontKey, useOnStartPage } from './front-tab'
import { OwnChatPane } from './OwnChatPane'
import type { Place } from './PlaceBeside'
import {
  bringOwnChatBack,
  goToStageOf,
  keepOwnSize,
  landingProjectOf,
  leadProjectOf,
  moveStageWith,
  OWN_CHAT,
  talkedProjectOf,
  useStage
} from './stage'
import '@/assets/unfold-agents.css'

const NONE: readonly string[] = []
const ROOM_FOR_TWO_PX = 640
/** The lines of a change, work that lands and words that fall apart need the width more than what stands beside them. */
const ROOM_BESIDE_WALK_PX = 1120
const BAR = 'var(--app-header-height)'
const GAP_PX = 8
const STAGE = '[data-agent-stage]'

const LandingPane = lazyWithRetry(() =>
  import('../landing/LandingPane').then(({ LandingPane: pane }) => ({ default: pane }))
)

const LeadPane = lazyWithRetry(() =>
  import('../project-sidebar/LeadPane').then(({ LeadPane: pane }) => ({ default: pane }))
)
const TalkPane = lazyWithRetry(() =>
  import('../talk/TalkPane').then(({ TalkPane: pane }) => ({ default: pane }))
)

/** What stands on the stage without being a talk with an agent. */
function paneFor(id: string): typeof LandingPane | null {
  if (leadProjectOf(id)) {
    return LeadPane
  }
  if (landingProjectOf(id)) {
    return LandingPane
  }
  return talkedProjectOf(id) ? TalkPane : null
}

type Laid = { place: Place; style: CSSProperties }

function gridFor(beside: number, narrow: boolean): CSSProperties {
  return narrow || beside === 0
    ? {
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridTemplateRows: `minmax(0, 1fr) repeat(${beside}, ${BAR})`
      }
    : {
        gridTemplateColumns: 'minmax(0, 1fr) clamp(268px, 31%, 348px)',
        gridTemplateRows: `repeat(${beside}, minmax(0, 1fr))`
      }
}

/** `clear` leaves the top right corner to the window's own buttons. */
function laidAt(index: number, { narrow, clear }: { narrow: boolean; clear: boolean }): Laid {
  if (narrow) {
    return { place: index === 0 ? 'middle' : 'bar', style: { gridColumn: 1, gridRow: index + 1 } }
  }
  if (index === 0) {
    return { place: 'middle', style: { gridColumn: 1, gridRow: '1 / -1' } }
  }
  return {
    place: 'beside',
    style: {
      gridColumn: 2,
      gridRow: index,
      marginTop: index > 1 ? 0 : clear ? BAR : GAP_PX,
      marginRight: GAP_PX,
      marginBottom: GAP_PX
    }
  }
}

/**
 * Where the person's session stands, and beside it the agents they talk with. Without an agent it adds
 * nothing to the workbench; the workbench itself never leaves the tree, so its session goes on.
 */
export function AgentStage({
  shown,
  children
}: {
  /** The person is where sessions are, not on a page such as the settings. */
  shown: boolean
  children: ReactNode
}): React.JSX.Element {
  const wanted = useAppStoreKey('settings', showsProjectView) && shown
  const opened = useStage((stage) => stage.order)
  // A page without a session has nothing to follow beside the middle.
  const onStartPage = useOnStartPage()
  const away = onStartPage && opened.length > 0 && opened[0] !== OWN_CHAT
  const order = !wanted ? NONE : away ? opened.filter((id) => id !== OWN_CHAT) : opened
  const open = order.length > 0
  const stage = useRef<HTMLDivElement>(null)
  const { ref: measure, size } = useElementSize<HTMLDivElement>()
  const middle = order[0] ?? ''
  const wide = useWalks(middle).does || paneFor(middle) !== null
  const room = {
    narrow: size !== null && size.width < (wide ? ROOM_BESIDE_WALK_PX : ROOM_FOR_TWO_PX),
    clear: !useAppStoreKey('rightSidebarOpen')
  }
  useUnfoldFollowed(open)
  useEffect(
    () =>
      moveStageWith((change) => {
        keepOwnSize(stage.current)
        animateListFold(stage.current, change, STAGE, 'data-stage-pane')
      }),
    []
  )
  useOwnChatInFront(open, !wide)
  useEffect(
    () =>
      useProjectSelection.subscribe(({ projectKey }, { projectKey: before }) => {
        if (projectKey !== null && projectKey !== before) {
          goToStageOf(projectKey, before)
        }
      }),
    []
  )
  return (
    <div ref={measure} className="relative flex min-h-0 min-w-0 flex-1">
      <div
        ref={stage}
        data-agent-stage=""
        className={cn('min-h-0 min-w-0 flex-1', open ? 'grid bg-chat-pane' : 'flex')}
        style={open ? gridFor(order.length - 1, room.narrow) : undefined}
      >
        <OwnChatPane
          laid={open && !away ? laidAt(order.indexOf(OWN_CHAT), room) : null}
          away={wanted && away}
        >
          {children}
        </OwnChatPane>
        {order
          .filter((id) => id !== OWN_CHAT)
          .map((id) => {
            const Pane = paneFor(id)
            return Pane ? (
              <Suspense key={id} fallback={null}>
                <Pane id={id} {...laidAt(order.indexOf(id), room)} />
              </Suspense>
            ) : (
              <AgentPane key={id} id={id} {...laidAt(order.indexOf(id), room)} />
            )
          })}
      </div>
      {wanted ? <AgentPeek /> : null}
    </div>
  )
}

/** Another session, tab or start page in front stands in the middle, whoever was there. */
function useOwnChatInFront(open: boolean, follows: boolean): void {
  const front = useFrontKey()
  const before = useRef(front)
  useEffect(() => {
    if (before.current !== front) {
      before.current = front
      if (open && front && !bringsProjectAlong()) {
        bringOwnChatBack(follows)
      }
    }
  }, [front, open, follows])
}
