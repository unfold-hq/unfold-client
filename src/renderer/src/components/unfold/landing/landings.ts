import { create } from 'zustand'
import { errorMessage } from '#shared/errors/error-message'
import { translate } from '@/i18n/i18n'
import { readAnswer } from '../connection/use-unfold-answer'
import { gitHubNumber, readGate, repoOf, type Approved, type Gate, type Stand } from './gate'

/** `approach` waits for its turn, `landed` is in, and `round` went round because something stood in the way. */
export type Phase = 'approach' | 'checks' | 'updating' | 'landing' | 'landed' | 'round'

export type Landing = {
  work: Approved
  phase: Phase
  /** What stood in the way of one that went round. */
  stand: Stand
  why: string
  checks: Gate['checks']
  /** The person merges it although a check failed. */
  anyway: boolean
  /** When it got in this phase. */
  since: number
  /** Work that landed before it and changes the same files. */
  after: Pick<Approved, 'id' | 'title'> | null
}

const SOON_MS = 2_500
const CHECKS_MS = 12_000
const READS_BEFORE_ROUND = 12

const useLandings = create<{ all: readonly Landing[] }>(() => ({ all: [] }))
const running = new Set<string>()
const reads = new Map<string, number>()

export const useAllLandings = (): readonly Landing[] => useLandings(({ all }) => all)

export function useLanding(id: string): Landing | undefined {
  return useLandings(({ all }) => all.find(({ work }) => work.id === id))
}

const landingOf = (id: string): Landing | undefined =>
  useLandings.getState().all.find(({ work }) => work.id === id)

const isUnderway = ({ phase }: Landing): boolean => phase !== 'landed' && phase !== 'round'
const laneOf = ({ project, into }: Approved): string => `${project} ${into}`

function keep(id: string, next: Partial<Landing>): void {
  useLandings.setState(({ all }) => ({
    all: all.map((landing) =>
      landing.work.id === id
        ? {
            ...landing,
            ...next,
            since: next.phase && next.phase !== landing.phase ? Date.now() : landing.since
          }
        : landing
    )
  }))
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Work that went in before this one and changed one of its files. */
function wentInBefore({ id, project, into, paths }: Approved): Landing['after'] {
  const before = useLandings
    .getState()
    .all.filter(({ phase, work }) => phase === 'landed' && work.id !== id)
    .toSorted((a, b) => b.since - a.since)
    .find(
      ({ work }) =>
        work.project === project &&
        work.into === into &&
        work.paths.some((path) => paths.includes(path))
    )
  return before ? { id: before.work.id, title: before.work.title } : null
}

function goRound(work: Approved, stand: Stand, why: string): void {
  keep(work.id, { phase: 'round', stand, why, after: wentInBefore(work) })
}

function land(work: Approved): void {
  keep(work.id, { phase: 'landed', stand: 'in', why: '' })
  void readAnswer('work-look', { id: work.id }).catch(() => undefined)
}

/** Brings it up to date where GitHub asks that, which leaves what the person looked at as it is. */
async function catchUp(work: Approved, why: string): Promise<void> {
  const repo = repoOf(work)
  const number = gitHubNumber(work.url)
  if (!repo || !number || !window.api.unfold) {
    goRound(work, 'behind', why)
    return
  }
  keep(work.id, { phase: 'updating' })
  const caughtUp = await window.api.unfold.catchUp({
    repoPath: repo.path,
    repoId: repo.id,
    number,
    commit: work.commit
  })
  if (caughtUp.ok) {
    keep(work.id, { phase: 'checks', work: { ...work, commit: caughtUp.commit } })
  } else {
    goRound(work, 'behind', caughtUp.message || why)
  }
}

async function enter(work: Approved, gate: Gate): Promise<void> {
  if (gate.stand !== 'queue') {
    keep(work.id, { phase: 'landing' })
  }
  const entered = await gate.enter()
  if (entered.ok) {
    if (entered.waits) {
      keep(work.id, { phase: 'checks' })
    } else {
      land(work)
    }
    return
  }
  const { stand } = await readGate(work)
  if (stand === 'in') {
    land(work)
  } else {
    goRound(work, stand === 'open' ? 'shut' : stand, entered.error)
  }
}

/** Takes one a step further. True when it moved, so that the next one is looked at right away. */
async function step(id: string): Promise<boolean> {
  const landing = landingOf(id)
  if (!landing || !isUnderway(landing)) {
    return true
  }
  const { work, anyway } = landing
  const gate = await readGate(work)
  if (landingOf(id)?.work !== work) {
    return true
  }
  const { stand, why, checks } = gate
  if (stand !== 'reading') {
    reads.delete(id)
  }
  if (stand === 'in') {
    land(work)
  } else if (stand === 'open' || stand === 'queue' || (stand === 'failed' && anyway)) {
    await enter(work, gate)
  } else if (stand === 'behind') {
    await catchUp(work, why)
  } else if (stand === 'checks') {
    keep(id, { phase: 'checks', checks, why })
    return false
  } else if (stand === 'reading') {
    const read = (reads.get(id) ?? 0) + 1
    reads.set(id, read)
    if (read < READS_BEFORE_ROUND) {
      return false
    }
    reads.delete(id)
    goRound(work, 'shut', why)
  } else {
    goRound(work, stand, why)
  }
  return true
}

/** One goes in at a time, as each one changes what the next has to fit on. Those whose checks run do not hold up the others. */
async function run(lane: string): Promise<void> {
  if (running.has(lane)) {
    return
  }
  running.add(lane)
  const underway = (): Landing[] =>
    useLandings
      .getState()
      .all.filter((landing) => isUnderway(landing) && laneOf(landing.work) === lane)
  for (let landings = underway(); landings.length > 0; landings = underway()) {
    let moved = false
    for (const { work } of landings) {
      const stepped = await step(work.id).catch((error: unknown) => {
        goRound(work, 'shut', errorMessage(error))
        return true
      })
      moved ||= stepped
    }
    if (!moved) {
      await wait(underway().every(({ phase }) => phase === 'checks') ? CHECKS_MS : SOON_MS)
    }
  }
  running.delete(lane)
}

/** Lets work in, in this order. What went round before gets another try. */
export function letIn(works: readonly Approved[], anyway = false): void {
  const since = Date.now()
  const ids = new Set(works.map(({ id }) => id))
  useLandings.setState(({ all }) => ({
    all: [
      ...all.filter(({ work }) => !ids.has(work.id)),
      ...works.map((work): Landing => ({
        work,
        phase: 'approach',
        stand: 'reading',
        why: '',
        checks: null,
        anyway,
        since,
        after: null
      }))
    ]
  }))
  for (const lane of new Set(works.map(laneOf))) {
    void run(lane)
  }
}

/** Takes work back that is not in yet, or clears away one that went round. */
export function takeBack(id: string): void {
  const landing = landingOf(id)
  if (landing && landing.phase !== 'landing' && landing.phase !== 'landed') {
    reads.delete(id)
    useLandings.setState(({ all }) => ({ all: all.filter(({ work }) => work.id !== id) }))
  }
}

/** What the agents need to know to bring work back that did not fit any more. */
export const askToSolve = ({ work: { into }, stand, why, after }: Landing): string =>
  stand === 'conflict'
    ? after
      ? translate(
          'unfold.landing.solveAfter',
          'This conflicts with {{into}} since “{{title}}” went in. Merge {{into}} into this branch and solve the conflicts, so that both changes stay.',
          { into, title: after.title }
        )
      : translate(
          'unfold.landing.solve',
          'This conflicts with {{into}}. Merge {{into}} into this branch and solve the conflicts, so that both changes stay.',
          { into }
        )
    : stand === 'behind'
      ? translate('unfold.landing.solveBehind', 'Bring this branch up to date with {{into}}.', {
          into
        })
      : translate('unfold.landing.solveOther', 'This could not be merged into {{into}}: {{why}}', {
          into,
          why
        })
