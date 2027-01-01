import type { TransferRequest, TransferResult } from './transfer'
import type { LeadRequest, LeadResult } from './project-consultation'
import type { AgentSessionRewindPartlyRestored } from '../agent-session/lifecycle/rewind/agent-session-rewind'
import type { AgentSessionRewindReason } from '../agent-session/lifecycle/rewind/agent-session-rewind-reasons'
import type { PlaneApi } from './plane'
import type { PointingApi } from './pointing'
import type { CutTalk, CutTalkArgs } from './talk'
import type { WriteTicketArgs, WrittenTicket } from './ticket-sheet'
import type { PanelEvents, Requests } from './unfold-contract'

/** Unfold's plugin goes with the app and signs in to Unfold; the app's own screens ask it too. */
export const UNFOLD_PLUGIN_KEY = 'unfold-hq.unfold'
/** main → renderer: what the plugin told its open panels. */
export const UNFOLD_PUSH_CHANNEL = 'unfold:push'

export type UnfoldRequestName = keyof Requests
export type UnfoldInput<K extends UnfoldRequestName> = Requests[K] extends { input: infer Input }
  ? Input
  : undefined
export type UnfoldOutput<K extends UnfoldRequestName> = Requests[K]['output']

export type UnfoldPush = {
  [K in keyof PanelEvents]: { event: K; payload: PanelEvents[K] }
}[keyof PanelEvents]

export type UnfoldAnswer =
  | { ok: true; output: unknown }
  | { ok: false; code: string; message: string }

/** Names the files as they stood at one moment, kept with a session on this computer. */
export type KeptFiles = { sessionId: string; keepId: string }

export type BroughtBack =
  | { ok: true }
  | { ok: false; reason: AgentSessionRewindReason; left?: AgentSessionRewindPartlyRestored }

/** `commit` is the pull request's new commit. Without a `message` it became something else than what was looked at. */
export type CaughtUp = { ok: true; commit: string } | { ok: false; message: string }

export type UnfoldBridgeApi = PointingApi & {
  consultProject: (input: LeadRequest) => Promise<LeadResult>
  plane: PlaneApi
  request: (args: { name: string; input?: unknown }) => Promise<UnfoldAnswer>
  /** Hears what the plugin tells while at least one listener stands. */
  listen: (listener: (push: UnfoldPush) => void) => () => void
  transfer: (input: TransferRequest) => Promise<TransferResult>
  /** False when the folder can't be kept, such as one that Git does not follow. */
  keepFiles: (files: KeptFiles) => Promise<boolean>
  bringFilesBack: (files: KeptFiles) => Promise<BroughtBack>
  /** The chat's own agent puts the chat down as a ticket. */
  writeTicket: (args: WriteTicketArgs) => Promise<WrittenTicket>
  /** The user's own agent gives every new sentence its place among the pieces of work. */
  cutTalk: (args: CutTalkArgs) => Promise<CutTalk>
  /** Brings a pull request that was looked at up to date with the branch it goes into. */
  catchUp: (args: {
    repoPath: string
    repoId: string
    number: number
    commit: string
  }) => Promise<CaughtUp>
}
