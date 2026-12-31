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

function combined(state: PanelState): PanelState {
  if (!state.spaces?.length) {
    return state
  }
  const servers = [state, ...state.spaces]
  const ready = servers.filter(({ connection }) => connection.phase === 'ready')
  const boards = ready.flatMap(({ board }) => (board ? [board] : []))
  const total = (key: 'needs' | 'review' | 'running') =>
    boards.reduce((sum, board) => sum + board[key], 0)
  return {
    ...state,
    connection: ready[0]?.connection ?? state.connection,
    projects: ready.flatMap(({ projects, connection }) =>
      projects.map((project) => ({ ...project, server: connection.server }))
    ),
    board: boards.length
      ? {
          groups: boards.flatMap((board) => board.groups),
          needs: total('needs'),
          review: total('review'),
          running: total('running'),
          here: null
        }
      : null
  }
}

export const useProjectRevision = (): string =>
  useUnfoldNow(
    ({ state }) =>
      JSON.stringify(state?.projects.map(({ id, name, server }) => [id, name, server])) ?? ''
  )

function hear(push: UnfoldPush): void {
  if (push.event === 'state') {
    useUnfoldNow.setState({ state: combined(push.payload), problem: '' })
  } else if (push.event === 'project') {
    for (const listener of projectListeners) {
      listener(push.payload)
    }
  }
}

export async function readUnfold(): Promise<void> {
  try {
    useUnfoldNow.setState({ state: combined(await askUnfold('state')), problem: '' })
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
