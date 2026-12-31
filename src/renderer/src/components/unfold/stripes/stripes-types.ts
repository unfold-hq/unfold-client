import type { AgentSessionRewindCheckpointAvailability } from '#shared/agent-session/lifecycle/rewind/agent-session-rewind'
import type { KeptSteps } from '#shared/unfold/project-view-settings'

/** The steps folded away on screen. Nothing on disk or in the chat has changed yet. */
export type Fold = {
  /** The user's message that opens the first folded step. */
  firstId: string
  /** When that message was sent, where that is known. */
  at: number | null
  steps: number
}

export type Stripes = {
  /** Why the chat can't go back right now. */
  heldBack: string | null
  /** Whether everything from this message on can be folded away. */
  reaches: (messageId: string) => boolean
  fold: Fold | null
  foldTo: (fold: Fold | null) => void
  goingBack: boolean
  /** Makes the fold real: the chat and the files go back, and the folded steps are kept. */
  goBackNow: () => void
  /** Whether the files can go back to how they stood before this message. */
  checkFiles?: (messageId: string) => Promise<AgentSessionRewindCheckpointAvailability>
  kept: readonly KeptSteps[]
  openKept: (steps: KeptSteps) => void
}
