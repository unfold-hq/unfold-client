import { PackageOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { openSheet } from './sheets'

const FRAMES_TO_OPEN = 30

/** The sheet can still be on its way in: the panel opens and the tickets are read first. */
function focusStart(frames = FRAMES_TO_OPEN): void {
  const sheet = document.querySelector('[data-unfold-sheet]')
  if (sheet) {
    sheet.scrollIntoView({ block: 'nearest' })
    sheet.querySelector<HTMLElement>('[data-unfold-start]')?.focus()
  } else if (frames > 0) {
    requestAnimationFrame(() => focusStart(frames - 1))
  }
}

/** Opens the chat as a ticket, from where it leaves for the agents. */
export function HandOverButton({ sessionId }: { sessionId: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="chat-ghost"
          size="choice"
          aria-label={t('unfold.sheet.handOverName', 'Hand over')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            openSheet(sessionId)
            appStoreActions.setRightSidebarOpen(true)
            appStoreActions.setRightSidebarTab('unfold-tickets')
            focusStart()
          }}
        >
          <PackageOpen className="size-3.5" />
          <span data-composer-label>{t('unfold.sheet.handOverName', 'Hand over')}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {t('unfold.sheet.handOverHint', 'Make this chat a ticket that agents go on with')}
      </TooltipContent>
    </Tooltip>
  )
}
