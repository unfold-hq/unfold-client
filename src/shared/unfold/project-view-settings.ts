import type { AgentType } from '#shared/agent-status/contracts/agent-status-types'
import type { GlobalSettings } from '../settings/global-settings-types'
import { showsThreadListOnly } from '../settings/unified-sidebar-view'
import type { PlaneSpot } from './plane'
import type { Talks } from './talk'
import type { TicketSheets } from './ticket-sheet'

export type ProjectFolder = { id: string; name: string; parentId?: string; folded?: boolean }

/** The user's own folders of one project, and the folder each session was put in, by session key. */
export type ProjectFolders = {
  folders: readonly ProjectFolder[]
  placed: Readonly<Record<string, string>>
}

/** A tracker's ticket that a session works on, as Unfold names it. */
export type SessionTicket = {
  sourceId: string
  taskId: string
  title: string
  identifier?: string
  url?: string
  /** The Work Item Unfold keeps for the person who took the ticket. */
  workItemId?: string
  /** The agents have it now, with this branch of the session. */
  handedOver?: HandedOver
}

export type HandedOver = {
  at: number
  /** The chat it left, to open that again. */
  sessionId: string
  workspaceId: string
  agent: AgentType
  /** Empty when no files went along. */
  branch: string
  /** What the folder stood on before this work got a branch of its own. */
  cameFrom?: string
}

/** By session key, or by workspace id where every session there works on it. */
export type SessionTickets = Readonly<Record<string, SessionTicket>>

/** What was folded away when the user went on from an earlier moment of a session. */
export type KeptSteps = {
  id: string
  /** The copy of the session that still holds them. */
  sessionId: string
  steps: number
  at: number
  /** The files as they stood are kept with that copy, under `id`. */
  files?: boolean
}

export type ProjectViewSettings = {
  /** Unset until this build first loads a profile, which turns it on once. */
  projectView?: boolean
  /** The project of Unfold that a project is, by heading key, where the user had to say it. */
  unfoldProjects?: Readonly<Record<string, string>>
  /** By id in Unfold: false for a project taken off the list, true for one put on it. */
  unfoldListed?: Readonly<Record<string, boolean>>
  /** The list that a thought on the side becomes a ticket in, by the project's id in Unfold. */
  asideLists?: Readonly<Record<string, string>>
  /** By project heading key. */
  projectFolders?: Readonly<Record<string, ProjectFolders>>
  sessionTickets?: SessionTickets
  /** What a session comes to as a ticket, until it has one. */
  ticketSheets?: TicketSheets
  /** What the user said about a project and did not send yet. */
  unfoldTalks?: Talks
  /** By the session that went on, oldest first. */
  keptSteps?: Readonly<Record<string, readonly KeptSteps[]>>
  /** The user took the plane away from the edge of the screen. */
  planeHidden?: boolean
  planeSpot?: PlaneSpot
}

export function showsProjectView(
  settings: Pick<
    GlobalSettings,
    'projectView' | 'experimentalUnifiedSidebar' | 'unifiedSidebarView'
  > | null
): boolean {
  return settings?.projectView === true && showsThreadListOnly(settings)
}

/** The project view lists sessions without workspace cards, so turning it on sets that too. */
export function projectViewUpdate(
  on: boolean,
  settings: Pick<GlobalSettings, 'unifiedSidebarView'>
): Partial<GlobalSettings> {
  return on
    ? {
        projectView: true,
        experimentalUnifiedSidebar: true,
        unifiedSidebarView: { ...settings.unifiedSidebarView, workspaces: false }
      }
    : { projectView: false }
}
