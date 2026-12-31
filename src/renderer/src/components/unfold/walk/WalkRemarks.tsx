import { X } from 'lucide-react'
import { NativeChatUserBubble } from '@/components/native-chat/messages/rows/NativeChatUserBubble'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Remark } from './walk-state'
import { nameOf } from './walk-stops'

/** What the person wants different so far. Nothing of it left yet. */
export function WalkRemarks({
  remarks,
  onDrop,
  onGo
}: {
  remarks: readonly Remark[]
  onDrop: (id: string) => void
  /** Goes to the place of a remark. Leave it out where the person stands there. */
  onGo?: (remark: Remark) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  return remarks.length === 0 ? null : (
    <ul className="scrollbar-sleek flex max-h-40 min-w-0 flex-col gap-1.5 overflow-y-auto">
      {remarks.map((remark) => (
        <li
          key={remark.id}
          className="flex min-w-0 items-center justify-end gap-1.5 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1"
        >
          {onGo && remark.path ? (
            <Button variant="link" size="inlineText" onClick={() => onGo(remark)}>
              {`${nameOf(remark.path)}:${remark.line}`}
            </Button>
          ) : null}
          <NativeChatUserBubble className="min-w-0 py-1.5 text-[13px] wrap-anywhere whitespace-pre-line">
            {remark.text}
          </NativeChatUserBubble>
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.walk.drop', 'Leave this out')}
            title={t('unfold.walk.drop', 'Leave this out')}
            onClick={() => onDrop(remark.id)}
          >
            <X />
          </Button>
        </li>
      ))}
    </ul>
  )
}
