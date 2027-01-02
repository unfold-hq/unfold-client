import type { ProjectFolders } from '#shared/unfold/project-view-settings'
import type { SidebarThread } from '../../sidebar/threads/thread-record'
import type {
  ThreadListHeader,
  ThreadListRow
} from '../../sidebar/threads/unified/unified-thread-rows'
import type { ThreadRecords } from '../../sidebar/threads/unified/thread-sort'

export type ThreadLine = Extract<ThreadListRow, { kind: 'thread' }>
type OtherLine = Exclude<ThreadListRow, ThreadListHeader | ThreadLine>

/** Threads that belong to no project stand under one heading of their own. */
export const NO_PROJECT = 'no-project'

/** The project of Unfold that a project of the app is. */
export type UnfoldProject = { id: string; name: string; server?: string }

export type SidebarProject = {
  key: string
  /** Null for the threads without a project, and for a project of Unfold without a folder here. */
  heading: ThreadListHeader | null
  unfold?: UnfoldProject
  /** The project group it sits in, named above the first of its projects. */
  group?: ThreadListHeader
  repoIds: ReadonlySet<string>
  threads: readonly ThreadLine[]
  others: readonly OtherLine[]
}

const WITHOUT_FOLDER = 'unfold:'

/** A project of Unfold stands in the list before its code is on this computer. */
export const withoutFolder = (
  unfold: UnfoldProject
): SidebarProject & { unfold: UnfoldProject } => ({
  key: `${WITHOUT_FOLDER}${unfold.id}`,
  heading: null,
  unfold,
  repoIds: new Set(),
  threads: [],
  others: []
})

export const lacksFolder = ({ heading, unfold }: SidebarProject): boolean =>
  heading === null && unfold !== undefined

/** The user knows a project by its name in Unfold; a folder that is not in there keeps its own. */
export const projectNameOf = ({ heading, unfold }: SidebarProject): string | undefined =>
  unfold?.name ?? heading?.label

function repoIdsOf(heading: ThreadListHeader, lines: readonly ThreadListRow[]): Set<string> {
  const ids = new Set<string>()
  if (heading.repo) {
    ids.add(heading.repo.id)
  }
  for (const repo of heading.hostRepos?.values() ?? []) {
    ids.add(repo.id)
  }
  for (const line of lines) {
    if (line.kind === 'thread') {
      ids.add(line.thread.worktree.repoId)
    } else if (line.kind === 'workspace') {
      ids.add(line.worktree.repoId)
    }
  }
  return ids
}

/** Reads the projects back from the list the app already arranges, so order, names and filters stay one.
 *  `left` are the sessions of projects that were removed from the app. */
export function sidebarProjects(rows: readonly ThreadListRow[]): {
  projects: SidebarProject[]
  left: ThreadLine[]
} {
  const projects: SidebarProject[] = []
  const left: ThreadLine[] = []
  let group: ThreadListHeader | undefined
  let heading: ThreadListHeader | null = null
  let lines: Exclude<ThreadListRow, ThreadListHeader>[] = []
  const close = (): void => {
    const drawn = lines.filter((line) => line.kind !== 'gap' && line.kind !== 'more')
    lines = []
    if (heading ? !heading.repo && drawn.length === 0 : drawn.length === 0) {
      return
    }
    if (heading && !heading.repo && !heading.projectGroup) {
      left.push(...drawn.filter((line) => line.kind === 'thread'))
      return
    }
    projects.push({
      key: heading?.key ?? NO_PROJECT,
      heading,
      group: heading?.repo ? group : undefined,
      repoIds: heading ? repoIdsOf(heading, drawn) : new Set(),
      threads: drawn.filter((line) => line.kind === 'thread'),
      others: drawn.filter((line) => line.kind !== 'thread')
    })
  }
  for (const row of rows) {
    if (row.kind !== 'header') {
      lines.push(row)
      continue
    }
    close()
    if (row.projectGroup) {
      group = row
    } else if (row.depth === 0) {
      group = undefined
    }
    heading = row
  }
  close()
  return { projects, left }
}

/** A session keeps its place through a restart by its saved key; its pane stands in until it has one. */
export function sessionKeysOf(thread: SidebarThread, records: ThreadRecords): readonly string[] {
  const saved = records.get(thread.paneKey)?.key ?? thread.saved?.key
  return saved && saved !== thread.paneKey ? [saved, thread.paneKey] : [thread.paneKey]
}

export type FolderedThreads = {
  byFolder: ReadonlyMap<string, readonly ThreadLine[]>
  loose: readonly ThreadLine[]
}

export function threadsByFolder(
  threads: readonly ThreadLine[],
  { folders, placed }: ProjectFolders,
  records: ThreadRecords
): FolderedThreads {
  const byFolder = new Map<string, ThreadLine[]>(folders.map(({ id }) => [id, []]))
  const loose: ThreadLine[] = []
  for (const line of threads) {
    const key = sessionKeysOf(line.thread, records).find((candidate) => placed[candidate])
    const folder = key === undefined ? undefined : byFolder.get(placed[key])
    ;(folder ?? loose).push(line)
  }
  return { byFolder, loose }
}

export function projectSessionTree(
  folders: ProjectFolders['folders'],
  { byFolder, loose }: FolderedThreads
) {
  const children = new Map<string | undefined, (typeof folders)[number][]>()
  const subtree = new Map<string, ThreadLine['thread'][]>()
  const order: string[] = []
  for (const folder of folders) {
    const siblings = children.get(folder.parentId) ?? []
    siblings.push(folder)
    children.set(folder.parentId, siblings)
  }
  function visit(id: string | undefined, visibleHere: boolean): ThreadLine['thread'][] {
    const all: ThreadLine['thread'][] = []
    for (const child of children.get(id) ?? []) {
      if (visibleHere) {
        order.push(child.id)
      }
      const group = visit(child.id, visibleHere && !child.folded)
      subtree.set(child.id, group)
      for (const thread of group) {
        all.push(thread)
      }
    }
    if (id !== undefined) {
      for (const line of byFolder.get(id) ?? []) {
        all.push(line.thread)
        if (visibleHere) {
          order.push(line.key)
        }
      }
    }
    return all
  }
  visit(undefined, true)
  return {
    children,
    subtree,
    order: [...order, '|', ...loose.map((line) => line.key)].join('\n')
  }
}
