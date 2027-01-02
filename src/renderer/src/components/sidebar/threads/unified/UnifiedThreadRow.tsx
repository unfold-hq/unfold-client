import { useAppViewExternalStore } from '@/store/retained-views/app-state-view'
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useShallow } from '@/store/shallow'
import type { UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { SnoozeWakeTime } from '../snooze/SnoozeWakeTime'
import type { SidebarThread } from '../thread-record'
import { OpenThreadMenuItems } from './OpenThreadMenuItems'
import { RowHoverControls } from './RowHoverControls'
import { useThreadRunning } from './use-thread-running'
import { placeholderTabId } from './thread-archive-rule'
import { threadCornerMark, type ThreadMark } from './thread-mark'
import { useThreadRowFacts } from './thread-row-facts'
import { threadRowPlaces } from './thread-row-places'
import { ThreadRowControls } from './ThreadRowControls'
import { ThreadRowFrame } from './ThreadRowFrame'
import { ThreadRowLines } from './ThreadRowLines'
import { ThreadHoverCard } from './ThreadHoverCard'
import type { ThreadWslMark } from './ThreadWslMarks'
import { ThreadRowMarks } from './ThreadRowMarks'
import { ThreadMarkState } from './ThreadRowState'
import { ThreadMarkSwap } from './ThreadMarkSwap'
import { ThreadRowTime } from './ThreadRowTime'
import { UnifiedThreadMenu } from './UnifiedThreadMenu'
import {
  currentThread,
  inWorkspaceOf,
  subscribeThreadRow,
  useUnifiedThreads,
  type UnifiedThreads,
  type UnifiedThreadActions
} from './unified-threads-store'

/** Busy, or read with nothing new: only what is news or wants an answer stands out. */
const isSettled = (mark: ThreadMark | undefined): boolean =>
  !mark || mark === 'working' || mark === 'monitoring' || mark === 'interrupted'

function rowMark(
  thread: SidebarThread,
  mark: ThreadMark | undefined,
  showsStatus: boolean
): ThreadMark | undefined {
  if (!showsStatus) {
    return thread.unread ? 'unread' : undefined
  }
  return mark === 'woke' ? mark : threadCornerMark(thread, mark)
}

function useActivityDisclosure(selected: boolean) {
  const id = useId()
  const [choice, setChoice] = useState<boolean>()
  const expanded = choice ?? selected
  return { id, expanded, toggle: () => setChoice(!expanded) }
}

function markWithActivity(
  mark: ThreadMark | undefined,
  activity: ReactNode
): ThreadMark | undefined {
  return !activity || mark === 'unread' || mark === 'woke' || mark === 'limited' ? mark : undefined
}

function snoozeMenuState(thread: SidebarThread, snoozed: boolean, snoozable: boolean) {
  if (thread.plainTerminal) {
    return undefined
  }
  return snoozed ? 'snoozed' : snoozable ? 'available' : 'unavailable'
}

/** One thread in the thread list. */
export function UnifiedThreadRow({
  dense = false,
  thread: listed,
  archived,
  snoozed,
  namesHomeHosts,
  actions,
  onSelectThread,
  selected,
  revealed,
  wslMark = null,
  view,
  folderPath,
  about,
  moreMenuItems,
  renderActivity
}: {
  dense?: boolean
  thread: SidebarThread
  archived: boolean
  snoozed: boolean
  namesHomeHosts: boolean
  actions: UnifiedThreadActions
  onSelectThread?: () => void
  selected: boolean
  revealed: boolean
  wslMark?: ThreadWslMark | null
  view: UnifiedSidebarView
  folderPath?: string
  /** What the session works on: it names one without a name yet, and its place stands in for the workspace. */
  about?: { mark: ReactNode; title: string; place?: ReactNode }
  moreMenuItems?: ReactNode
  renderActivity?: (
    thread: SidebarThread,
    title: string,
    disclosure: { id: string; expanded: boolean; toggle: () => void }
  ) => { indicator: ReactNode; details?: ReactNode } | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const [contextOpen, setContextOpen] = useState(false)
  const [snoozeOpen, setSnoozeOpen] = useState(false)
  const menuOpen = contextOpen || snoozeOpen
  const disclosure = useActivityDisclosure(selected)
  const selectRow = useShallow((state: UnifiedThreads) => {
    const record = state.records.get(listed.paneKey)
    return {
      thread: archived ? state.present(listed) : currentThread(state, listed),
      projection: state.projection,
      pane: state.threadPanes.get(listed.paneKey),
      unbound: !!placeholderTabId(listed.paneKey) || (record?.tabOnly && !record.boundPane),
      snoozedUntil: record?.snoozedUntil,
      woke: record?.wokeAt !== undefined
    }
  })
  const paneKey = listed.paneKey
  const subscribe = useCallback(
    (notify: () => void) => subscribeThreadRow(paneKey, notify),
    [paneKey]
  )
  const { thread, projection, pane, unbound, snoozedUntil, woke } = useAppViewExternalStore(
    subscribe,
    () => selectRow(useUnifiedThreads.getState())
  )
  const running = useThreadRunning(
    pane === 'open' && !archived ? projection : null,
    paneKey,
    thread.worktree.id
  )
  // It opens through its tab's own host, wherever it is listed.
  const shown = useMemo(() => inWorkspaceOf(thread, listed), [thread, listed])
  const threadFacts = useThreadRowFacts(
    shown,
    archived,
    namesHomeHosts,
    snoozed ? 'snoozed' : woke ? 'woke' : undefined
  )
  const facts =
    about && threadFacts.title === t('threads.newChat', 'New chat')
      ? { ...threadFacts, title: about.title }
      : threadFacts
  const isThread = archived || pane !== undefined || thread.saved !== undefined
  const hasMenu = isThread || !!thread.waitingWorkers
  const closing = pane === 'closing' || !!thread.saved?.pendingClose
  const busy = !archived && (running || pane === 'waiting' || !!thread.waitingWorkers)
  const snoozable = isThread && !closing && !thread.plainTerminal && !unbound
  const quiet = !selected && !menuOpen && !thread.unread
  const receded = quiet && (isSettled(facts.mark) || thread.saved || archived || snoozed)
  const recedingBusy =
    quiet && !archived && (facts.mark === 'working' || facts.mark === 'monitoring')
  const namesProject = archived || snoozed || view.threadGroupBy !== 'repo'
  const mark = archived || snoozed ? undefined : rowMark(thread, facts.mark, view.status)
  const activity =
    view.status && !archived ? renderActivity?.(thread, facts.title, disclosure) : undefined
  const { indicator, details } = activity ?? {}
  const visibleMark = markWithActivity(mark, indicator)
  // Without statuses, unread is the only mark, and it does not stand in for the time.
  const state = (
    <ThreadMarkSwap mark={mark}>
      {snoozed && snoozedUntil !== undefined ? (
        <SnoozeWakeTime until={snoozedUntil} />
      ) : view.timestamp && !(mark && view.status) ? (
        <ThreadRowTime at={thread.latestTimestamp} layout="corner" />
      ) : null}
      {visibleMark ? <ThreadMarkState mark={visibleMark} /> : null}
    </ThreadMarkSwap>
  )
  const row = (
    <div
      className={cn(
        dense ? 'pb-0.5' : 'pb-1',
        // Under a heading, the card starts at its icon's left edge; Snoozed and Done have none, so the words align.
        dense || archived || snoozed ? 'pl-0.5' : view.threadGroupBy !== 'none' && 'pl-2.5'
      )}
    >
      <ThreadRowFrame
        layout={dense ? 'dense' : 'detailed'}
        label={folderPath ? `${facts.label}, ${folderPath}` : facts.label}
        selected={selected}
        revealed={revealed}
        dimmed={recedingBusy}
        lit={menuOpen}
        onOpen={onSelectThread ?? (() => actions.open(thread))}
      >
        <ThreadRowLines
          dense={dense}
          folderPath={folderPath}
          title={facts.title}
          titleClassName={cn(
            // Colour alone: a change of weight would wrap the title anew; hover and focus match selection.
            receded &&
              'text-foreground/85 can-hover:group-hover/compact-agent-row:text-foreground group-has-[:focus-visible]/compact-agent-row:text-foreground group-data-[state=open]/thread-hover:text-foreground'
          )}
          {...threadRowPlaces({ ...facts, thread: shown, namesProject, view })}
          {...(about?.place ? { below: about.place } : undefined)}
          marks={
            <>
              {about?.mark}
              <ThreadRowMarks thread={shown} wslMark={wslMark} view={view} />
            </>
          }
          corner={
            <span className={cn('flex h-5 min-w-0 items-center', activity && 'gap-1')}>
              {hasMenu && !closing ? (
                <RowHoverControls time={state} hoverOnly held={snoozeOpen}>
                  <ThreadRowControls
                    thread={thread}
                    title={facts.title}
                    archived={archived}
                    snoozed={snoozed}
                    snoozable={snoozable}
                    running={busy}
                    woke={mark === 'woke'}
                    actions={actions}
                    snoozeOpen={snoozeOpen}
                    onSnoozeOpenChange={setSnoozeOpen}
                  />
                </RowHoverControls>
              ) : (
                state
              )}
              {indicator}
            </span>
          }
        />
      </ThreadRowFrame>
      {details}
    </div>
  )
  return (
    <ThreadHoverCard thread={shown} facts={facts} suppressed={menuOpen}>
      {/* Around the menu, so a right-click in the card does not open the row's. */}
      <div data-thread-hover-trigger="" className="group/thread-hover">
        {hasMenu ? (
          <UnifiedThreadMenu
            thread={thread}
            actions={actions}
            archived={archived}
            doneDisabled={closing ? 'closing' : busy ? 'running' : undefined}
            snooze={snoozeMenuState(thread, snoozed, snoozable)}
            onOpenChange={setContextOpen}
            moreItems={moreMenuItems}
            openThreadItems={
              thread.saved ? undefined : () => <OpenThreadMenuItems thread={thread} />
            }
          >
            {row}
          </UnifiedThreadMenu>
        ) : (
          row
        )}
      </div>
    </ThreadHoverCard>
  )
}
