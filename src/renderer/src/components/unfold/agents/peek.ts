import { create } from 'zustand'
import { useStage } from './stage'

const APPEAR_MS = 220
const NEXT_ROW_MS = 90
const LEAVE_MS = 320
const FADE_MS = 200

type Peek = {
  /** The Work Item whose agent the person looks at, or null. It stays a moment while its card leaves. */
  id: string | null
  open: boolean
  /** The title its row has, until the agent's own words are read. */
  title: string
  /** Where its row stands in the window. */
  rowTop: number
}

export const usePeek = create<Peek>(() => ({
  id: null,
  open: false,
  title: '',
  rowTop: 0
}))

let soon: ReturnType<typeof setTimeout> | undefined
/** Somebody types or talks in the card, so passing a row does not take it away. */
let held = false

export function closePeek(): void {
  clearTimeout(soon)
  held = false
  usePeek.setState({ open: false })
  soon = setTimeout(() => usePeek.setState({ id: null }), FADE_MS)
}

export function holdPeek(hold: boolean): void {
  held = hold
}

export function stayInPeek(): void {
  clearTimeout(soon)
}

export function leavePeek(): void {
  clearTimeout(soon)
  if (!held) {
    soon = setTimeout(closePeek, LEAVE_MS)
  }
}

/** Shows an agent over the shoulder once the pointer rests on its row, and goes along to the next row faster. */
export function peekAt(row: HTMLElement, id: string, title: string): void {
  clearTimeout(soon)
  const { id: last, open } = usePeek.getState()
  const shown = open ? last : null
  if (held && shown !== id) {
    return
  }
  if (useStage.getState().order.includes(id)) {
    if (shown) {
      leavePeek()
    }
    return
  }
  soon = setTimeout(
    () => usePeek.setState({ id, open: true, title, rowTop: row.getBoundingClientRect().top }),
    shown ? NEXT_ROW_MS : APPEAR_MS
  )
}
