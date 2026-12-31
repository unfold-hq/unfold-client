import { Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { bringToMiddle, talkPaneOf } from '../agents/stage'
import { useTalk } from './talks'

/** Opens the place where everything can be said at once. It says so when words from before still wait there. */
export function TalkItOut({ projectId }: { projectId: string }): React.JSX.Element {
  const t = useTranslate()
  const { pieces } = useTalk(projectId)
  return (
    <div className="px-1">
      <Button
        variant="outline"
        size="sm"
        className="w-full justify-start"
        onClick={() => bringToMiddle(talkPaneOf(projectId))}
      >
        <Mic />
        <span className="min-w-0 flex-1 truncate text-left">
          {t('unfold.talk.open', 'Talk it out')}
        </span>
        {pieces.length > 0 ? (
          <span className="text-muted-foreground">
            {t('unfold.talk.pieces', '{{count}} pieces', {
              count: pieces.length,
              defaultValue_one: '{{count}} piece'
            })}
          </span>
        ) : null}
      </Button>
    </div>
  )
}
