import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { createContext, useContext, useEffect, useEffectEvent } from 'react'

export const ActiveReviewContext = createContext(false)

export function useReviewRefresh(refresh: () => void, paused = false) {
  const active = useContext(ActiveReviewContext)
  const update = useEffectEvent(() => {
    if (!document.hidden && !paused) {
      refresh()
    }
  })
  useEffect(() => {
    if (!active) {
      return
    }
    return installWindowVisibilityInterval({
      run: () => update(),
      intervalMs: 60000,
      slowWhileUnfocused: true
    })
  }, [active])
}
