import type { AgentStatusEntry } from '#shared/agent-status/contracts/agent-status-types'
import { getDefaultSettings } from '#shared/orca-profiles/constants'
import { unifiedSidebarView, type UnifiedSidebarView } from '#shared/settings/unified-sidebar-view'
import { useAppStore } from '@/store'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { hoverRow } from '../../../../component-fixtures/hover-row'
import { getWorktreeCardReviewCacheKeys } from '../../workspace-card/review/worktree-card-review-resolution'
import type { SidebarThread } from '../thread-record'
import { NO_PROJECT_THREAD, OPEN_THREADS, REPOS } from './unified-thread-list-fixture-data'
import { renderSessionAgentActivity } from '@/components/unfold/project-sidebar/SidebarAgentActivity'
import { useNativeChatOpenSubagent } from '@/lib/agent-session/navigation/native-chat-open-subagent'
import { UnifiedThreadRow } from './UnifiedThreadRow'
import { NO_UNIFIED_THREADS, useUnifiedThreads } from './unified-threads-store'

const byId = (id: string): SidebarThread => {
  const found = OPEN_THREADS.find((thread) => thread.tab.id === id)
  if (!found) {
    throw new Error(`No fixture thread ${id}`)
  }
  return found
}
const guide = byId('guide')
const settled: SidebarThread = {
  ...guide,
  latestEvent: guide.paneEntry
    ? {
        id: 'guide-done',
        state: 'done',
        timestamp: guide.latestTimestamp,
        observedAt: guide.latestTimestamp,
        worktree: guide.worktree,
        repo: guide.repo,
        entry: guide.paneEntry,
        tab: guide.tab,
        agentType: guide.agentType,
        agentAlive: true,
        unread: false
      }
    : null
}

function ended(
  id: string,
  paneTitle: string,
  mainAgent: Omit<NonNullable<AgentStatusEntry['mainAgent']>, 'state' | 'stateStartedAt'>
): SidebarThread {
  const { paneEntry } = settled
  return {
    ...settled,
    paneKey: id,
    paneTitle,
    paneEntry: paneEntry && {
      ...paneEntry,
      mainAgent: { state: 'done', stateStartedAt: paneEntry.stateStartedAt, ...mainAgent }
    }
  }
}

/** One thread for each thing a row's corner can say. */
const STATES: SidebarThread[] = [
  byId('totals'),
  {
    ...byId('totals'),
    paneKey: 'monitoring',
    paneTitle: 'Wait for CI',
    currentAgentState: 'monitoring'
  },
  {
    ...byId('totals'),
    paneKey: 'monitoring-unread',
    paneTitle: 'Watch the nightly build',
    currentAgentState: 'monitoring',
    unread: true
  },
  byId('runner'),
  byId('currency'),
  ended('limited', 'Rewrite the install guide for Windows', {
    outcome: 'failure',
    failure: { error: 'rate_limit', message: 'You’ve hit your session limit · resets 3pm' }
  }),
  byId('lockfile'),
  ended('stopped', 'Rename the settings tabs', { outcome: 'cancellation' }),
  ended('unconfirmed', 'Sort the imports', { outcome: 'unconfirmed' }),
  {
    ...settled,
    paneKey: 'far',
    paneTitle: 'Profile_the_build_with_a_very_long_unbroken_name_that_cannot_wrap_at_a_space',
    worktree: { ...settled.worktree, hostId: 'ssh:build-server' }
  },
  {
    ...byId('runner'),
    paneKey: 'folder',
    paneTitle: 'Tidy the notes',
    worktree: { ...settled.worktree, displayName: 'orca', branch: '', isMainWorktree: true }
  },
  { ...NO_PROJECT_THREAD, paneKey: 'home', currentAgentState: 'waiting' },
  settled
]

const rows = (
  saved: Partial<UnifiedSidebarView>,
  width: number,
  interact?: (frame: HTMLElement) => Promise<void>,
  mergeQueuePosition?: number
) =>
  defineFixture({
    width,
    interact,
    setup: () => {
      const { worktree, repo } = byId('totals')
      const review = repo && getWorktreeCardReviewCacheKeys(worktree, repo, null)
      useAppStore.setState({
        repos: REPOS,
        hostedReviewCache: review
          ? {
              [review.hostedReviewCacheKey]: {
                fetchedAt: Date.now(),
                linkedReviewHintKey: '',
                data: {
                  provider: 'github',
                  number: 43922,
                  mergeQueuePosition,
                  title: 'Fix the totals',
                  state: 'open',
                  url: 'https://example.com/pull/43922',
                  status: 'success',
                  updatedAt: new Date().toISOString(),
                  mergeable: 'MERGEABLE'
                }
              }
            }
          : {}
      })
      useUnifiedThreads.setState({
        ...NO_UNIFIED_THREADS,
        threadPanes: new Map(STATES.map((thread) => [thread.paneKey, 'open']))
      })
    },
    render: () => {
      const view = unifiedSidebarView({
        ...getDefaultSettings('/home/test'),
        experimentalUnifiedSidebar: true,
        unifiedSidebarView: saved
      })
      return view ? (
        <div className="bg-worktree-sidebar p-1 text-worktree-sidebar-foreground">
          {STATES.map((thread) => (
            <UnifiedThreadRow
              key={thread.paneKey}
              thread={thread}
              archived={false}
              snoozed={false}
              namesHomeHosts={false}
              actions={{
                open: () => {},
                archive: () => {},
                restore: () => {},
                remove: () => {},
                snooze: async () => true,
                wake: () => {}
              }}
              selected={thread === settled}
              revealed={false}
              view={view}
            />
          ))}
        </div>
      ) : null
    }
  })

export const detailed = rows({}, 280)
export const detailedLoaderOff = defineFixture({
  ...detailed,
  store: {
    settings: { ...getDefaultSettings('/home/test'), experimentalNewAgentLoader: false }
  }
})
export const queuedReview = rows(
  {},
  280,
  async (frame) => {
    frame
      .querySelector<HTMLElement>('button[data-review-worktree]')
      ?.dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 150 })
      )
    await new Promise((resolve) => setTimeout(resolve, 1000))
  },
  2
)
export const detailedNarrow = rows({}, 212)
export const flat = rows({ threadGroupBy: 'none' }, 280)
export const withoutProjectName = rows({ projectName: false }, 212)
export const withoutWorkspaceName = rows({ workspaceName: false }, 212)
export const titleAndState = rows({ workspaceName: false, agentIcon: false }, 280)

export const hoverCard = rows({}, 280, (frame) => hoverRow(frame, '[data-thread-target]'))

/** Keyboard focus shows the button and its tooltip, as hover does. */
export const doneButton = rows({}, 280, async (frame) => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  const buttons = frame.querySelectorAll<HTMLElement>('[data-activity-thread-control]')
  const options: FocusOptions & { focusVisible: boolean } = { focusVisible: true }
  buttons[1]?.focus(options)
  await new Promise((resolve) => setTimeout(resolve, 400))
})

async function openMenu(frame: HTMLElement, title: string): Promise<void> {
  const { tab, worktree } = settled
  useAppStore.setState({
    unifiedTabsByWorktree: {
      [worktree.id]: [
        {
          id: tab.id,
          entityId: tab.id,
          groupId: 'group',
          worktreeId: worktree.id,
          contentType: 'terminal',
          label: '',
          customLabel: null,
          color: null,
          sortOrder: 0,
          createdAt: 0
        }
      ]
    }
  })
  const row = frame.querySelector(`[data-thread-target][aria-label^="${title}"]`)
  const box = row?.getBoundingClientRect()
  row?.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: (box?.left ?? 0) + 60,
      clientY: (box?.top ?? 0) + 20
    })
  )
  await new Promise((resolve) => setTimeout(resolve, 400))
}

export const menuRead = rows({}, 280, (frame) => openMenu(frame, 'Rename the settings tabs'))
export const menuSnooze = rows({}, 560, async (frame) => {
  await openMenu(frame, 'Rename the settings tabs')
  document.querySelector<HTMLElement>('[data-slot="context-menu-sub-trigger"]')?.click()
  await new Promise((resolve) => setTimeout(resolve, 400))
})
export const menuUnread = rows({}, 280, (frame) => openMenu(frame, 'Added the currency test'))

function SessionAgentRowFixture() {
  const thread = byId('totals')
  const opened = useNativeChatOpenSubagent(thread.paneKey)
  const entry = thread.currentAgentEntry ?? thread.paneEntry
  const view = unifiedSidebarView({
    ...getDefaultSettings('/home/test'),
    experimentalUnifiedSidebar: true
  })
  if (!entry || !view) {
    return null
  }
  const task = {
    kind: 'agent',
    membership: 'live',
    firstObservedAt: entry.updatedAt,
    observedAt: entry.updatedAt,
    stoppable: false,
    invocation: { invocationId: 'delegation', generation: 1 }
  } as const
  const open = () => {}
  return (
    <div className="bg-worktree-sidebar">
      <UnifiedThreadRow
        dense
        thread={{
          ...thread,
          paneTitle: 'Research agent navigation',
          currentAgentEntry: {
            ...entry,
            structuredHostOwned: true,
            children: [
              {
                ...task,
                id: 'patterns',
                providerId: 'patterns',
                name: 'Compare patterns',
                state: 'working'
              },
              {
                ...task,
                id: 'sources',
                providerId: 'sources',
                name: 'Check sources',
                state: 'waiting',
                parentChildWorkId: 'patterns'
              }
            ]
          }
        }}
        archived={false}
        snoozed={false}
        namesHomeHosts={false}
        actions={{
          open,
          archive: open,
          restore: open,
          remove: open,
          snooze: async () => true,
          wake: open
        }}
        selected={false}
        revealed={false}
        view={{ ...view, status: true, workspaceName: false, agentIcon: false, timestamp: false }}
        renderActivity={(current, title, disclosure) =>
          renderSessionAgentActivity(current, title, disclosure, open)
        }
      />
      <output className="sr-only">{opened?.agentId}</output>
    </div>
  )
}

export const sessionAgents = defineFixture({
  width: 360,
  render: () => <SessionAgentRowFixture />
})
