import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { MessageSquare } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useOpenChat } from '../ticket-sheet/open-chats'
import { drawnSmall, usePromptEnd } from './drawn-small'
import { useFrontIsSplit, useFrontTabId, useFrontTabTitle } from './front-tab'
import { BESIDE, PlaceBeside, type Place } from './PlaceBeside'
import { bringToMiddle, OWN_CHAT, useStage } from './stage'

/** What takes the keyboard in a chat or a terminal. */
const FIELDS = '[data-native-chat-prompt-editor], .xterm-helper-textarea'

/** The person's own workbench on the stage. Beside the middle it goes on, but only a press on the whole of it counts. */
export function OwnChatPane({
  laid,
  away,
  children
}: {
  /** Null while it is all there is. */
  laid: { place: Place; style: CSSProperties } | null
  /** Out of view while something else has the middle and there is no session yet. */
  away: boolean
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const title = useFrontTabTitle()
  const split = useFrontIsSplit()
  const frontTabId = useFrontTabId()
  const chat = useOpenChat(frontTabId)
  const ownSize = useStage((stage) => stage.ownSize)
  const small = laid !== null && laid.place !== 'middle'
  // A chat wraps its words again; a terminal would lose lines, so that is drawn smaller instead.
  const drawn = small && (!chat || split || laid.place === 'bar') ? ownSize : null
  const workbench = useRef<HTMLDivElement>(null)
  usePromptEnd(workbench, drawn?.height, frontTabId)
  const pane = useRef<HTMLElement>(null)
  const brought = useStage((stage) => stage.brought)
  useEffect(() => {
    if (brought > 0 && !small && document.activeElement === document.body) {
      const fields = pane.current?.querySelectorAll<HTMLElement>(FIELDS) ?? []
      ;[...fields].find((field) => !field.closest('[inert]') && field.checkVisibility())?.focus()
    }
  }, [brought, small])
  const name = title || t('unfold.agents.ownSession', 'Your session')
  return (
    <section
      ref={pane}
      data-stage-pane={OWN_CHAT}
      aria-label={laid ? name : undefined}
      style={laid?.style}
      className={cn(
        'relative min-h-0 min-w-0',
        away ? 'hidden' : 'flex',
        small ? 'flex-col overflow-clip bg-chat-pane' : 'flex-1',
        laid && BESIDE[laid.place]
      )}
    >
      {small && laid ? (
        <PlaceBeside
          title={name}
          mark={
            chat?.working ? (
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-status-success motion-safe:animate-pulse"
              />
            ) : (
              <MessageSquare aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
            )
          }
          state={t('unfold.agents.yours', 'Yours')}
          place={laid.place}
          onBring={() => bringToMiddle(OWN_CHAT)}
        />
      ) : null}
      <div
        inert={small}
        className={cn(
          'flex min-h-0 min-w-0',
          small ? 'absolute inset-0 [container-type:size]' : 'flex-1',
          laid?.place === 'bar' && 'invisible'
        )}
      >
        <div
          ref={workbench}
          className={cn(
            'flex min-h-0 min-w-0',
            drawn ? 'absolute left-0 origin-bottom-left' : 'flex-1'
          )}
          style={drawn ? drawnSmall(drawn, split) : undefined}
        >
          {children}
        </div>
      </div>
    </section>
  )
}
