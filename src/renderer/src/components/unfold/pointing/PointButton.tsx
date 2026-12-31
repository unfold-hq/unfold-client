import { useEffect } from 'react'
import { MousePointer2 } from 'lucide-react'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { startPointing, stopPointing, useIsPointing } from './pointing'

/** Turns pointing on and off for a page: press something in it, say what should change, and an agent does it. */
export function PointButton({
  browserPageId,
  disabled
}: {
  browserPageId: string
  disabled: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const shown = useAppStoreKey('settings', showsProjectView)
  const pointing = useIsPointing(browserPageId)
  useEffect(() => () => stopPointing(browserPageId), [browserPageId])
  if (!shown) {
    return null
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="xs"
          variant={pointing ? 'default' : 'ghost-muted'}
          aria-pressed={pointing}
          disabled={disabled && !pointing}
          onClick={() => (pointing ? stopPointing : startPointing)(browserPageId)}
        >
          <MousePointer2 />
          {t('unfold.pointing.point', 'Point')}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {pointing
          ? t('unfold.pointing.stop', 'Stop pointing (Esc)')
          : t('unfold.pointing.hint', 'Press something on the page and say what should change')}
      </TooltipContent>
    </Tooltip>
  )
}
