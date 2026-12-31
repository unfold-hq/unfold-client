import type { SessionTicket } from '#shared/unfold/project-view-settings'
import type { SheetTicket, TicketSheet } from '#shared/unfold/ticket-sheet'
import { translate } from '@/i18n/i18n'
import { switchRuntimeGitBranch } from '@/runtime/source-control/git/runtime-git-branch-client'
import { askUnfold } from '../connection/unfold-client'
import { bringAlong, type BroughtAlong } from './bring-along'
import { chatFolder, readGoesAlong, type ChatFolder } from './goes-along'
import type { OpenChat } from './open-chats'
import { ticketText } from './sheet'
import { keepSheet, readSheet } from './sheets'
import { whyNot } from './why-not'

/** What Unfold tells agents beside a ticket holds this many characters. */
const LONGEST_NOTE = 4_000

export type Leaving = {
  chat: OpenChat
  projectId: string
  /** The list that a new ticket goes in. */
  listId: string
  /** The ticket this chat works on already. */
  linked: SessionTicket | undefined
  /** Empty when only the ticket has to be made. */
  team: string
}

export type Left = {
  ticket: SheetTicket
  /** What people call the ticket, where its tracker has a name for it. */
  identifier: string
  workItemId: string
  along: BroughtAlong | null
  /** What the folder stood on before this work got a branch of its own. */
  cameFrom: string | undefined
  /** Why the folder still stands on the branch that left. */
  stays: string
}

const changeSheet = (sessionId: string, change: Partial<TicketSheet>): void =>
  keepSheet(sessionId, { ...readSheet(sessionId), ...change })

const alongIn = (sheet: TicketSheet, along: BroughtAlong | null): string => {
  if (!along) {
    return ''
  }
  const place = `\`${along.branch}\`${along.pullRequest ? `, ${along.pullRequest.url}` : ''}`
  return sheet.language.startsWith('nl')
    ? `Er is al aan begonnen, op branch ${place}.`
    : `Somebody began on it already, on branch ${place}.`
}

async function takeAlong(
  { chat, linked }: Leaving,
  sheet: TicketSheet,
  folder: ChatFolder
): Promise<BroughtAlong | null> {
  const along = await readGoesAlong(folder)
  if (along.files.length === 0) {
    return null
  }
  const title = linked ? [linked.identifier, linked.title].filter(Boolean).join(' ') : sheet.title
  return bringAlong(
    folder,
    along,
    { title, body: [ticketText(sheet, ''), linked?.url ?? ''].filter(Boolean).join('\n\n') },
    (cameFrom) => changeSheet(chat.sessionId, { cameFrom })
  )
}

/** The ticket as the tracker has it: the chat's own, the one an earlier try made, or a new one. */
async function ticketFor(
  { chat, linked, listId }: Leaving,
  sheet: TicketSheet,
  text: string
): Promise<SheetTicket> {
  if (linked) {
    return { source: linked.sourceId, id: linked.taskId, url: linked.url ?? '' }
  }
  if (sheet.ticket) {
    return sheet.ticket
  }
  const ticket = await askUnfold('ticket-make', { source: listId, title: sheet.title, text })
  changeSheet(chat.sessionId, { ticket })
  return ticket
}

/** The folder goes back to where it was, so that the next thing starts clean. Answers why it could not. */
async function goBack(folder: ChatFolder, branch: string | undefined): Promise<string> {
  if (!branch || !folder.workspace.isMainWorktree) {
    return ''
  }
  return switchRuntimeGitBranch(folder.context, { kind: 'local', name: branch }).then(
    () => '',
    whyNot
  )
}

/** The chat leaves for the agents: its work so far as a branch with a draft pull request, and its ticket. */
export async function leave(leaving: Leaving, onStep: (says: string) => void): Promise<Left> {
  const { chat, projectId, linked, team } = leaving
  const sheet = readSheet(chat.sessionId)
  const folder = chatFolder(chat.worktreeId)
  const takes = team !== '' && folder !== null && !sheet.leavesFiles
  if (takes) {
    onStep(translate('unfold.sheet.stepFiles', 'Taking your files along'))
  }
  const along = takes ? await takeAlong(leaving, sheet, folder) : null
  onStep(
    linked
      ? translate('unfold.sheet.stepRead', 'Reading the ticket')
      : translate('unfold.sheet.stepTicket', 'Making the ticket')
  )
  const text = ticketText(sheet, alongIn(sheet, along))
  const ticket = await ticketFor(leaving, sheet, text)
  const { source, id } = ticket
  if (!team) {
    const seen = await askUnfold('ticket', { source, id }).catch(() => null)
    return {
      ticket,
      identifier: seen?.identifier ?? '',
      workItemId: '',
      along,
      cameFrom: undefined,
      stays: ''
    }
  }
  onStep(translate('unfold.sheet.stepAgents', 'Giving it to the agents'))
  const { revision, identifier } = await askUnfold('ticket', { source, id })
  const { workItemId } = await askUnfold('ticket-give', {
    source,
    id,
    project: projectId,
    team,
    revision,
    doneWhen: '',
    ...(linked && text ? { note: text.slice(0, LONGEST_NOTE) } : {}),
    ...(along
      ? { work: { branch: along.branch, pullRequest: along.pullRequest?.number ?? 0 } }
      : {})
  })
  const { cameFrom } = readSheet(chat.sessionId)
  return {
    ticket,
    identifier,
    workItemId,
    along,
    cameFrom,
    stays: takes ? await goBack(folder, cameFrom) : ''
  }
}
