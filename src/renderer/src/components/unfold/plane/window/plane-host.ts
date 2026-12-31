import { useEffect, useState } from 'react'
import type { PlaneHost, PlanePresentation } from '#shared/unfold/plane'

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Window merging needs an interface.
  interface Window {
    planeHost: PlaneHost
  }
}

export function usePresentation(): PlanePresentation | null {
  const [presentation, setPresentation] = useState<PlanePresentation | null>(null)
  useEffect(() => {
    let superseded = false
    const stop = window.planeHost.onPresentation((next) => {
      superseded = true
      setPresentation(next)
    })
    void window.planeHost.getPresentation().then((first) => {
      if (!superseded) {
        setPresentation(first)
      }
    })
    return () => {
      superseded = true
      stop()
    }
  }, [])
  const { dark, language } = presentation ?? {}
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark === true)
    document.documentElement.lang = language ?? 'en'
  }, [dark, language])
  return presentation
}

export const prefersStill = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The way the plane's nose points while it goes from one place to another. Drawn, it points up to the right. */
export const headingOf = (dx: number, dy: number): number =>
  (Math.atan2(dy, dx) * 180) / Math.PI + 45
