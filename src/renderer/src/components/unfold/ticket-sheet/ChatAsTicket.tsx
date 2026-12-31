import { ChevronDown, NotebookPen, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { TicketList } from '#shared/unfold/unfold-contract'
import type { ShownProject } from '../project-sidebar/project-selection'
import { useBringBack } from './bring-back'
import { useChatTicket } from './chat-ticket'
import { useChatInFront, type OpenChat } from './open-chats'
import { openSheet, useKeptSheet } from './sheets'
import { TicketSheetCard } from './TicketSheetCard'

/** The chat in front as a ticket, above the tickets that are there already. */
export function ChatAsTicket({
  project,
  projectId,
  lists
}: {
  project: ShownProject
  projectId: string
  lists: readonly TicketList[]
}): React.JSX.Element | null {
  const chat = useChatInFront(project.repoId)
  return chat?.upTo ? (
    <ChatTicket key={chat.sessionId} chat={chat} projectId={projectId} lists={lists} />
  ) : null
}

function ChatTicket({
  chat,
  projectId,
  lists
}: {
  chat: OpenChat
  projectId: string
  lists: readonly TicketList[]
}): React.JSX.Element {
  const t = useTranslate()
  const linked = useChatTicket(chat)
  const sheet = useKeptSheet(chat.sessionId)
  const back = useBringBack(linked)
  if (linked?.handedOver) {
    return (
      <div className="flex items-center justify-between gap-2 px-3 text-xs text-muted-foreground">
        <span>{t('unfold.sheet.withAgents', 'The agents go on with this chat’s work.')}</span>
        {back ? (
          <Button variant="outline" size="xs" disabled={back.busy} onClick={back.bring}>
            <Undo2 />
            {t('unfold.sheet.bringBack', 'Bring it back')}
          </Button>
        ) : null}
      </div>
    )
  }
  if (sheet && !sheet.folded) {
    return (
      <TicketSheetCard
        chat={chat}
        sheet={sheet}
        linked={linked}
        projectId={projectId}
        lists={lists}
      />
    )
  }
  return (
    <div className="px-1">
      <Button
        variant="outline"
        size="sm"
        className="w-full justify-start"
        onClick={() => openSheet(chat.sessionId)}
      >
        <NotebookPen />
        <span className="min-w-0 flex-1 truncate text-left">
          {linked
            ? t('unfold.sheet.handOver', 'Hand this chat over to agents')
            : sheet?.title || t('unfold.sheet.write', 'Make a ticket of this chat')}
        </span>
        <ChevronDown className="text-muted-foreground" />
      </Button>
    </div>
  )
}
