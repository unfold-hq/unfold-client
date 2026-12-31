import type { BrowserGrabPayload } from '#shared/browser/element-grab/browser-grab-types'
import { errorMessage } from '#shared/errors/error-message'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type {
  FolderChanges,
  PageSpot,
  PointingApi,
  SeenSpot,
  SpotLook
} from '#shared/unfold/pointing'
import { detectLanguage } from '#shared/editor-language/editor-language-detect'
import { isUnfoldTab } from '#shared/unfold/unfold-tabs'
import { translate } from '@/i18n/i18n'
import { joinPath } from '@/lib/path'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { chatFolder } from '../ticket-sheet/goes-along'
import { askHelper } from './ask-helper'
import { wordsAboutElement, wordsToTry, wordsToUndo } from './change-words'
import { chosenHelper } from './helper-choice'
import {
  addPointed,
  dropPointed,
  keepPointed,
  isFolderTaken,
  keepTrial,
  pointedChange,
  usePointed,
  type PointedChange
} from './pointed-changes'

type Ask = {
  worktreeId: string
  words: string
  prompt: string
  spot: PageSpot | null
  address: string
  /** Empty for a new chat. */
  paneKey: string
}

function pointingApi(): PointingApi {
  const { unfold } = window.api
  if (!unfold) {
    throw new Error(
      translate('unfold.pointing.noBridge', 'Open the desktop app to change a page by pointing.')
    )
  }
  return unfold
}

/** One change at a time in a folder, so that each knows its own files. */
const lines = new Map<string, Promise<void>>()

function inLine(worktreeId: string, act: () => Promise<void>): Promise<void> {
  const mine = (lines.get(worktreeId) ?? Promise.resolve()).then(act)
  lines.set(worktreeId, mine)
  return mine
}

/** Empty for a folder on another computer, which can't be compared from here. */
function folderHere(worktreeId: string): string {
  const folder = chatFolder(worktreeId)
  return folder && folder.context.target.kind === 'local' && !folder.context.connectionId
    ? folder.workspace.path
    : ''
}

const nameFolder = async (worktreePath: string): Promise<string | null> =>
  worktreePath ? pointingApi().nameFolder({ worktreePath }) : null

/** Marked once more after the page loaded again, which wipes what was drawn on it. */
export const markBusy = (spot: PageSpot | null): void =>
  void markAs(spot, 'busy').catch(() => undefined)

const markAs = async (spot: PageSpot | null, look: SpotLook): Promise<SeenSpot | null> =>
  spot
    ? pointingApi().markSpot({
        browserPageId: spot.browserPageId,
        selector: spot.selector,
        at: { index: spot.index },
        look
      })
    : null

async function showInPage(
  spot: PageSpot | null,
  seen: SeenSpot | null,
  changed: boolean
): Promise<void> {
  if (!spot || !seen) {
    return
  }
  await (changed ? pointingApi().showChange({ ...spot, was: seen.state }) : markAs(spot, 'none'))
}

async function make(id: string, { worktreeId, prompt, spot, paneKey }: Ask): Promise<void> {
  if (!pointedChange(id)) {
    return
  }
  keepPointed(id, { step: 'waiting' })
  let seen: SeenSpot | null = null
  let changes: FolderChanges | null = null
  try {
    seen = await markAs(spot, 'busy')
    const worktreePath = folderHere(worktreeId)
    const before = await nameFolder(worktreePath)
    const said = await askHelper(worktreeId, paneKey || chosenHelper(worktreeId), prompt, {
      helper: (helper) => keepPointed(id, { helper, step: 'busy' }),
      asks: (asks) => {
        const step = pointedChange(id)?.step
        if (asks !== (step === 'asks')) {
          keepPointed(id, { step: asks ? 'asks' : 'busy' })
        }
      }
    })
    changes = before ? await pointingApi().readChanges({ worktreePath, before }) : null
    const step = changes?.files.length === 0 ? 'nothing' : 'done'
    await showInPage(spot, seen, step === 'done')
    keepPointed(id, { step, said, changes, noted: true })
  } catch (error) {
    keepPointed(id, { step: 'failed', problem: errorMessage(error), noted: true })
    await showInPage(spot, seen, false).catch(() => undefined)
  }
}

/** Beside the page, unless the person looks at something else there. */
function showList(): void {
  const { rightSidebarOpen, rightSidebarTab } = useAppStore.getState()
  if (rightSidebarOpen && isUnfoldTab(rightSidebarTab)) {
    appStoreActions.setRightSidebarTab('unfold-changes')
  }
}

function askFor(ask: Ask): void {
  const id = createNonSecureContextUuid()
  const { worktreeId, words, spot, address } = ask
  const change: PointedChange = {
    id,
    worktreeId,
    words,
    spot,
    address,
    step: isFolderTaken(worktreeId) ? 'queued' : 'waiting',
    helper: null,
    changes: null,
    said: '',
    problem: '',
    undoing: false,
    tangled: false,
    noted: true
  }
  addPointed(change)
  showList()
  void inLine(worktreeId, () => make(id, ask))
}

/** The pressed element, so that it is found again. Null once the page no longer has it. */
export async function spotOf(
  browserPageId: string,
  { target: { selector, rectViewport } }: BrowserGrabPayload
): Promise<PageSpot | null> {
  const seen = await window.api.unfold
    ?.markSpot({ browserPageId, selector, at: { near: rectViewport }, look: 'none' })
    .catch(() => null)
  return seen ? { browserPageId, selector, index: seen.index } : null
}

/** Has an agent change the element that was pressed, while the page stays as it is. */
export function changeElement({
  worktreeId,
  words,
  payload,
  spot,
  paneKey
}: {
  worktreeId: string
  words: string
  payload: BrowserGrabPayload
  spot: PageSpot | null
  paneKey: string
}): void {
  markBusy(spot)
  askFor({
    worktreeId,
    words,
    prompt: wordsAboutElement(words, payload),
    spot,
    address: payload.page.sanitizedUrl,
    paneKey
  })
}

/** Puts back what this one change made different, and nothing else. */
export function undoChange(id: string): void {
  const change = pointedChange(id)
  if (!change?.changes || change.undoing) {
    return
  }
  const { worktreeId, spot } = change
  const { before, after } = change.changes
  keepPointed(id, { undoing: true, problem: '' })
  void inLine(worktreeId, async () => {
    try {
      const seen = await markAs(spot, 'busy')
      const worktreePath = folderHere(worktreeId)
      const undone = await pointingApi().undoChanges({ worktreePath, before, after })
      await showInPage(spot, seen, undone.ok)
      if (undone.ok) {
        dropPointed(id)
      } else {
        keepPointed(id, { undoing: false, problem: undone.message, tangled: !undone.message })
      }
    } catch (error) {
      keepPointed(id, { undoing: false, problem: errorMessage(error) })
    }
  })
}

/** For a change that later ones build on: an agent takes it out and leaves those. */
export function askToUndo({
  id,
  worktreeId,
  words,
  spot,
  address,
  changes,
  helper
}: PointedChange): void {
  dropPointed(id)
  askFor({
    worktreeId,
    words: translate('unfold.pointing.undoWords', 'Undo: {{words}}', { words }),
    prompt: wordsToUndo(
      words,
      (changes?.files ?? []).map(({ path }) => path)
    ),
    spot,
    address,
    paneKey: helper?.paneKey ?? ''
  })
}

/** Has the agent use the page and tell what works. */
export function tryChanges(worktreeId: string): void {
  const asked = usePointed
    .getState()
    .changes.filter((one) => one.worktreeId === worktreeId && one.step === 'done')
  const last = asked.at(-1)
  if (!last) {
    return
  }
  keepTrial(worktreeId, {
    step: isFolderTaken(worktreeId) ? 'queued' : 'waiting',
    helper: null,
    said: ''
  })
  const keep = (next: Partial<ReturnType<typeof trialOf>>): void =>
    keepTrial(worktreeId, { ...trialOf(worktreeId), ...next })
  void inLine(worktreeId, async () => {
    keep({ step: 'waiting' })
    try {
      const said = await askHelper(
        worktreeId,
        last.helper?.paneKey ?? '',
        wordsToTry(
          last.address,
          asked.map(({ words }) => words)
        ),
        {
          helper: (helper) => keep({ helper, step: 'busy' }),
          asks: (asks) => {
            if (asks !== (trialOf(worktreeId).step === 'asks')) {
              keep({ step: asks ? 'asks' : 'busy' })
            }
          }
        }
      )
      keep({ step: 'done', said })
    } catch (error) {
      keep({ step: 'failed', said: errorMessage(error) })
    }
  })
}

const trialOf = (worktreeId: string) =>
  usePointed.getState().trials[worktreeId] ?? { step: 'waiting' as const, helper: null, said: '' }

/** Lights the changed element up in its page. */
export function pointOut({ spot, step }: PointedChange): void {
  if (step === 'done') {
    void markAs(spot, 'changed').catch(() => undefined)
  }
}

export function openChangedFile(worktreeId: string, path: string): void {
  const folder = folderHere(worktreeId)
  if (folder) {
    appStoreActions.openFile({
      filePath: joinPath(folder, path),
      relativePath: path,
      worktreeId,
      language: detectLanguage(path),
      mode: 'edit',
      runtimeEnvironmentId: null
    })
  }
}
