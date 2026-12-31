import { create } from 'zustand'
import type { Talk } from '#shared/unfold/talk'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { EMPTY_TALK } from './pieces'

const REST_MS = 500
const MOST_KEPT = 20

/** The talks of this window. They are kept on this computer a moment after each change. */
const useTalks = create<{ byProject: Readonly<Record<string, Talk>> }>(() => ({ byProject: {} }))

let resting: ReturnType<typeof setTimeout> | undefined

function keep(): void {
  resting = undefined
  const kept = useAppStore.getState().settings?.unfoldTalks
  const all = Object.entries({ ...kept, ...useTalks.getState().byProject })
    .filter(([, { words }]) => words.trim())
    .toSorted(([, a], [, b]) => b.at - a.at)
    .slice(0, MOST_KEPT)
  void appStoreActions.updateSettings({ unfoldTalks: Object.fromEntries(all) })
}

export const readTalk = (projectId: string): Talk =>
  useTalks.getState().byProject[projectId] ??
  useAppStore.getState().settings?.unfoldTalks?.[projectId] ??
  EMPTY_TALK

export function useTalk(projectId: string): Talk {
  const live = useTalks(({ byProject }) => byProject[projectId])
  const kept = useAppStoreKey('settings', (settings) => settings?.unfoldTalks?.[projectId])
  return live ?? kept ?? EMPTY_TALK
}

export function changeTalk(projectId: string, change: (talk: Talk) => Talk): void {
  const before = readTalk(projectId)
  const after = change(before)
  if (after === before) {
    return
  }
  useTalks.setState(({ byProject }) => ({
    byProject: { ...byProject, [projectId]: { ...after, at: Date.now() } }
  }))
  clearTimeout(resting)
  resting = setTimeout(keep, REST_MS)
}
