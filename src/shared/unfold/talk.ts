import type { TicketRef } from './unfold-contract'

/** A ticket that is there already. */
export type PieceTicket = TicketRef & { identifier: string; title: string }

/** One thing somebody wants, cut out of everything they said. */
export type TalkPiece = {
  id: string
  title: string
  ownTitle?: true
  /** What was said about it, word for word. */
  said: readonly string[]
  /** When it is done; empty while nobody said so. */
  done: string
  ticket?: PieceTicket
  /** The user wants a ticket of its own for it, although one looks like it. */
  apart?: true
  /** It has its ticket, or its words stand on it, and only what came after that failed. */
  made?: TicketRef
}

/** Everything somebody said about a project, while it is not in the tracker yet. */
export type Talk = {
  words: string
  /** The language they speak, as a short code such as `nl`. */
  language: string
  pieces: readonly TalkPiece[]
  /** Sentences that ask for nothing, or that the user took out. */
  out: readonly string[]
  /** Sentences that changed after they got their piece. */
  changed: readonly string[]
  at: number
}

/** By the project's id in Unfold. */
export type Talks = Readonly<Record<string, Talk>>

/** Every number counts from 1 in the list it names. */
export type CutTalkArgs = {
  /** Who may cut, best first: the first that can write a text of its own does it, under the user's own account. */
  agents: readonly string[]
  said: readonly string[]
  /** The sentences that need a place. */
  fresh: readonly number[]
  pieces: readonly {
    title: string
    said: readonly number[]
    done: string
    ticket: number | null
  }[]
  tickets: readonly string[]
}

export type CutPiece = {
  /** Null for a new one. */
  piece: number | null
  /** Empty when the one it has still fits. */
  title: string
  said: readonly number[]
  done: string
  ticket: number | null
}

export type CutTalk =
  | {
      ok: true
      language: string
      pieces: readonly CutPiece[]
      out: readonly number[]
      /** Pieces the person took back. */
      dropped: readonly number[]
    }
  | { ok: false; reason: 'no-agent' | 'failed'; message: string }
