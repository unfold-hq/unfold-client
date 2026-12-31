import { useEffect } from 'react'
import { create } from 'zustand'
import { errorMessage } from '#shared/errors/error-message'
import type { UnfoldPush } from '#shared/unfold/unfold-bridge'
import type { PanelState, ProjectView } from '#shared/unfold/unfold-contract'
import { askUnfold } from './unfold-client'

type UnfoldNow = {
  /** Null until the plugin first answered. */
  state: PanelState | null
  /** Set while the plugin itself cannot be asked. */
  problem: string
}

export const useUnfoldNow = create<UnfoldNow>(() => ({ state: null, problem: '' }))

const projectListeners = new Set<(project: ProjectView) => void>()
let users = 0
let stop: (() => void) | undefined

function hear(push: UnfoldPush): void {
  if (push.event === 'state') {
    useUnfoldNow.setState({ state: push.payload, problem: '' })
  } else if (push.event === 'project') {
    for (const listener of projectListeners) {
      listener(push.payload)
    }
  }
}

export async function readUnfold(): Promise<void> {
  try {
    useUnfoldNow.setState({ state: await askUnfold('state'), problem: '' })
  } catch (error) {
    useUnfoldNow.setState({
      problem: errorMessage(error)
    })
  }
}

function follow(): () => void {
  users += 1
  if (users === 1) {
    stop = window.api.unfold?.listen(hear)
    void readUnfold()
  }
  return () => {
    users -= 1
    if (users === 0) {
      stop?.()
      stop = undefined
    }
  }
}

/** Follows Unfold for as long as one screen shows something of it. */
export function useUnfoldFollowed(followed = true): void {
  useEffect(() => (followed ? follow() : undefined), [followed])
}

export function onUnfoldProject(listener: (project: ProjectView) => void): () => void {
  projectListeners.add(listener)
  return () => projectListeners.delete(listener)
}

/** Changes whenever the work Unfold knows about does, so what is on screen can be read again. */
export const useWorkRevision = (): string =>
  useUnfoldNow(({ state }) =>
    JSON.stringify(
      state?.board?.groups.map(({ key, rows }) => [
        key,
        rows.map(({ id, chip, at }) => [id, chip, at])
      ])
    )
  )
