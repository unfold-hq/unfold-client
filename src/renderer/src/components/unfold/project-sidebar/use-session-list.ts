import { useLayoutEffect, useRef } from 'react'
import type { desktopAction } from '../desktop-measurements'
export function useSessionScroll(projectKey: string, scrollPositions: Map<string, number>) {
  const listRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const viewport = listRef.current?.parentElement
    if (!viewport) {
      return
    }
    viewport.scrollTop = scrollPositions.get(projectKey) ?? 0
    return () => {
      scrollPositions.set(projectKey, viewport.scrollTop)
    }
  }, [projectKey, scrollPositions])

  return listRef
}
export function useSessionSwitch(frontKey: string | undefined) {
  const switching = useRef<{ key: string; finish: ReturnType<typeof desktopAction> } | null>(null)
  useLayoutEffect(() => {
    if (switching.current?.key === frontKey && switching.current) {
      switching.current.finish()
      switching.current = null
    }
  }, [frontKey])
  useLayoutEffect(() => () => switching.current?.finish('cancelled'), [])

  return switching
}
