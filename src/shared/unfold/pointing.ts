import type { BrowserGrabRect } from '../browser/element-grab/browser-grab-types'

/** An element of a page, so that it is found again after the page changed: the nth that fits the selector. */
export type PageSpot = { browserPageId: string; selector: string; index: number }

/** Where the element stands in what the page shows now. */
export type SpotPlace = BrowserGrabRect & { viewportWidth: number }

/** How the page shows an element: work is being done on it, it was just changed, or nothing. */
export type SpotLook = 'busy' | 'changed' | 'none'

/** `state` is different once the element looks or reads different. */
export type SeenSpot = { index: number; state: string }

export type FolderFile = {
  path: string
  /** Null for a file without lines, such as a picture. */
  added: number | null
  removed: number | null
}

/** What changed in a folder between two moments. Both names stay good for undoing exactly this. */
export type FolderChanges = { before: string; after: string; files: readonly FolderFile[] }

export type UndoneChanges =
  | { ok: true }
  /** Without a message, something else changed the same lines since. */
  | { ok: false; message: string }

export type PointingApi = {
  /** Finds the element, nearest to where it was pressed unless its index is known, and draws the look on it. */
  markSpot: (
    args: Omit<PageSpot, 'index'> & {
      at: { index: number } | { near: { x: number; y: number } }
      look: SpotLook
    }
  ) => Promise<SeenSpot | null>
  /** Answers once the element stands somewhere else than `from`, and otherwise after a while. */
  followSpot: (args: PageSpot & { from: SpotPlace | null }) => Promise<SpotPlace | null>
  /** Lights the element up as it is now. A page from this computer that still shows `was` is loaded again first. */
  showChange: (args: PageSpot & { was: string }) => Promise<SeenSpot | null>
  /** Names the folder as it stands. Null for a folder that Git does not follow. */
  nameFolder: (args: { worktreePath: string }) => Promise<string | null>
  readChanges: (args: { worktreePath: string; before: string }) => Promise<FolderChanges>
  undoChanges: (args: {
    worktreePath: string
    before: string
    after: string
  }) => Promise<UndoneChanges>
}
