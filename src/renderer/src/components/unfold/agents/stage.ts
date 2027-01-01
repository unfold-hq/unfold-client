import { create } from 'zustand'

/** The person's own session, among the ids of the agents' work. */
export const OWN_CHAT = 'chat'
const LEAD = 'project-lead '
export const leadPaneOf = (project: string): string => LEAD + project
export const leadProjectOf = (id: string): string =>
  id.startsWith(LEAD) ? id.slice(LEAD.length) : ''
const LANDING = 'landing '
/** Where the finished work of a project goes in, as one more thing on the stage. */
export const landingPaneOf = (projectId: string): string => `${LANDING}${projectId}`
/** The project a landing on the stage is of. Empty for a talk. */
export const landingProjectOf = (id: string): string =>
  id.startsWith(LANDING) ? id.slice(LANDING.length) : ''
const TALK = 'talk '
/** Where somebody says everything they want in a project. */
export const talkPaneOf = (projectId: string): string => `${TALK}${projectId}`
/** The project that is talked about in a pane on the stage. Empty for anything else. */
export const talkedProjectOf = (id: string): string =>
  id.startsWith(TALK) ? id.slice(TALK.length) : ''
const MOST_BESIDE = 3

type Stage = {
  /** Whose talk is open: the first stands in the middle, the others beside it. Empty while only the own session is. */
  order: readonly string[]
  /** Counts what the person brought to the middle, so that it takes the keyboard. */
  brought: number
  /** What the own workbench measured in the middle, which a terminal keeps when it goes beside it. */
  ownSize: { width: number; height: number } | null
}

export const useStage = create<Stage>(() => ({ order: [], brought: 0, ownSize: null }))

type Rearrange = (change: () => void) => void
let rearrange: Rearrange = (change) => change()

/** Lets the stage move its panes itself while their order changes. */
export function moveStageWith(move: Rearrange): () => void {
  rearrange = move
  return () => {
    rearrange = (change) => change()
  }
}

/** Measures the own workbench while it stands in the middle. */
export function keepOwnSize(stage: HTMLElement | null): void {
  const { order } = useStage.getState()
  const pane = stage?.querySelector<HTMLElement>(`[data-stage-pane="${OWN_CHAT}"]`)
  if (pane && (order.length === 0 || order[0] === OWN_CHAT)) {
    useStage.setState({ ownSize: { width: pane.offsetWidth, height: pane.offsetHeight } })
  }
}

function arrange(order: readonly string[], brought: boolean): void {
  const before = useStage.getState()
  const next = order.every((id) => id === OWN_CHAT) ? [] : order
  if (next.join() === before.order.join()) {
    if (brought) {
      useStage.setState({ brought: before.brought + 1 })
    }
    return
  }
  rearrange(() => useStage.setState({ order: next, brought: before.brought + (brought ? 1 : 0) }))
}

const opened = (): readonly string[] => {
  const { order } = useStage.getState()
  return order.length === 0 ? [OWN_CHAT] : order
}

/** Makes room beside the middle: the agents that stand there longest leave first, the own session never does. */
function fitting(order: readonly string[]): readonly string[] {
  const [middle = OWN_CHAT, ...beside] = order
  const tooMany = beside.length - MOST_BESIDE
  const leaving = new Set(beside.filter((id) => id !== OWN_CHAT).slice(0, Math.max(0, tooMany)))
  return [middle, ...beside.filter((id) => !leaving.has(id))]
}

/** Brings a talk to the middle. What stood there takes its place, and goes on. */
export function bringToMiddle(id: string): void {
  const order = opened()
  const [middle = OWN_CHAT, ...beside] = order
  arrange(
    order.includes(id)
      ? order.map((other) => (other === id ? middle : other === middle ? id : other))
      : fitting([id, ...beside, middle]),
    true
  )
}

/** Keeps a talk in view beside the middle. */
export function keepBeside(id: string): void {
  const order = opened()
  if (!order.includes(id)) {
    arrange(fitting([...order, id]), false)
  }
}

export function putAway(id: string): void {
  const [middle, ...beside] = opened()
  arrange(
    id === middle
      ? [OWN_CHAT, ...beside.filter((other) => other !== OWN_CHAT)]
      : opened().filter((other) => other !== id),
    false
  )
}

/**
 * The person went to a session on the left, so that stands in the middle again. What had the middle
 * goes on beside it, or leaves when there is nothing to follow in it.
 */
export function bringOwnChatBack(follows: boolean): void {
  const [middle] = useStage.getState().order
  if (middle === undefined || middle === OWN_CHAT) {
    return
  }
  if (follows) {
    bringToMiddle(OWN_CHAT)
  } else {
    putAway(middle)
  }
}

const leftIn = new Map<string, readonly string[]>()

/** Every project has a stage of its own, and gets it back as it was left. */
export function goToStageOf(project: string, before: string | null): void {
  if (before !== null) {
    leftIn.set(before, useStage.getState().order)
  }
  const beside = (leftIn.get(project) ?? []).filter((id) => id !== OWN_CHAT)
  // At once: what moves in between would still be the other project's.
  useStage.setState({ order: beside.length > 0 ? [OWN_CHAT, ...beside] : [] })
}
