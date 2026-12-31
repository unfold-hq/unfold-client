import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

type Waiting = { look: () => void; leave: () => void }

/** Resolves on the first render after which `holds` is true, and rejects when the view goes away before that. */
export function useUntil(): (holds: () => boolean) => Promise<void> {
  const waiting = useRef(new Set<Waiting>())
  useLayoutEffect(() => {
    waiting.current.forEach(({ look }) => look())
  })
  useEffect(() => {
    const all = waiting.current
    return () => {
      all.forEach(({ leave }) => leave())
      all.clear()
    }
  }, [])
  return useCallback(
    (holds) =>
      new Promise((resolve, reject) => {
        const one: Waiting = {
          look: () => {
            if (holds()) {
              waiting.current.delete(one)
              resolve()
            }
          },
          leave: () => reject(new Error('The chat closed while it was going back'))
        }
        waiting.current.add(one)
        one.look()
      }),
    []
  )
}
