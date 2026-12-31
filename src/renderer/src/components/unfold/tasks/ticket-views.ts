import type { TicketList, TicketRow } from '#shared/unfold/unfold-contract'

export type TicketView = 'all' | 'start' | 'busy'

const inView: Record<TicketView, (ticket: TicketRow) => boolean> = {
  all: () => true,
  start: ({ ready, taken }) => !taken && ready !== 'missing',
  busy: ({ taken }) => taken !== null
}

export const matchesWords = ({ identifier, title }: TicketRow, words: string): boolean =>
  `${identifier} ${title}`.toLowerCase().includes(words)

/** Two projects can share a List, whose tickets then count once. */
export const countIn = (view: TicketView, lists: readonly TicketList[]): number =>
  new Set(
    lists.flatMap(({ tickets }) =>
      tickets.filter(inView[view]).map(({ source, id }) => `${source}:${id}`)
    )
  ).size

/** The Lists with only the tickets that are looked for. */
export const narrowed = (
  lists: readonly TicketList[],
  view: TicketView,
  words: string
): TicketList[] =>
  lists.map((list) => ({
    ...list,
    tickets: list.tickets.filter((one) => inView[view](one) && matchesWords(one, words))
  }))
