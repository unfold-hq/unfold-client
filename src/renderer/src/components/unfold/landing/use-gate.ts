import { useEffect, useState } from 'react'
import { installWindowVisibilityTimeoutPoller } from '@/lib/window-activity/window-visibility-timeout-poller'
import { canLandAt, readGate, type Approved, type Gate } from './gate'

const LOOK_AGAIN_MS = 30_000

/** How a pull request stands, read again now and then while it is in view. */
export function useGate(work: Approved | null): Gate | undefined {
  const [read, setRead] = useState<{ key: string; gate: Gate } | null>(null)
  const key = work && canLandAt(work.url) ? JSON.stringify(work) : ''
  useEffect(() => {
    if (!key) {
      return undefined
    }
    const asked: Approved = JSON.parse(key)
    return installWindowVisibilityTimeoutPoller({
      run: async () => {
        const gate = await readGate(asked).catch(() => null)
        if (gate) {
          setRead({ key, gate })
        }
      },
      getDelayMs: () => LOOK_AGAIN_MS
    })
  }, [key])
  return read?.key === key ? read.gate : undefined
}
