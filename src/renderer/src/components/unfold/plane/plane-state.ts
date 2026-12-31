import { create } from 'zustand'
import type { PlaneNews } from '#shared/unfold/plane'
import type { WorkView } from '#shared/unfold/unfold-contract'

const PASSES_MS = 6_000

type Step = 'works' | 'asks' | 'ready'

/** Work that agents do because the person pointed at something outside the app. */
export type FollowedWork = {
  id: string
  /** The ticket's own name in the tracker, or else its title. */
  name: string
  title: string
  step: Step
  /** What the agents ask, or why they stopped. */
  asks: string
  /** The step the person already saw. */
  seen: Step | null
}

/** News that is about a ticket opens it in the tracker. */
type PassingNews = PlaneNews & { url: string }

type PlaneState = {
  /** Counts the times it was pulled, so that what the card offers is read again. */
  pulls: number
  /** The project somebody chose on the card. Until then it is the one open in the app. */
  project: string | null
  passing: PassingNews | null
  followed: readonly FollowedWork[]
}

export const usePlane = create<PlaneState>(() => ({
  pulls: 0,
  project: null,
  passing: null,
  followed: []
}))

export function pulled(): void {
  usePlane.setState(({ pulls }) => ({ pulls: pulls + 1, project: null }))
}

/** Tells something at the edge of the screen. It goes by itself, unless it `stays` until somebody looks. */
export function tell(news: PassingNews): void {
  usePlane.setState({ passing: news })
  if (!news.stays) {
    setTimeout(() => stopTelling(news.key), PASSES_MS)
  }
}

export function stopTelling(key: string): void {
  usePlane.setState((state) => (state.passing?.key === key ? { passing: null } : state))
}

export function follow(work: Pick<FollowedWork, 'id' | 'name' | 'title'>): void {
  usePlane.setState(({ followed }) => ({
    followed: [
      ...followed.filter(({ id }) => id !== work.id),
      { ...work, step: 'works', asks: '', seen: null }
    ]
  }))
}

const stepOf = ({ reviewable, question, state }: WorkView): Step =>
  reviewable ? 'ready' : question || state === 'needs_human' ? 'asks' : 'works'

/** Keeps where the agents are. Finished work needs no more following. */
export function keepStep(work: WorkView): void {
  const ended = work.state === 'done' || work.state === 'withdrawn'
  usePlane.setState(({ followed }) => ({
    followed: ended
      ? followed.filter(({ id }) => id !== work.id)
      : followed.map((one) => {
          const step = stepOf(work)
          return one.id === work.id
            ? {
                ...one,
                step,
                asks: work.question?.text || work.sentence,
                seen: one.seen === step ? step : null
              }
            : one
        })
  }))
}

export function markSeen(ids: readonly string[]): void {
  usePlane.setState(({ followed }) => ({
    followed: followed.map((one) => (ids.includes(one.id) ? { ...one, seen: one.step } : one))
  }))
}

/** What waits for the person among the followed work: a question first, then what is ready. */
export function waitingOf(followed: readonly FollowedWork[]): readonly FollowedWork[] {
  const unseen = followed.filter(({ step, seen }) => step !== seen)
  const asks = unseen.filter(({ step }) => step === 'asks')
  return asks.length > 0 ? asks.slice(0, 1) : unseen.filter(({ step }) => step === 'ready')
}
