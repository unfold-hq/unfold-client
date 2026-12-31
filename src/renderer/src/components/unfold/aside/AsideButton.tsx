import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { keybindingMatchesAction } from '#shared/keybindings/matching'
import type { TicketList } from '#shared/unfold/unfold-contract'
import { useTranslate } from '@/i18n/use-translate'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { useShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { useAppStore } from '@/store'
import { keepList, useKeptList } from './list-choice'
import { sendAside } from './send-aside'
import { useInTheBox, useListsForWords, type AsidePlace } from './use-aside-place'

/** Turns what stands in the message box into a ticket of the project, without the agent hearing of it. */
export function AsideButton({
  draftScopeKey,
  tabId,
  place,
  focusComposer
}: {
  draftScopeKey: string
  tabId: string
  place: AsidePlace
  focusComposer?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { projectId, lists, workspace } = place
  const box = useInTheBox(draftScopeKey)
  useListsForWords(place, box === 'words')
  const button = useRef<HTMLButtonElement>(null)
  const [choosing, setChoosing] = useState(false)
  const shortcut = useShortcutLabel('chat.aside')
  const several = (lists?.length ?? 0) > 1
  const kept = useKeptList(projectId, lists)
  const list = kept ?? (several ? undefined : lists?.[0])
  const ready = box === 'words' && lists !== undefined && lists.length > 0

  const sendTo = (target: TicketList): void => {
    void sendAside({
      draftScopeKey,
      tabId,
      workspace,
      projectId,
      list: target,
      from: button.current
    })
  }
  const aside = useLatestHandler(() => {
    if (!ready) {
      return
    }
    if (list) {
      sendTo(list)
    } else {
      setChoosing(true)
    }
  })
  const choose = (id: string): void => {
    keepList(projectId, id)
    const chosen = lists?.find((one) => one.id === id)
    // The first press asked where to, so the choice answers it and the words leave.
    if (chosen && !list && box === 'words') {
      sendTo(chosen)
    }
  }
  useEffect(() => {
    const field = button.current?.closest<HTMLElement>('[data-composer-field]')
    const press = (event: KeyboardEvent): void => {
      const { keybindings } = useAppStore.getState()
      if (
        !event.isComposing &&
        keybindingMatchesAction('chat.aside', event, getShortcutPlatform(), keybindings)
      ) {
        event.preventDefault()
        event.stopPropagation()
        aside()
      }
    }
    field?.addEventListener('keydown', press, true)
    return () => field?.removeEventListener('keydown', press, true)
  }, [aside])

  const hint =
    lists?.length === 0
      ? t('unfold.aside.noList', 'This project has no list in Unfold yet')
      : box === 'more'
        ? t('unfold.aside.wordsOnly', 'Aside takes words only, no pictures or pasted text')
        : list && several
          ? t('unfold.aside.hintList', 'Make this a ticket in {{list}} and go on ({{shortcut}})', {
              list: list.name,
              shortcut
            })
          : t('unfold.aside.hint', 'Make this a ticket and go on ({{shortcut}})', { shortcut })
  return (
    <ButtonGroup surface="quiet">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={button}
            type="button"
            variant="chat-ghost"
            size="choice"
            aria-label={t('unfold.aside.name', 'Aside')}
            aria-disabled={!ready}
            onMouseDown={(event) => event.preventDefault()}
            onClick={aside}
          >
            <Send className="size-3.5" />
            <span data-composer-label>{t('unfold.aside.name', 'Aside')}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {hint}
        </TooltipContent>
      </Tooltip>
      {several ? (
        <DropdownMenu open={choosing} onOpenChange={setChoosing}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="chat-ghost"
              size="icon-toolbar"
              aria-label={t('unfold.aside.chooseList', 'Choose the list for Aside')}
            >
              <ChevronDown className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="end"
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              focusComposer?.()
            }}
          >
            <DropdownMenuLabel>{t('unfold.aside.whichList', 'Make tickets in')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={list?.id ?? ''} onValueChange={choose}>
              {lists?.map((one) => (
                <DropdownMenuRadioItem key={one.id} value={one.id}>
                  {one.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </ButtonGroup>
  )
}
