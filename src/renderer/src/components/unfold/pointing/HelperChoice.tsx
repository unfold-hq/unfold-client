import { ChevronDown, Plus } from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { NEW_HELPER, chooseHelper, type Helper } from './helper-choice'

/** Which agent of the workspace makes the change. */
export function HelperChoice({
  worktreeId,
  helpers,
  helper,
  onChosen
}: {
  worktreeId: string
  helpers: readonly Helper[]
  helper: Helper | null
  onChosen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const fresh = t('unfold.pointing.newAgent', 'A new agent')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          aria-label={t('unfold.pointing.who', 'Who changes it: {{agent}}', {
            agent: helper ? helper.title || helper.kind : fresh
          })}
        >
          {helper ? <AgentTypeIcon agentType={helper.agent} size={12} /> : <Plus />}
          <span className="max-w-32 truncate @sm:max-w-56">
            {helper ? helper.title || helper.kind : fresh}
          </span>
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onChosen()
        }}
      >
        <DropdownMenuLabel>{t('unfold.pointing.whoLabel', 'Who changes it')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={helper?.paneKey ?? NEW_HELPER}
          onValueChange={(paneKey) => chooseHelper(worktreeId, paneKey)}
        >
          {helpers.map((one) => (
            <DropdownMenuRadioItem key={one.paneKey} value={one.paneKey}>
              <AgentTypeIcon agentType={one.agent} size={14} />
              <span className="max-w-64 truncate">{one.title || one.kind}</span>
              {one.idle ? null : (
                <span className="text-2xs text-muted-foreground">
                  {t('unfold.pointing.working', 'Working')}
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem value={NEW_HELPER}>
            <Plus className="size-3.5" />
            {fresh}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
