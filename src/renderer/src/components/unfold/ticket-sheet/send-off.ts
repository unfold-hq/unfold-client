import { toast } from 'sonner'
import { chatPaneKey } from '#shared/agent-session/view/structured-agent-session-projection'
import type { SessionTicket } from '#shared/unfold/project-view-settings'
import { SHEET_PARTS, type TicketSheet } from '#shared/unfold/ticket-sheet'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useUnifiedThreads } from '../../sidebar/threads/unified/unified-threads-store'
import { readAnswer } from '../connection/use-unfold-answer'
import { flyPlane } from '../flight'
import { keepSessionTicket } from '../session-tickets'
import { chatKeys } from './chat-ticket'
import { foldPaper } from './folding-paper'
import { lightUp } from './light-up'
import { leave, type Leaving, type Left } from './leave'
import { dropSheet, readSheet } from './sheets'

const CLOSES_WITHIN_MS = 2_500
const LOOK_AGAIN_MS = 60
const LANDED_MS = 1_400

const tabOf = (id: string): Element | null =>
  document.querySelector(`[data-activity-item-id="${id}"]`)

/** A chat that goes to Done closes a moment later. */
async function closed(tabId: string): Promise<void> {
  const until = Date.now() + CLOSES_WITHIN_MS
  while (useAppStore.getState().getTab(tabId) && Date.now() < until) {
    await new Promise((next) => setTimeout(next, LOOK_AGAIN_MS))
  }
}

function ticketAfter({ linked, chat }: Leaving, sheet: TicketSheet, left: Left): SessionTicket {
  const ticket: SessionTicket = {
    ...(linked ?? {
      sourceId: left.ticket.source,
      taskId: left.ticket.id,
      title: sheet.title,
      ...(left.identifier ? { identifier: left.identifier } : {}),
      ...(left.ticket.url ? { url: left.ticket.url } : {})
    })
  }
  return left.workItemId
    ? {
        ...ticket,
        workItemId: left.workItemId,
        handedOver: {
          at: Date.now(),
          sessionId: chat.sessionId,
          workspaceId: chat.worktreeId,
          agent: chat.agent,
          branch: left.along?.branch ?? '',
          ...(left.cameFrom ? { cameFrom: left.cameFrom } : {})
        }
      }
    : ticket
}

function sayWhatStayed({ along, stays }: Left): void {
  if (along?.without) {
    toast.info(
      translate('unfold.sheet.noPullRequest', 'It left without a pull request, on {{branch}}', {
        branch: along.branch
      }),
      { description: along.without }
    )
  }
  if (stays) {
    toast.info(translate('unfold.sheet.stays', 'Your folder still stands on that branch'), {
      description: stays
    })
  }
}

/** Only the ticket: the chat goes on, and works on that ticket from now on. */
export async function makeTicketOnly(leaving: Leaving, from: Element | null): Promise<void> {
  const { sessionId } = leaving.chat
  const sheet = readSheet(sessionId)
  const left = await leave({ ...leaving, team: '' }, () => undefined)
  const list = document.querySelector(`[data-unfold-list="${CSS.escape(leaving.listId)}"]`)
  await flyPlane(from, list)
  keepSessionTicket(chatKeys(sessionId), ticketAfter(leaving, sheet, left))
  dropSheet(sessionId)
  await readAnswer('project-tickets', { id: leaving.projectId }).catch(() => undefined)
}

/** The chat folds up and leaves for the agents. It stands under Done afterwards, and its work under Work. */
export async function sendOff(leaving: Leaving): Promise<void> {
  const { chat, projectId, linked } = leaving
  const sheet = readSheet(chat.sessionId)
  const pane = chat.pane()
  const lines = SHEET_PARTS.flatMap((part) => sheet.lines[part].map(({ text }) => text))
  const paper = pane && foldPaper(pane, linked?.title ?? sheet.title, lines)
  let left: Left
  try {
    left = await leave(leaving, (words) => paper?.says(words))
  } catch (error) {
    await paper?.uncover()
    throw error
  }
  keepSessionTicket(chatKeys(chat.sessionId), ticketAfter(leaving, sheet, left))
  dropSheet(chat.sessionId)
  void readAnswer('project-tickets', { id: projectId }).catch(() => undefined)
  const landed = readAnswer('project', { id: projectId }).catch(() => undefined)
  appStoreActions.setRightSidebarTab('unfold-work')
  const flown = paper?.flyTo(() => tabOf('unfold-work'))
  useUnifiedThreads.getState().actions?.archive(chatPaneKey(chat.sessionId), { undoToast: false })
  await Promise.all([flown, landed])
  await closed(chat.tabId)
  await paper?.uncover()
  const row = document.querySelector(`[data-unfold-work="${CSS.escape(left.workItemId)}"]`)
  if (row) {
    lightUp(row, LANDED_MS)
  }
  sayWhatStayed(left)
}
