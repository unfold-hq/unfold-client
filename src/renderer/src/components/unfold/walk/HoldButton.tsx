import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

const HOLD_MS = 700
const ASKS_AGAIN_MS = 4_000
/** A double click is one press, not a second one. */
const SECOND_PRESS_AFTER_MS = 500

/**
 * A button for something that cannot be taken back: it takes holding it down for a moment. Whoever cannot
 * hold presses it twice, the second time after it asked.
 */
export function HoldButton({
  children,
  again,
  onHeld,
  prominent,
  disabled = false
}: {
  children: string
  /** What the button says after one short press. */
  again: string
  onHeld: () => void
  prominent: boolean
  disabled?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [state, setState] = useState<'rest' | 'held' | 'asks'>('rest')
  const timer = useRef(0)
  const held = useRef(false)
  const askedAt = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const after = (ms: number, act: () => void): void => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(act, ms)
  }
  const hold = (): void => {
    window.clearTimeout(timer.current)
    held.current = true
    setState('rest')
    onHeld()
  }
  const begin = (): void => {
    if (state === 'asks' && Date.now() - askedAt.current > SECOND_PRESS_AFTER_MS) {
      hold()
    } else if (state !== 'held') {
      held.current = false
      setState('held')
      after(HOLD_MS, hold)
    }
  }
  const end = (): void => {
    if (!held.current) {
      askedAt.current = Date.now()
      setState('asks')
      after(ASKS_AGAIN_MS, () => setState('rest'))
    }
  }
  return (
    <Button
      variant={prominent ? 'default' : 'outline'}
      size="sm"
      data-hold={state}
      disabled={disabled}
      title={t('unfold.walk.hold', 'Hold it down, or press it twice')}
      onPointerDown={({ button }) => {
        if (button === 0) {
          begin()
        }
      }}
      onPointerUp={() => {
        if (state === 'held') {
          end()
        }
      }}
      onPointerLeave={() => {
        if (state === 'held') {
          end()
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          event.stopPropagation()
          if (!event.repeat) {
            begin()
          }
        }
      }}
      onKeyUp={({ key }) => {
        if ((key === 'Enter' || key === ' ') && state === 'held') {
          end()
        }
      }}
      onClick={({ detail }) => {
        // A screen reader's press comes without a pointer or a key.
        if (detail === 0 && state !== 'held' && !held.current) {
          if (state === 'asks') {
            begin()
          } else {
            end()
          }
        }
      }}
    >
      <span aria-live="polite">{state === 'asks' ? again : children}</span>
    </Button>
  )
}
