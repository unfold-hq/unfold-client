import { defineFixture } from '../../../component-fixtures/component-fixture'
import { OPEN_THREADS } from '../../sidebar/threads/unified/unified-thread-list-fixture-data'
import { LeadDialogue } from './LeadDialogue'
import { useLeadDialogue } from './use-lead-dialogue'
import type { ThreadLine } from './project-rows'
import { Planner } from './LeadPlanning'
import { LeadReadings } from './LeadReadings'
import { Paragraphs } from './LeadVersions'
import { blankBook, job, type Reading } from './lead-book'

const lines: ThreadLine[] = OPEN_THREADS.map((thread) => ({
  kind: 'thread',
  depth: 0,
  archived: false,
  snoozed: false,
  key: thread.paneKey,
  thread
}))
const sample = lines.slice(0, 5).map((l, i) => ({
  ...l,
  thread: {
    ...l.thread,
    paneTitle: ['semantic-release', 'Renovate', 'Sidebar search', 'Desktop updater', 'Build cache'][
      i
    ],
    responsePreview: [
      'Which branch should I use for the dry run?',
      'Testing the shared preset against the three local rules.',
      'Search now includes folder names.',
      'The update is ready for the next time you quit.',
      'The build reused the package cache.'
    ][i]
  }
}))
const many: ThreadLine[] = Array.from({ length: 61 }, (_, i) => ({ ...lines[2], key: String(i) }))
type Page =
  | 'capacity'
  | 'compare'
  | 'revision'
  | 'project'
  | 'unavailable'
  | 'briefing'
  | 'conversation'
  | 'status'
  | 'tasks'
  | 'context'
const identity = (page: Page) => `fixture:coordination:${page}`
function Example({ page }: { page: Page }) {
  const sessions =
    page === 'briefing'
      ? many
      : page === 'project'
        ? sample
        : page === 'unavailable'
          ? sample.slice(1)
          : lines
  const chat = useLeadDialogue('fixture', sessions, 'codex', identity(page))
  const source = { key: 'release', title: 'Checkout tests', text: '14 tests passed', at: 10 }
  const item: Reading = {
    question: 'Can we ship?',
    agent: 'codex',
    at: Date.UTC(2026, 1, 1),
    answer: 'The checkout tests passed. Release approval is still missing.',
    facts: [],
    history: [],
    sources: [0]
  }
  if (page === 'capacity' || page === 'compare' || page === 'revision') {
    return (
      <div className="space-y-3 bg-background p-4 text-sm">
        {page === 'capacity' ? (
          <Planner chat={chat} />
        ) : page === 'compare' ? (
          <LeadReadings
            chat={chat}
            turn={{
              ...item,
              id: 1,
              sources: [source],
              read: [source],
              branches: {
                a: [item],
                b: [
                  {
                    ...item,
                    agent: 'claude',
                    answer: 'Check the test scope. The report covers checkout only.'
                  }
                ]
              }
            }}
          />
        ) : (
          <Paragraphs
            chat={chat}
            before={{ at: 11, inputs: [source], text: 'Checkout passed.' }}
            current={{
              at: 14,
              inputs: [],
              text: 'Checkout passed.\n\nNo new test report arrived.'
            }}
          />
        )}
      </div>
    )
  }
  return (
    <div className="flex h-[690px] w-full flex-col bg-background">
      <LeadDialogue
        chat={{
          ...chat,
          tab:
            page === 'briefing' || page === 'project' || page === 'unavailable'
              ? 'conversation'
              : page
        }}
        count={sessions.length}
        provider="Codex"
        continueFrom={() => {}}
        visit={() => {}}
        setupVoice={() => {}}
        draft={() => {}}
        exchange={{ scope: 'fixture', project: 'fixture', others: [], setOffer: () => {} }}
      />
    </div>
  )
}
const example = (
  page: Page,
  width: number,
  interact?: (frame: HTMLElement) => void | Promise<void>
) =>
  defineFixture({
    width,
    interact,
    setup() {
      const note = {
        id: 'brief',
        title: 'Release criteria',
        versions: [{ at: Date.now(), text: 'All checkout tests pass.', inputs: [] }]
      }
      const sent = sample
        .slice(0, 2)
        .toReversed()
        .map(({ key, thread }, i) => ({
          ...job('Review our setup.', {
            key,
            label: thread.paneTitle,
            agent: thread.agentType,
            workspace: thread.worktree.id,
            host: 'local',
            session: key
          }),
          state: 'accepted',
          subject: thread.paneTitle,
          startedHere: i === 1
        }))
      const book = {
        ...blankBook(),
        notes: [note],
        budget: '1.00',
        jobs:
          page === 'project'
            ? sent
            : page === 'capacity'
              ? ['Checkout review', 'Mobile layout', 'Release notes'].map((title, i) => ({
                  ...job(title, {
                    key: title,
                    workspace: 'demo',
                    label: title,
                    host: 'local',
                    agent: 'codex',
                    session: title
                  }),
                  selected: true,
                  estimate: ['0.60', '0.40', '0.20'][i],
                  rank: i + 1
                }))
              : [
                  job('Check the totals. Wait for my approval.', 'new'),
                  job('Do we need a second test?')
                ]
      }
      localStorage.setItem(`unfold-coordination:${identity(page)}`, JSON.stringify(book))
      localStorage.setItem(
        `unfold-lead:${identity(page)}`,
        JSON.stringify({
          turns:
            page === 'project'
              ? [
                  {
                    id: 1,
                    question:
                      'Review our Renovate setup against the shared profiles and improve it. Do the same for semantic-release.',
                    answer: '',
                    sources: [],
                    assignments: sent.map((j) => j.id)
                  }
                ]
              : page === 'briefing'
                ? [
                    {
                      id: 1,
                      question: 'What is blocking the release?',
                      answer:
                        'The checkout review is still open. Two chats have only partial history.',
                      agent: 'codex',
                      at: Date.now(),
                      total: many.length,
                      read: many.slice(0, 40).map(({ key, thread }, i) => ({
                        key,
                        title: i === 0 ? 'Checkout review' : `Test ${i}`,
                        at: thread.latestTimestamp,
                        text: 'Review pending.',
                        partial: i >= 38,
                        searched: i < 38
                      })),
                      sources: [{ key: '0', title: 'Checkout review' }],
                      facts: [
                        {
                          index: 0,
                          statement: 'The checkout change is awaiting a review.',
                          quote: 'Review pending.'
                        }
                      ]
                    }
                  ]
                : [],
          draft:
            page === 'project'
              ? 'What’s waiting on me?'
              : page === 'unavailable'
                ? 'Review our Renovate setup against the shared profiles and improve it. Do the same for semantic-release.'
                : ''
        })
      )
    },
    render: () => <Example page={page} />
  })
async function askForUpdate(frame: HTMLElement) {
  frame
    .querySelector('textarea')
    ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )
}
export const unavailable = example('unavailable', 1060, askForUpdate)
export const project = example('project', 1060, askForUpdate)
export const opened = example('project', 1060, async (frame) => {
  await askForUpdate(frame)
  frame.querySelector<HTMLButtonElement>('.text-theme-accent')?.click()
})
export const citations = example('project', 1060, async (frame) => {
  await askForUpdate(frame)
  frame.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.click()
})
export const start = example('conversation', 720)
export const compact = example('conversation', 336)
export const status = example('status', 420)
export const proposals = example('tasks', 420)
export const sources = example('context', 420)

export const briefing = example('briefing', 720)
export const capacity = example('capacity', 480)
export const readings = example('compare', 740)
export const versions = example('revision', 420)
