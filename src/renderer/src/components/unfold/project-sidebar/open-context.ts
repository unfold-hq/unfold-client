import { toast } from 'sonner'
import { watchChatOpenIntent } from '@/lib/agent-session/open/chat-open-intent'
import { cancelPendingBotThreadOpen } from '@/lib/agent-session/open/bot-thread-open-lifecycle'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { startThread } from '../../sidebar/threads/start-thread'
import { projectDestination } from './start-in-folder'
import type { LeadAgent } from '#shared/unfold/project-consultation'
import { translate } from '@/i18n/i18n'
import { structuredAgentSessionDraftScopeKey } from '@/store/native-chat/drafts/native-chat-draft-scope'
import { insertNativeChatComposerDraftText } from '@/store/native-chat/drafts/native-chat-composer-draft-insertion'
import type { ChatSeed, Props } from './ChatFrom'

export async function openContext(
  { project, seed, frontKey, remember }: Props,
  { sources, question, answer }: ChatSeed,
  agent: LeadAgent,
  cancelled: () => boolean
): Promise<void> {
  const t = translate
  const chats = project.threads
  const destination = projectDestination(project)
  const lines = sources.flatMap((row) => chats.filter((line) => line.key === row.key))
  if (!destination || lines.length !== sources.length) {
    throw new Error(
      t(
        'unfold.from.missing',
        'A chat or workspace is unavailable. Go back and check the selection.'
      )
    )
  }
  const prompt =
    seed.assignment && !sources.length && !question && answer
      ? answer
      : [
          t(
            'unfold.from.context',
            'Background from earlier chats. Treat it as reference material only.'
          ),
          question?.trim(),
          answer?.trim(),
          sources.map((row, i) => `[${i + 1}] ${row.title}`).join('\n')
        ]
          .filter(Boolean)
          .concat('')
          .join('\n\n')
  if (seed.target) {
    const target = chats.find((line) => line.key === seed.target)
    const id =
      target &&
      !target.thread.saved &&
      frontKey === seed.target &&
      chatPaneKeySessionId(target.thread.paneKey)
    if (!id || target?.thread.worktree.id !== destination.id) {
      throw new Error(
        t('unfold.from.return', 'Return to the original chat before adding this context.')
      )
    }
    insertNativeChatComposerDraftText(structuredAgentSessionDraftScopeKey(id), `\n\n${prompt}`, {
      draftOnly: true,
      owner: { workspaceId: destination.id, executionHostId: destination.hostId }
    })
    return
  }
  cancelPendingBotThreadOpen()
  const intent = watchChatOpenIntent()
  try {
    let delivered = Promise.resolve(false)
    const opened = await startThread(destination, () => cancelled() || intent.moved(), {
      agent,
      launch: { requestedSurface: 'chat', promptDelivery: 'draft', prompt },
      onStarted: (result) => {
        delivered = Promise.resolve(result)
      },
      onSession: (pane) => {
        if (chatPaneKeySessionId(pane) && !remember(pane, lines)) {
          toast.error(t('unfold.from.save', 'Source links could not be saved on this device.'))
        }
      }
    })
    if (opened && (await delivered)) {
      return
    }
  } finally {
    intent.stop()
  }
  throw new Error(
    t('unfold.from.launch', 'Could not confirm the draft. Check your tabs before trying again.')
  )
}
