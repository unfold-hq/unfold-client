import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Tab } from '#shared/workspace-layout/tab-groups/tab-types'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { resolveAgentRowMenuTab } from '../../workspace-actions/context-menu/agent-row-menu-target'
import type { SidebarThread } from '../thread-record'
import { shownThreadTitle } from './thread-list-title'
import type { captureThreadMenuTarget } from './thread-menu-target'

type MenuTarget = ReturnType<typeof captureThreadMenuTarget>
type Rename = { tab: Tab; title: string; target: MenuTarget }

export function useThreadRename(thread: SidebarThread, onOpenChange?: (open: boolean) => void) {
  const t = useTranslate()
  const rowRef = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<Tab | null>(null)
  const [rename, setRename] = useState<Rename | null>(null)
  const capture = (): void => {
    const state = useAppStore.getState()
    const reference = resolveAgentRowMenuTab(state, thread.worktree.id, thread)?.reference
    setTab(
      state.unifiedTabsByWorktree[thread.worktree.id]?.find(
        (entry) => entry.id === reference?.unifiedTabId
      ) ?? null
    )
  }
  const save = (name: string): void => {
    if (!rename) {
      return
    }
    rename.target.run(() => {
      const current = useAppStore
        .getState()
        .unifiedTabsByWorktree[rename.tab.worktreeId]?.find((entry) => entry.id === rename.tab.id)
      if (
        current?.entityId !== rename.tab.entityId ||
        current?.contentType !== rename.tab.contentType ||
        current?.executionHostId !== rename.tab.executionHostId
      ) {
        toast.error(t('threads.changed', 'The thread changed. Try again.'))
        return
      }
      appStoreActions.setTabCustomTitle(rename.tab.id, name)
    })
  }
  const close = (restoreFocus: boolean): void => {
    setRename(null)
    onOpenChange?.(false)
    if (restoreFocus) {
      requestAnimationFrame(() =>
        rowRef.current
          ?.querySelector<HTMLElement>('[data-thread-target], button, [tabindex]')
          ?.focus()
      )
    }
  }
  return {
    rowRef,
    capture,
    available: tab !== null,
    editing: rename !== null,
    begin: (target: MenuTarget): void => {
      if (tab) {
        setRename({ tab, title: shownThreadTitle(thread, t), target })
        onOpenChange?.(true)
      }
    },
    editor: rename ? { title: rename.title, onSave: save, onClose: close } : null
  }
}
