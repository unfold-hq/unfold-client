import { useLayoutEffect, useRef } from 'react'
import { desktopAction } from '../desktop-measurements'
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
export function useSessionSwitch(frontKey: string | undefined, server?: string) {
  const switching = useRef<{ key: string; finish: ReturnType<typeof desktopAction> } | null>(null)
  useLayoutEffect(() => {
    if (switching.current?.key === frontKey && switching.current) {
      switching.current.finish()
      switching.current = null
    }
  }, [frontKey])
  useLayoutEffect(() => () => switching.current?.finish('cancelled'), [])

  return (key: string) => {
    switching.current?.finish('cancelled')
    const finish = desktopAction('session', server)
    if (key === frontKey) {
      finish()
      switching.current = null
    } else {
      switching.current = { key, finish }
    }
  }
}
