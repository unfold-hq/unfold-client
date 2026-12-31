import { create } from 'zustand'
import type { FolderChanges, PageSpot } from '#shared/unfold/pointing'
import type { HelperNow } from './ask-helper'

export type PointedStep =
  /** Another change in the folder goes first. */
  | 'queued'
  /** On its way to an agent, which may still be busy. */
  | 'waiting'
  | 'busy'
  /** Its agent asks the person something. */
  | 'asks'
  | 'done'
  /** The agent is done and no file is different. */
  | 'nothing'
  | 'failed'

/** Something the person pointed at in a page, with what they want different. */
export type PointedChange = {
  id: string
  worktreeId: string
  words: string
  spot: PageSpot | null
  /** Where the page stood, without what may be private in it. */
  address: string
  step: PointedStep
  /** Null while no agent has it. */
  helper: HelperNow | null
  /** Null while it isn't done, and for a folder that can't be compared. */
  changes: FolderChanges | null
  /** The last the agent said about it. */
  said: string
  problem: string
  undoing: boolean
  /** Later changes touch the same lines, so it can't be taken out by itself. */
  tangled: boolean
  /** The note at the element goes by itself, or when the person closes it. */
  noted: boolean
}

/** An agent trying out what was changed. */
export type Trial = { step: PointedStep; helper: HelperNow | null; said: string }

type Pointed = {
  changes: readonly PointedChange[]
  trials: Readonly<Record<string, Trial | undefined>>
}

export const usePointed = create<Pointed>(() => ({ changes: [], trials: {} }))

export const keepTrial = (worktreeId: string, trial: Trial | undefined): void =>
  usePointed.setState(({ trials }) => ({ trials: { ...trials, [worktreeId]: trial } }))

export const pointedChange = (id: string): PointedChange | undefined =>
  usePointed.getState().changes.find((one) => one.id === id)

export const addPointed = (change: PointedChange): void =>
  usePointed.setState(({ changes }) => ({ changes: [...changes, change] }))

export const keepPointed = (id: string, next: Partial<PointedChange>): void =>
  usePointed.setState(({ changes }) => ({
    changes: changes.map((one) => (one.id === id ? { ...one, ...next } : one))
  }))

export const dropPointed = (id: string): void =>
  usePointed.setState(({ changes }) => ({ changes: changes.filter((one) => one.id !== id) }))

export const isUnderWay = ({ step }: { step: PointedStep }): boolean =>
  step === 'queued' || step === 'waiting' || step === 'busy' || step === 'asks'

/** Something is being changed, undone or tried out in the folder. */
export function isFolderTaken(worktreeId: string): boolean {
  const { changes, trials } = usePointed.getState()
  const trial = trials[worktreeId]
  return (
    (trial !== undefined && isUnderWay(trial)) ||
    changes.some((one) => one.worktreeId === worktreeId && (one.undoing || isUnderWay(one)))
  )
}

/** The files stay as they are; only the list is empty. */
export const keepAllOf = (worktreeId: string): void =>
  usePointed.setState(({ changes, trials }) => ({
    changes: changes.filter((one) => one.worktreeId !== worktreeId || isUnderWay(one)),
    trials: { ...trials, [worktreeId]: undefined }
  }))

export const usePointedIn = (worktreeId: string | null): number =>
  usePointed(({ changes }) => changes.filter((one) => one.worktreeId === worktreeId).length)
