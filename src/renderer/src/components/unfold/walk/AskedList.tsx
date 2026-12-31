import { Check, Circle, TriangleAlert } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { AskedCondition } from '#shared/unfold/unfold-contract'

/** What the ticket asked, each with whether a browser that tried it saw it. A press shows the picture of it. */
export function AskedList({
  asked,
  picture,
  onPicture
}: {
  asked: readonly AskedCondition[]
  picture: string
  onPicture: (picture: string) => void
}): React.JSX.Element {
  return (
    <ul className="flex min-w-0 flex-col gap-0.5">
      {asked.map((one) => (
        <li key={one.text}>
          {one.picture ? (
            <button
              type="button"
              aria-pressed={one.picture === picture}
              onClick={() => onPicture(one.picture === picture ? '' : one.picture)}
              className="flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent"
            >
              <Condition one={one} />
            </button>
          ) : (
            <span className="flex min-w-0 items-start gap-2.5 px-2 py-1.5">
              <Condition one={one} />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function Condition({ one }: { one: AskedCondition }): React.JSX.Element {
  const t = useTranslate()
  const words = {
    shown: one.note || one.proof,
    not_shown: one.note || t('unfold.walk.notShown', 'It did not show when a browser tried it'),
    not_tried: t('unfold.walk.notTried', 'Not tried in a browser'),
    '': one.proof
  }[one.result]
  const Mark = one.result === 'shown' ? Check : one.result === 'not_shown' ? TriangleAlert : Circle
  return (
    <>
      <Mark
        aria-hidden="true"
        className={cn(
          'mt-0.5 size-4 shrink-0',
          one.result === 'shown'
            ? 'text-status-success'
            : one.result === 'not_shown'
              ? 'text-status-warning-foreground'
              : 'text-muted-foreground'
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm wrap-anywhere text-chat-foreground-strong">{one.text}</span>
        {words ? (
          <span className="block text-xs wrap-anywhere text-muted-foreground">{words}</span>
        ) : null}
      </span>
    </>
  )
}
