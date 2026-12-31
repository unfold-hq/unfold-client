export const SHEET_PARTS = ['why', 'found', 'done', 'left'] as const
export type SheetPart = (typeof SHEET_PARTS)[number]

export type SheetLine = {
  id: string
  text: string
  /** The message in the chat that it comes from. */
  from?: string
  /** The user wrote it, so writing along leaves it as it is. */
  own?: true
}

/** What a chat comes to as a ticket, while the tracker does not have it. */
export type TicketSheet = {
  title: string
  ownTitle?: true
  /** The language of the chat, as a short code such as `nl`. */
  language: string
  lines: Readonly<Record<SheetPart, readonly SheetLine[]>>
  /** What the user took out, so that it stays out. */
  out: readonly string[]
  /** The last message it was written from; empty when the user wrote it alone. */
  upTo: string
  at: number
  /** Put away for now: it stays as it is, and nothing is written. */
  folded?: true
  /** The user keeps the files here. */
  leavesFiles?: true
  /** Made already, when only what came after it failed. */
  ticket?: SheetTicket
  /** The branch the folder stood on before this work got one of its own. */
  cameFrom?: string
}

export type SheetTicket = { source: string; id: string; url: string }

/** By the chat's session. */
export type TicketSheets = Readonly<Record<string, TicketSheet>>

export type ChatLine = { by: 'user' | 'agent'; text: string }

export type WriteTicketArgs = {
  /** The agent of the chat, which writes it under the user's own account. */
  agent: string
  chat: readonly ChatLine[]
  title: string
  /** What was written before, for a chat whose beginning is no longer loaded. */
  soFar: Readonly<Record<SheetPart, readonly string[]>>
  /** Lines the user wrote, which the answer leaves out. */
  own: readonly string[]
  out: readonly string[]
}

/** `from` counts the lines of the chat from 1; null when it comes from more than one. */
export type WrittenLine = { text: string; from: number | null }

export type WrittenTicket =
  | {
      ok: true
      title: string
      language: string
      lines: Readonly<Record<SheetPart, readonly WrittenLine[]>>
    }
  | {
      ok: false
      /** `no-agent`: this chat's agent can't write a text of its own. */
      reason: 'no-agent' | 'failed'
      message: string
    }
