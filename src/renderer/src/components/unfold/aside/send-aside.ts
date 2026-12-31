import { toast } from 'sonner'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import { errorMessage } from '#shared/errors/error-message'
import type { TicketList, TicketRef } from '#shared/unfold/unfold-contract'
import type { Worktree } from '#shared/worktree/types'
import { translate } from '@/i18n/i18n'
import { appStoreActions } from '@/store/actions'
import {
  appendToNativeChatComposerDraft,
  clearNativeChatComposerDraftIfUnchanged,
  readNativeChatComposerDraft
} from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import { askUnfold } from '../connection/unfold-client'
import { readAnswer } from '../connection/use-unfold-answer'
import { flyPlane } from '../flight'
import { asideBackground } from './aside-background'
import { asideTicket } from './aside-ticket'
import { addFreshTicket, settleFreshTicket } from './fresh-tickets'

const onScreen = (element: Element | null | undefined): Element | null => {
  const box = element?.getBoundingClientRect()
  return element && box && box.width > 0 && box.top >= 0 && box.top < window.innerHeight
    ? element
    : null
}

const ticketsInSight = (listId: string): Element | null =>
  onScreen(document.querySelector(`[data-unfold-list="${CSS.escape(listId)}"]`))

/** The list where it stands, or else what opens it: the Tickets tab, or the button of the bar beside the chat. */
function landingOf(listId: string): Element | null {
  const toggles = [...document.querySelectorAll('.sidebar-toggle')].filter(onScreen)
  return (
    ticketsInSight(listId) ??
    onScreen(document.querySelector('[data-activity-item-id="unfold-tickets"]')) ??
    toggles.toSorted(
      (a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left
    )[0] ??
    null
  )
}

export type Aside = {
  draftScopeKey: string
  tabId: string
  workspace: Worktree
  projectId: string
  list: TicketList
  from: Element | null
}

async function make({ tabId, workspace, list }: Aside, words: string): Promise<TicketRef> {
  const { title, text } = asideTicket(words)
  const { source, id } = await askUnfold('ticket-make', {
    source: list.id,
    title,
    text: [text, asideBackground(tabId, workspace)].filter(Boolean).join('\n\n')
  })
  return { source, id }
}

/** What stands in the message box leaves as a ticket, and the conversation goes on. The words come back when no ticket could be made. */
export async function sendAside(aside: Aside): Promise<void> {
  const { draftScopeKey, projectId, list, from } = aside
  const draft = readNativeChatComposerDraft(draftScopeKey)
  const words = draft.text.trim()
  if (!words || !clearNativeChatComposerDraftIfUnchanged(draftScopeKey, draft)) {
    return
  }
  const key = createNonSecureContextUuid()
  const { title } = asideTicket(words)
  const making = make(aside, words)
  // Awaited below, after the plane landed.
  making.catch(() => undefined)
  await flyPlane(from, landingOf(list.id))
  addFreshTicket({ key, listId: list.id, title, ref: null, landedAt: Date.now() })
  try {
    settleFreshTicket(key, await making)
  } catch (error) {
    settleFreshTicket(key, null)
    appendToNativeChatComposerDraft(draftScopeKey, { text: words, images: [] })
    toast.error(translate('unfold.aside.failed', 'No ticket was made. Your words are back.'), {
      description: errorMessage(error)
    })
    return
  }
  if (!ticketsInSight(list.id)) {
    toast.success(
      translate('unfold.aside.made', 'Made a ticket in {{list}}', { list: list.name }),
      {
        description: title,
        action: {
          label: translate('unfold.aside.show', 'Show'),
          onClick: () => {
            appStoreActions.setRightSidebarOpen(true)
            appStoreActions.setRightSidebarTab('unfold-tickets')
          }
        }
      }
    )
  }
  await readAnswer('project-tickets', { id: projectId }).catch(() => undefined)
}
