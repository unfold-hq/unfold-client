import { Suspense } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import type { PointingOverlayProps } from './PointingOverlay'
import { useIsPointing } from './pointing'
import { usePointed } from './pointed-changes'

const PointingOverlay = lazyWithRetry(() => import('./PointingOverlay'))

/** What pointing draws over a page, and nothing while the person neither points nor waits for a change there. */
export function PointingLayer(props: PointingOverlayProps): React.JSX.Element | null {
  const { browserPageId } = props
  const pointing = useIsPointing(browserPageId)
  const awaited = usePointed(({ changes }) =>
    changes.some(({ spot, noted }) => noted && spot?.browserPageId === browserPageId)
  )
  return pointing || awaited ? (
    <Suspense fallback={null}>
      <PointingOverlay {...props} />
    </Suspense>
  ) : null
}
