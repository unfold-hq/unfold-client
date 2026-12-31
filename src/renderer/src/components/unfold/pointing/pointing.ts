import { create } from 'zustand'

/** The page that waits for a press on one of its elements. One at a time, as there is one pointer. */
const usePointing = create<{ pageId: string }>(() => ({ pageId: '' }))

export const useIsPointing = (pageId: string): boolean =>
  usePointing((now) => now.pageId === pageId)

export const startPointing = (pageId: string): void => usePointing.setState({ pageId })

export const stopPointing = (pageId: string): void =>
  usePointing.setState((now) => (now.pageId === pageId ? { pageId: '' } : now))
