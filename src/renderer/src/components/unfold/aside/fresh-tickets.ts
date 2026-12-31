import { create } from 'zustand'
import { useShallow } from '@/store/shallow'
import type { TicketRef } from '#shared/unfold/unfold-contract'

/** A ticket made from a session a moment ago. `ref` is null while the tracker still makes it. */
export type FreshTicket = {
  key: string
  listId: string
  title: string
  ref: TicketRef | null
  landedAt: number
}

const KEPT = 8

const useFresh = create<{ tickets: readonly FreshTicket[] }>(() => ({ tickets: [] }))

/** The newest first. */
export const useFreshTickets = (listId: string): readonly FreshTicket[] =>
  useFresh(useShallow(({ tickets }) => tickets.filter((ticket) => ticket.listId === listId)))

export function addFreshTicket(ticket: FreshTicket): void {
  useFresh.setState(({ tickets }) => ({ tickets: [ticket, ...tickets].slice(0, KEPT) }))
}

export function settleFreshTicket(key: string, ref: TicketRef | null): void {
  useFresh.setState(({ tickets }) => ({
    tickets: ref
      ? tickets.map((ticket) => (ticket.key === key ? { ...ticket, ref } : ticket))
      : tickets.filter((ticket) => ticket.key !== key)
  }))
}
