import type { TicketSheet } from '#shared/unfold/ticket-sheet'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { emptySheet } from './sheet'

const MOST_KEPT = 20

const NONE = emptySheet()

export const readSheet = (sessionId: string): TicketSheet =>
  useAppStore.getState().settings?.ticketSheets?.[sessionId] ?? NONE

/** Undefined while nobody asked for one. */
export const useKeptSheet = (sessionId: string): TicketSheet | undefined =>
  useAppStoreKey('settings', (settings) => settings?.ticketSheets?.[sessionId])

export const useSheet = (sessionId: string): TicketSheet =>
  useAppStoreKey('settings', (settings) => settings?.ticketSheets?.[sessionId] ?? NONE)

export function keepSheet(sessionId: string, sheet: TicketSheet): void {
  const { ticketSheets } = useAppStore.getState().settings ?? {}
  if (sheet === ticketSheets?.[sessionId]) {
    return
  }
  const others = Object.entries(ticketSheets ?? {})
    .filter(([key]) => key !== sessionId)
    .toSorted(([, a], [, b]) => b.at - a.at)
    .slice(0, MOST_KEPT - 1)
  void appStoreActions.updateSettings({
    ticketSheets: { ...Object.fromEntries(others), [sessionId]: { ...sheet, at: Date.now() } }
  })
}

export function openSheet(sessionId: string): void {
  const { folded: _folded, ...sheet } = readSheet(sessionId)
  keepSheet(sessionId, sheet)
}

export function dropSheet(sessionId: string): void {
  const { [sessionId]: gone, ...others } = useAppStore.getState().settings?.ticketSheets ?? {}
  if (gone) {
    void appStoreActions.updateSettings({ ticketSheets: others })
  }
}
