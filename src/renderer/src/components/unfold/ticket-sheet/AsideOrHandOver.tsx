import { AsideButton } from '../aside/AsideButton'
import { useInTheBox, type AsidePlace } from '../aside/use-aside-place'
import { HandOverButton } from './HandOverButton'
import { useOpenChat } from './open-chats'

/** What Unfold does with the chat: words in the box leave on the side, and without words the chat itself can leave. */
export function AsideOrHandOver({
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
  const box = useInTheBox(draftScopeKey)
  const chat = useOpenChat(tabId)
  return box === 'nothing' && chat?.upTo ? (
    <HandOverButton sessionId={chat.sessionId} />
  ) : (
    <AsideButton
      draftScopeKey={draftScopeKey}
      tabId={tabId}
      place={place}
      focusComposer={focusComposer}
    />
  )
}
