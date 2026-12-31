import { createContext, useContext } from 'react'
import { Bot } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

export const ReviewAgentContext = createContext<((text: string) => void) | null>(null)

export function ReviewAgent({
  comment
}: {
  comment: { body: string; path?: string; line?: number; url?: string }
}) {
  const start = useContext(ReviewAgentContext)
  const t = useTranslate()
  if (!start || !comment.body.trim()) {
    return null
  }
  const location = comment.path ? comment.path + (comment.line ? `:${comment.line}` : '') : ''
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => start([location, comment.url, comment.body].filter(Boolean).join('\n'))}
    >
      <Bot className="size-3.5" />
      {t('auto.components.activity.ActivityThreadContextMenu.agentSection', 'Agent')}
    </Button>
  )
}
