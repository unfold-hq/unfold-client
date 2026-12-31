import { useEffect, useEffectEvent, useRef, type RefObject } from 'react'
import type { BrowserGrabPayload } from '#shared/browser/element-grab/browser-grab-types'
import {
  ipcBrowserGuestToolsTransport,
  type BrowserGuestToolsTransport
} from '@/components/browser-pane/annotate/browser-guest-tools-transport'
import { useGrabMode } from '@/components/browser-pane/annotate/grab/useGrabMode'
import { registerAnnotateKeyPage } from '@/components/browser-pane/annotate/palette/annotate-esc-ownership'
import { registerAnnotateEscapeInterceptor } from '@/components/browser-pane/annotate/palette/annotate-escape-interceptor'
import { stopPointing, useIsPointing } from './pointing'

/** An agent gets the element in words, so a press doesn't wait for a picture of it. */
const WITHOUT_PICTURE: BrowserGuestToolsTransport = {
  ...ipcBrowserGuestToolsTransport,
  captureSelectionScreenshot: () => Promise.resolve({ ok: false, reason: 'No picture asked' })
}

export type OtherTools = {
  /** Null while none of the app's own tools is on in this page. */
  activeTool: string | null
  exit: () => void
}

/** Pointing at a page, one press after the other, until the person stops. */
export function usePointer(
  browserPageId: string,
  containerRef: RefObject<HTMLElement | null>,
  { activeTool, exit }: OtherTools,
  ready: boolean
): {
  pointing: boolean
  /** What was pressed, until `next`. */
  pressed: BrowserGrabPayload | null
  problem: string
  next: () => void
} {
  const pointing = useIsPointing(browserPageId)
  const grab = useGrabMode(browserPageId, WITHOUT_PICTURE, false)
  const { state, cancelledByNavigation, payload, toggle, cancel, rearm } = grab
  const armed = useRef(false)

  const follow = useEffectEvent(() => {
    if (!pointing) {
      armed.current = false
      if (state !== 'idle') {
        cancel()
      }
      return
    }
    if (state !== 'idle') {
      armed.current = true
    } else if (armed.current && !cancelledByNavigation) {
      // The person pressed Escape, or another tool took the page.
      armed.current = false
      stopPointing(browserPageId)
    } else if (ready) {
      toggle()
    }
  })
  useEffect(() => {
    follow()
  }, [pointing, state, cancelledByNavigation, ready])

  // Escape stops it from anywhere in the app, not only while the page has the keyboard.
  useEffect(
    () =>
      pointing ? registerAnnotateKeyPage(browserPageId, () => containerRef.current) : undefined,
    [browserPageId, containerRef, pointing]
  )

  // Two pickers in one page would take each other's presses: the last one turned on stays.
  const wasPointing = useRef(false)
  const leaveOther = useEffectEvent(() => {
    if (pointing && activeTool !== null) {
      if (wasPointing.current) {
        stopPointing(browserPageId)
      } else {
        exit()
      }
    }
    wasPointing.current = pointing
  })
  useEffect(() => {
    leaveOther()
  }, [pointing, activeTool])

  const pressed = pointing && state === 'confirming' ? payload : null
  const open = pressed !== null
  useEffect(
    () =>
      open
        ? registerAnnotateEscapeInterceptor(browserPageId, () => {
            rearm()
            return true
          })
        : undefined,
    [browserPageId, open, rearm]
  )
  return {
    pointing,
    pressed,
    problem: pointing && state === 'error' ? (grab.error ?? '') : '',
    next: rearm
  }
}
