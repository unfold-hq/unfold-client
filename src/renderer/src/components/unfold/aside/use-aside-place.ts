import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { TicketList } from '#shared/unfold/unfold-contract'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import type { Worktree } from '#shared/worktree/types'
import { createNativeChatTabOwnerSelector } from '@/lib/agent-session/tab-identity/native-chat-tab-owner'
import {
  readNativeChatComposerDraft,
  subscribeToNativeChatComposerDraft
} from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import { NATIVE_CHAT_PASTED_TEXT_TOKEN } from '@/store/native-chat/drafts/native-chat-pasted-text-reference'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useWorktreeById } from '@/store/workspaces/selection/use-selected-worktree'
import { readAnswer, useKeptAnswer } from '../connection/use-unfold-answer'
import { useUnfoldFollowed, useUnfoldNow } from '../connection/use-unfold'
import { useUnfoldProjectOf } from '../project-panel/unfold-project-of'
import { useProjectSelection } from '../project-sidebar/project-selection'

export type AsidePlace = {
  workspace: Worktree
  projectId: string
  /** Undefined until they are read, which waits for the first words. */
  lists: readonly TicketList[] | undefined
}

/** `more` is a picture or a pasted text beside the words, which a ticket cannot take yet. */
type InTheBox = 'nothing' | 'words' | 'more'

function inTheBox(draftScopeKey: string): InTheBox {
  const { text, images } = readNativeChatComposerDraft(draftScopeKey)
  if (images.length > 0 || NATIVE_CHAT_PASTED_TEXT_TOKEN.test(text)) {
    return 'more'
  }
  return text.trim() ? 'words' : 'nothing'
}

/** What the message box holds, without following every key. */
export function useInTheBox(draftScopeKey: string): InTheBox {
  return useSyncExternalStore(
    (changed) => subscribeToNativeChatComposerDraft(draftScopeKey, changed),
    () => inTheBox(draftScopeKey)
  )
}

/** Where a thought from this chat becomes a ticket: the project of Unfold that the chat's folder belongs to. */
export function useAsidePlace(tabId: string | undefined): AsidePlace | null {
  const wanted = useAppStoreKey('settings', showsProjectView) && tabId !== undefined
  useUnfoldFollowed(wanted)
  const signedIn = useUnfoldNow(({ state }) => state?.connection.phase === 'ready')
  const ownerOf = useMemo(() => createNativeChatTabOwnerSelector(tabId ?? ''), [tabId])
  const workspace = useWorktreeById(
    useAppStoreFields(['tabsByWorktree', 'unifiedTabsByWorktree'], ownerOf)
  )
  const shown = useProjectSelection((selection) => selection.shown)
  // Opening a session selects its project, so another project's chat only stands beside it in a split.
  const project = shown && shown.repoId === workspace?.repoId ? shown : null
  const { output: here } = useUnfoldProjectOf(wanted && signedIn ? project : null)
  const projectId = here?.id ?? ''
  const tickets = useKeptAnswer('project-tickets', projectId ? { id: projectId } : null)
  return useMemo(
    () => (workspace && projectId ? { workspace, projectId, lists: tickets?.lists } : null),
    [workspace, projectId, tickets]
  )
}

/** Reads the lists when the first words stand there, so that opening a chat asks the tracker nothing. */
export function useListsForWords({ projectId, lists }: AsidePlace, hasWords: boolean): void {
  const missing = hasWords && lists === undefined
  useEffect(() => {
    if (missing) {
      void readAnswer('project-tickets', { id: projectId }).catch(() => undefined)
    }
  }, [missing, projectId])
}
