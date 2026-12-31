/** The plane that waits at the edge of the screen while the app is not in front. */

export type PlanePoint = { x: number; y: number }

/** The side of a screen it waits at, and how far down that side, from 0 to 1. */
export type PlaneSpot = { side: 'left' | 'right'; down: number; display: number }

type Named = { id: string; name: string }

export type PlaneNews = {
  key: string
  title: string
  text: string
  /** It waits for the person until they look. Other news goes by itself. */
  stays: boolean
}

/** Where what somebody points at goes. */
export type PlaneTarget = {
  project: string
  projects: readonly Named[]
  list: string
  /** Null while they are read. */
  lists: readonly Named[] | null
  /** Agents can start. */
  canStart: boolean
  /** What agents may spend, or why there is no ticket or no agent to be had. */
  note: string
}

/** Its pages know nothing of Unfold or the person's language, so they get their words too. */
export type PlaneWords = Record<
  | 'pull'
  | 'ask'
  | 'hint'
  | 'project'
  | 'list'
  | 'start'
  | 'onlyTicket'
  | 'neverMind'
  | 'goesAlong'
  | 'leaveOut'
  | 'staysOut'
  | 'putBack'
  | 'blocked'
  | 'allow'
  | 'pictureOf',
  string
>

export type PlanePresentation = {
  dark: boolean
  language: string
  spot: PlaneSpot | null
  news: PlaneNews | null
  target: PlaneTarget
  words: PlaneWords
}

/** A piece of the screen as it was, with the place that was pointed at, from 0 to 1 across and down. */
export type PlanePicture = { url: string; width: number; height: number; at: PlanePoint | null }
export type PlaneShot = {
  picture: PlanePicture | null
  /** The system does not let the app look at the screen. */
  blocked: boolean
}

/** `picture` is a JPEG in base64. */
export type PlaneSaid = { words: string; picture: string | null; start: boolean }

export type PlaneAction =
  | { kind: 'pulled' }
  | { kind: 'project'; id: string }
  | { kind: 'list'; id: string }
  /** `card` is where it was said, to settle it with. */
  | { kind: 'said'; card: number; said: PlaneSaid }
  | { kind: 'look'; key: string }
  | { kind: 'moved'; spot: PlaneSpot }
  | { kind: 'hide' }

/** What the app's own window has of the plane. */
export type PlaneApi = {
  isSupported: () => Promise<boolean>
  /** Null takes it away. */
  present: (presentation: PlanePresentation | null) => Promise<void>
  onAction: (listener: (action: PlaneAction) => void) => () => void
  /** What was said became a ticket, or it did not and its card comes back with the reason. */
  settle: (card: number, problem: string) => Promise<void>
  /** Brings the app to the front. */
  comeForward: () => Promise<void>
}

export type PlaneRole = 'dock' | 'news' | 'sky' | 'card'
export type PlaneFlight = { from: PlanePoint; to: PlanePoint }

/** What the plane's own pages have. */
export type PlaneHost = {
  getPresentation: () => Promise<PlanePresentation | null>
  onPresentation: (listener: (presentation: PlanePresentation) => void) => () => void
  /** The dock comes into view again. */
  onArrive: (listener: () => void) => () => void
  /** News unfolds from the dock, or folds back into it. */
  onUnfold: (listener: (open: boolean) => void) => () => void
  /** The plane is on its rope, or still flying back to its dock. */
  onAway: (listener: (away: boolean) => void) => () => void
  pull: () => Promise<void>
  /** The pointer went on while it is pulled. */
  drag: () => Promise<void>
  letGo: () => Promise<void>
  /** Pressed without pulling. */
  press: () => Promise<void>
  openMenu: () => Promise<void>
  look: (key: string) => Promise<void>
  /** The rope from the dock to the pointer, null once it is let go. */
  onRope: (listener: (rope: PlaneFlight | null) => void) => () => void
  onFly: (listener: (flight: PlaneFlight) => void) => () => void
  landed: () => Promise<void>
  getShot: () => Promise<PlaneShot>
  onProblem: (listener: (problem: string) => void) => () => void
  fit: (height: number) => Promise<void>
  choose: (what: 'project' | 'list', id: string) => Promise<void>
  /** `from` is where the plane leaves the card. */
  say: (said: PlaneSaid, from: PlanePoint) => Promise<void>
  allowPictures: () => Promise<void>
  neverMind: () => Promise<void>
}

export const PLANE_DOCK = { width: 60, height: 56, newsWidth: 332 } as const
/** Room around the card for its shadow, where the window is see-through. */
export const PLANE_CARD = { width: 400, room: 24 } as const
