import { SquareTerminal } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useNativeChatVisualOwner } from '@/lib/agent-session/tab-identity/native-chat-visual-owner'
import { shellCommandDraft } from './shell-command-draft'

const loadTerminalDraft = () => import('./open-shell-command-draft')

export function NativeChatTerminalDraftButton({
  language,
  code
}: {
  language: string
  code: string
}) {
  const owner = useNativeChatVisualOwner()
  const t = useTranslate()
  const [opening, setOpening] = useState(false)
  if (!owner || !shellCommandDraft(language, code)) {
    return null
  }
  const label = t('components.native-chat.pasteInNewTerminal', 'Paste in a new terminal')
  const paste = async () => {
    setOpening(true)
    const pasted = await loadTerminalDraft()
      .then(({ openShellCommandDraft }) => openShellCommandDraft(owner, language, code))
      .catch(() => false)
    setOpening(false)
    if (pasted) {
      return
    }
    toast.error(
      t(
        'components.native-chat.terminalPasteUnconfirmed',
        'Could not confirm paste. Check the terminal before trying again.'
      )
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted-inset"
          size="icon-xs"
          aria-label={label}
          disabled={opening}
          onClick={() => void paste()}
        >
          <SquareTerminal className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
