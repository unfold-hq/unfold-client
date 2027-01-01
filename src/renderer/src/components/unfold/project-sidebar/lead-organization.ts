import { leadStatus } from './lead-session-info'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { GuideEdit } from '#shared/unfold/project-consultation'
import type { ProjectFolders } from '#shared/unfold/project-view-settings'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import type { useTranslate } from '@/i18n/use-translate'
import { resolveAgentRowMenuTab } from '../../sidebar/workspace-actions/context-menu/agent-row-menu-target'
import { useUnifiedThreads } from '../../sidebar/threads/unified/unified-threads-store'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import { sessionKeysOf, type ThreadLine } from './project-rows'
import { ancestry, changeProjectFolders, NO_PROJECT_FOLDERS } from './project-folders'
import { extract } from './use-consultation'

type Translate = ReturnType<typeof useTranslate>
function target({ thread }: ThreadLine) {
  if (thread.saved) {
    return
  }
  const state = useAppStore.getState()
  const worktree = thread.worktree.id
  const id = resolveAgentRowMenuTab(state, worktree, thread)?.unifiedTabId
  return state.unifiedTabsByWorktree[worktree]?.find(
    (tab) => tab.id === id && tab.contentType === 'agent-session'
  )
}

function folderName(own: ProjectFolders, id?: string) {
  return ancestry(own.folders, id)
    .map((f) => f.name)
    .join(' / ')
}

export function projectSnapshot(
  project: string,
  chats: ThreadLine[],
  t: Translate,
  matches?: ReadonlyMap<string, { score: number; text: string }>
) {
  const { settings, activeOrcaProfileId } = useAppStore.getState()
  const own = settings?.projectFolders?.[project] ?? NO_PROJECT_FOLDERS
  const folders = own.folders
    .map((f) => folderName(own, f.id))
    .filter((name) => name.trim() && name.length <= 180)
    .slice(0, 80)
  const rows = chats
    .toSorted(
      (a, b) =>
        (matches?.get(b.key)?.score ?? 0) - (matches?.get(a.key)?.score ?? 0) ||
        b.thread.latestTimestamp - a.thread.latestTimestamp
    )
    .slice(0, 40)
    .map((line) => {
      const { thread } = line
      const keys = sessionKeysOf(thread, useUnifiedThreads.getState().records)
      const from = keys.map((key) => own.placed[key]).find(Boolean)
      const tab = target(line)
      const source = extract(line, t)
      const title = threadRowTitle(thread, undefined, t)
      const folder = folderName(own, from)
      const data = {
        title: source.title,
        text: matches?.get(line.key)?.text || source.text.slice(-800),
        folder: folder.slice(0, 180),
        state: leadStatus(line),
        canRename: !!tab && title.length <= 200
      }
      return { line, keys, from, tab, title, folder, data }
    })
  return {
    project,
    profile: activeOrcaProfileId,
    rows,
    folders: folders.filter((folder) => rows.some((row) => row.folder === folder)),
    own
  }
}
type Snapshot = ReturnType<typeof projectSnapshot>
export function proposedChanges(snapshot: Snapshot, edits: GuideEdit[]) {
  const created = new Map<string, string>()
  return edits.flatMap((edit) => {
    const row = snapshot.rows[edit.index]
    const title =
      edit.title && row.data.canRename && edit.title !== row.title ? edit.title : undefined
    const folder = edit.folder && edit.folder !== row.folder ? edit.folder : undefined
    if (!title && !folder) {
      return []
    }
    let to = row.from
    let fresh = false
    if (folder) {
      const matches = snapshot.own.folders.filter(
        (f) => folderName(snapshot.own, f.id).toLowerCase() === folder.toLowerCase()
      )
      if (matches.length > 1) {
        return []
      }
      fresh = !matches.length
      to = matches[0]?.id ?? created.get(folder.toLowerCase()) ?? createNonSecureContextUuid()
      if (fresh) {
        created.set(folder.toLowerCase(), to)
      }
    }
    return [{ row, title, folder, to, fresh }]
  })
}
export type Change = ReturnType<typeof proposedChanges>[number]

function sameChat(change: Change, chats: ThreadLine[], undo: boolean, t: Translate) {
  const { row, title } = change
  const line = chats.find((c) => c.key === row.line.key)
  if (
    !line ||
    line.thread.paneKey !== row.line.thread.paneKey ||
    line.thread.worktree.id !== row.line.thread.worktree.id
  ) {
    return false
  }
  const keys = sessionKeysOf(line.thread, useUnifiedThreads.getState().records)
  if (keys.length !== row.keys.length || keys.some((key, i) => row.keys[i] !== key)) {
    return false
  }
  if (!title) {
    return true
  }
  const tab = target(line)
  return (
    tab &&
    row.tab &&
    tab.id === row.tab.id &&
    tab.entityId === row.tab.entityId &&
    tab.executionHostId === row.tab.executionHostId &&
    threadRowTitle(line.thread, undefined, t) === (undo ? title : row.title)
  )
}

export function revisedFolders(own: ProjectFolders, changes: Change[], undo: boolean) {
  const placed = { ...own.placed }
  let folders = [...own.folders]
  const added = new Set<string>()
  for (const { row, to, folder, fresh } of changes) {
    if (!folder || !to) {
      continue
    }
    const current = row.keys.map((k) => placed[k]).find(Boolean)
    if (current !== (undo ? to : row.from) || folderName(own, row.from) !== row.folder) {
      throw new Error('Stale placement')
    }
    if (fresh && !undo) {
      if (
        own.folders.some(
          (f) => f.id === to || (!f.parentId && f.name.toLowerCase() === folder.toLowerCase())
        )
      ) {
        throw new Error('Folder already exists')
      }
      if (!added.has(to)) {
        folders.push({ name: folder, id: to })
      }
    } else if (folderName(own, to).toLowerCase() !== folder.toLowerCase()) {
      throw new Error('Stale folder')
    }
    if (fresh) {
      added.add(to)
    }
    for (const key of row.keys) {
      delete placed[key]
    }
    const destination = undo ? row.from : to
    if (destination) {
      placed[row.keys[0]] = destination
    }
  }
  if (undo) {
    folders = folders.filter(
      (f) =>
        !added.has(f.id) ||
        Object.values(placed).includes(f.id) ||
        folders.some((child) => child.parentId === f.id)
    )
  }
  return { placed, folders }
}

export async function organize(
  snapshot: Snapshot,
  changes: Change[],
  current: () => ThreadLine[],
  undo: boolean,
  t: Translate
) {
  const valid = () => useAppStore.getState().activeOrcaProfileId === snapshot.profile
  const check = () => valid() && changes.every((item) => sameChat(item, current(), undo, t))
  await changeProjectFolders(snapshot.project, (own) => {
    if (!check()) {
      throw new Error('Chats changed')
    }
    return changes.some((c) => c.folder) ? revisedFolders(own, changes, undo) : own
  })
  let skipped = false
  for (const item of changes) {
    if (!item.title || !item.row.tab) {
      continue
    }
    if (!valid() || !sameChat(item, current(), undo, t)) {
      skipped = true
      continue
    }
    appStoreActions.setTabCustomTitle(item.row.tab.id, undo ? item.row.title : item.title)
  }
  return skipped
}
