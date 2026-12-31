import { History } from 'lucide-react'
import type { KeptSteps } from '#shared/unfold/project-view-settings'
import type { NativeChatTimedRow } from '@/components/native-chat/conversation/slots/native-chat-timed-rows'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

function KeptStepsRow({
  kept,
  open
}: {
  kept: KeptSteps
  open: (steps: KeptSteps) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { steps, files } = kept
  const label =
    steps === 0
      ? t('unfold.stripes.otherWay', 'The other way this went on')
      : steps === 1
        ? t('unfold.stripes.keptOne', '1 step kept, in case you want it')
        : t('unfold.stripes.keptMany', '{{steps}} steps kept, in case you want them', { steps })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost-muted" size="xs" onClick={() => open(kept)}>
          <History />
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {files
          ? t(
              'unfold.stripes.openWithFiles',
              'Opens as its own session, and the files go back to how they stood there'
            )
          : t('unfold.stripes.openAlone', 'Opens as its own session. The files stay as they are')}
      </TooltipContent>
    </Tooltip>
  )
}

export function keptStepsRow(
  kept: KeptSteps,
  open: (steps: KeptSteps) => void
): NativeChatTimedRow {
  return {
    key: `kept-steps:${kept.sessionId}`,
    at: kept.at,
    node: <KeptStepsRow kept={kept} open={open} />
  }
}
