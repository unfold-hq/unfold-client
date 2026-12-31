import { create } from 'zustand'
import { useShallow } from '@/store/shallow'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'

/** What the person wants different, at one place of the change or, without a `path`, of all of it. */
export type Remark = { id: string; stop: string; path: string; line: number; text: string }

export type Walk = {
  /** The commit walked through. Another one starts the walk again. */
  commit: string
  /** Whether one place fills the view, or the whole change stands there. */
  near: boolean
  at: number
  seen: readonly string[]
  remarks: readonly Remark[]
  draft: string
  /** The line the person's words are about. Empty for the whole place. */
  line: string
  /** The person looks at the talk instead. */
  talk: boolean
}

const FRESH: Walk = {
  commit: '',
  near: false,
  at: 0,
  seen: [],
  remarks: [],
  draft: '',
  line: '',
  talk: false
}

const useWalks = create<{ byId: Readonly<Record<string, Walk>> }>(() => ({ byId: {} }))

export const walkOf = (id: string): Walk => useWalks.getState().byId[id] ?? FRESH

export function useWalk(id: string): Walk {
  return useWalks(({ byId }) => byId[id] ?? FRESH)
}

export function useWalksOf(ids: readonly string[]): readonly Walk[] {
  return useWalks(useShallow(({ byId }) => ids.map((id) => byId[id] ?? FRESH)))
}

export const keepWalk = (id: string, walk: Partial<Walk>): void =>
  useWalks.setState(({ byId }) => ({
    byId: { ...byId, [id]: { ...(byId[id] ?? FRESH), ...walk } }
  }))

/** Starts over when the change got another commit; what the person wrote about it stays. */
export function walkCommit(id: string, commit: string): void {
  if (commit && walkOf(id).commit !== commit) {
    const { remarks, draft, talk } = walkOf(id)
    keepWalk(id, { ...FRESH, commit, remarks, draft, talk })
  }
}

/** Halts at a place, which counts as seen from then on. */
export function haltAt(id: string, at: number, stop: string): void {
  const { seen } = walkOf(id)
  keepWalk(id, { near: true, at, line: '', seen: seen.includes(stop) ? seen : [...seen, stop] })
}

export function addRemark(id: string, remark: Omit<Remark, 'id'>): void {
  keepWalk(id, {
    draft: '',
    line: '',
    remarks: [...walkOf(id).remarks, { ...remark, id: createNonSecureContextUuid() }]
  })
}

export const dropRemark = (id: string, remark: string): void =>
  keepWalk(id, { remarks: walkOf(id).remarks.filter((other) => other.id !== remark) })

/** The remarks as one message to the agents, each with its place in front. */
export const remarksAsWords = (remarks: readonly Remark[]): string =>
  remarks.map(({ path, line, text }) => (path ? `${path}:${line}: ${text}` : text)).join('\n\n')
