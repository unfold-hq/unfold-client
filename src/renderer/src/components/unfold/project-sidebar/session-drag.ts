import { useState, type DragEvent } from 'react'

export const SESSION_DRAG_TYPE = 'application/x-unfold-session'

type DraggedSession = { projectKey: string; sessionKeys: readonly string[] }

/** The session under the pointer, which a drop target may read before the browser gives up the data. */
let dragged: DraggedSession | null = null

export function useSessionDrag(projectKey: string, sessionKeys: readonly string[]) {
  const [dragging, setDragging] = useState(false)
  return {
    dragging,
    handlers: {
      draggable: true,
      onDragStart: (event: DragEvent<HTMLElement>): void => {
        dragged = { projectKey, sessionKeys }
        event.dataTransfer.setData(SESSION_DRAG_TYPE, JSON.stringify(dragged))
        event.dataTransfer.effectAllowed = 'move'
        setDragging(true)
      },
      onDragEnd: (): void => {
        dragged = null
        setDragging(false)
      }
    }
  }
}

/** Takes sessions of its own project only. */
export function useSessionDrop(
  projectKey: string,
  onDrop: (sessionKeys: readonly string[]) => void
) {
  const [over, setOver] = useState(false)
  const accepts = (event: DragEvent<HTMLElement>): boolean =>
    event.dataTransfer.types.includes(SESSION_DRAG_TYPE) && dragged?.projectKey === projectKey
  return {
    over,
    handlers: {
      onDragOver: (event: DragEvent<HTMLElement>): void => {
        if (accepts(event)) {
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = 'move'
          setOver(true)
        }
      },
      onDragLeave: (event: DragEvent<HTMLElement>): void => {
        const to = event.relatedTarget
        if (!(to instanceof Node) || !event.currentTarget.contains(to)) {
          setOver(false)
        }
      },
      onDrop: (event: DragEvent<HTMLElement>): void => {
        setOver(false)
        if (accepts(event) && dragged) {
          event.preventDefault()
          event.stopPropagation()
          onDrop(dragged.sessionKeys)
        }
      }
    }
  }
}
