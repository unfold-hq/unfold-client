import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { CutTalk, CutTalkArgs, PieceTicket, Talk, TalkPiece } from '#shared/unfold/talk'
import { asideTicket } from '../aside/aside-ticket'
import { doneHeading } from '../ticket-sheet/sheet'
import { sentencesOf, wordsWithout } from './sentences'

export const EMPTY_TALK: Talk = {
  words: '',
  language: '',
  pieces: [],
  out: [],
  changed: [],
  at: 0
}

const saidIn = (words: string): readonly string[] => [
  ...new Set(sentencesOf(words).map(({ text }) => text))
]

/** The sentences that still need a place, in the order they were said. */
export function freshOf({ words, pieces, out, changed }: Talk): readonly string[] {
  const placed = new Set([...pieces.flatMap(({ said }) => said), ...out])
  for (const text of changed) {
    placed.delete(text)
  }
  return saidIn(words).filter((text) => !placed.has(text))
}

const hasWords = ({ said }: TalkPiece): boolean => said.length > 0

/** Sentences that were written over: the same number of others stands where they stood. */
function rewritten(before: readonly string[], after: readonly string[]): Map<string, string> {
  let from = 0
  while (from < Math.min(before.length, after.length) && before[from] === after[from]) {
    from += 1
  }
  let until = 0
  while (
    until < Math.min(before.length, after.length) - from &&
    before[before.length - 1 - until] === after[after.length - 1 - until]
  ) {
    until += 1
  }
  const old = before.slice(from, before.length - until)
  const next = after.slice(from, after.length - until)
  return new Map(
    old.length === next.length ? old.map((text, index) => [text, next[index] ?? text]) : []
  )
}

/** The user typed or talked on. A sentence they changed keeps its piece and is read again; a piece whose words are all gone goes too. */
export function withWords(talk: Talk, words: string): Talk {
  if (words === talk.words) {
    return talk
  }
  const after = saidIn(words)
  const there = new Set(after)
  const renamed = rewritten(saidIn(talk.words), after)
  const now = (texts: readonly string[]): readonly string[] => [
    ...new Set(
      texts
        .map((text) => (there.has(text) ? text : renamed.get(text)))
        .filter((text) => text !== undefined)
    )
  ]
  const placed = new Set([...talk.pieces.flatMap(({ said }) => said), ...talk.out])
  const changed = [...renamed]
    .filter(([old, text]) => old !== text && placed.has(old))
    .map(([, text]) => text)
  return {
    ...talk,
    words,
    pieces: talk.pieces.map((piece) => ({ ...piece, said: now(piece.said) })).filter(hasWords),
    out: now(talk.out),
    changed: [...new Set([...talk.changed.filter((text) => there.has(text)), ...changed])]
  }
}

export type Asked = {
  said: readonly string[]
  fresh: readonly string[]
  pieces: readonly TalkPiece[]
  tickets: readonly PieceTicket[]
}

export const askedOf = (talk: Talk, tickets: readonly PieceTicket[]): Asked => ({
  said: saidIn(talk.words),
  fresh: freshOf(talk),
  pieces: talk.pieces,
  tickets
})

/** What the agent reads, with every sentence, piece and ticket as its number. */
export function cuttingOf(
  { said, fresh, pieces, tickets }: Asked,
  agents: readonly string[]
): CutTalkArgs {
  const numberOf = (text: string): number => said.indexOf(text) + 1
  return {
    agents,
    said,
    fresh: fresh.map(numberOf),
    pieces: pieces.map(({ title, said: own, done, ticket }) => {
      const at = tickets.findIndex(
        ({ source, id }) => source === ticket?.source && id === ticket.id
      )
      return {
        title,
        said: own.map(numberOf).filter((number) => number > 0),
        done,
        ticket: at === -1 ? null : at + 1
      }
    }),
    tickets: tickets.map(({ identifier, title }) => [identifier, title].filter(Boolean).join(' '))
  }
}

const inOrder = (words: string, said: readonly string[]): readonly string[] => {
  const own = new Set(said)
  return saidIn(words).filter((text) => own.has(text))
}

const joinedDone = (...parts: readonly string[]): string =>
  [...new Set(parts.map((part) => part.trim()).filter(Boolean))].join('\n')

/** The talk with every sentence that was asked about in its place. What the user changed meanwhile stands. */
export function withCut(talk: Talk, asked: Asked, cut: Extract<CutTalk, { ok: true }>): Talk {
  const waiting = new Set(freshOf(talk))
  const settled = asked.fresh.filter((text) => waiting.has(text))
  const isSettled = new Set(settled)
  const textsOf = (numbers: readonly number[]): readonly string[] =>
    numbers.map((number) => asked.said[number - 1] ?? '').filter((text) => isSettled.has(text))
  const dropped = new Set(
    cut.dropped
      .map((number) => asked.pieces[number - 1])
      .map((piece) => (piece?.made ? '' : piece?.id))
  )
  const droppedWords = talk.pieces.filter(({ id }) => dropped.has(id)).flatMap(({ said }) => said)
  let pieces: TalkPiece[] = talk.pieces
    .filter(({ id }) => !dropped.has(id))
    .map((piece) => ({ ...piece, said: piece.said.filter((text) => !isSettled.has(text)) }))
  for (const found of cut.pieces) {
    const said = textsOf(found.said)
    const ticket = found.ticket === null ? undefined : asked.tickets[found.ticket - 1]
    const before = found.piece === null ? undefined : asked.pieces[found.piece - 1]?.id
    if (said.length === 0) {
      continue
    }
    if (pieces.some(({ id }) => id === before)) {
      pieces = pieces.map((piece) =>
        piece.id === before
          ? {
              ...piece,
              title: piece.ownTitle || !found.title ? piece.title : found.title,
              said: inOrder(talk.words, [...piece.said, ...said]),
              done: joinedDone(piece.done, found.done)
            }
          : piece
      )
    } else {
      pieces.push({
        id: createNonSecureContextUuid(),
        title: found.title || asideTicket(said[0] ?? '').title,
        said: inOrder(talk.words, said),
        done: found.done,
        ...(ticket ? { ticket } : {})
      })
    }
  }
  const leftOutWords = new Set([...droppedWords, ...textsOf(cut.out)])
  const given = new Set(pieces.flatMap(({ said }) => said))
  // An agent that forgets a sentence must not make a wish disappear.
  const forgotten = settled.filter((text) => !given.has(text) && !leftOutWords.has(text))
  const kept = [...pieces.filter(hasWords), ...forgotten.map(pieceOf)]
  const placed = new Set(kept.flatMap(({ said }) => said))
  return {
    ...talk,
    language: cut.language || talk.language,
    pieces: kept,
    out: inOrder(
      talk.words,
      [...talk.out, ...droppedWords, ...settled].filter((text) => !placed.has(text))
    ),
    changed: talk.changed.filter((text) => !isSettled.has(text))
  }
}

const pieceOf = (text: string): TalkPiece => ({
  id: createNonSecureContextUuid(),
  title: asideTicket(text).title,
  said: [text],
  done: ''
})

/** Every sentence without a place as a piece of its own, where no agent can cut. */
export function cutByHand(talk: Talk): Talk {
  const fresh = freshOf(talk)
  const known = new Set(talk.pieces.flatMap(({ said }) => said))
  return {
    ...talk,
    pieces: [...talk.pieces, ...fresh.filter((text) => !known.has(text)).map(pieceOf)],
    out: talk.out.filter((text) => !fresh.includes(text)),
    changed: []
  }
}

export const withPiece = (talk: Talk, id: string, change: Partial<TalkPiece>): Talk => ({
  ...talk,
  pieces: talk.pieces.map((piece) => (piece.id === id ? { ...piece, ...change } : piece))
})

/** One piece goes into another, which keeps its name and its ticket. */
export function joined(talk: Talk, from: string, into: string): Talk {
  const gone = talk.pieces.find(({ id }) => id === from)
  if (!gone || gone.made || from === into) {
    return talk
  }
  return {
    ...talk,
    pieces: talk.pieces
      .filter(({ id }) => id !== from)
      .map((piece) =>
        piece.id === into
          ? {
              ...piece,
              said: inOrder(talk.words, [...piece.said, ...gone.said]),
              done: joinedDone(piece.done, gone.done),
              ...(gone.ticket && !piece.ticket ? { ticket: gone.ticket } : {})
            }
          : piece
      )
  }
}

/** Every sentence of a piece becomes one of its own. The first keeps the name and the ticket. */
export function takenApart(talk: Talk, id: string): Talk {
  return {
    ...talk,
    pieces: talk.pieces.flatMap((piece) => {
      const [first = '', ...others] = piece.said
      return piece.id === id ? [{ ...piece, said: [first] }, ...others.map(pieceOf)] : [piece]
    })
  }
}

export function leftOut(talk: Talk, id: string): Talk {
  const gone = talk.pieces.find((piece) => piece.id === id)
  const pieces = talk.pieces.filter((piece) => piece.id !== id)
  const placed = new Set(pieces.flatMap(({ said }) => said))
  return {
    ...talk,
    pieces,
    out: inOrder(
      talk.words,
      [...talk.out, ...(gone?.said ?? [])].filter((text) => !placed.has(text))
    )
  }
}

export const broughtIn = (talk: Talk, text: string): Talk => ({
  ...talk,
  pieces: [...talk.pieces, pieceOf(text)],
  out: talk.out.filter((one) => one !== text)
})

/** A piece left for the tracker, and its words with it. With the last one goes what was left out. */
export function withoutSent(talk: Talk, id: string): Talk {
  const sent = talk.pieces.find((piece) => piece.id === id)
  const pieces = talk.pieces.filter((piece) => piece.id !== id)
  const placed = new Set(pieces.flatMap(({ said }) => said))
  const gone = new Set([
    ...(sent?.said ?? []).filter((text) => !placed.has(text)),
    ...(pieces.length === 0 ? talk.out : [])
  ])
  return {
    ...talk,
    words: wordsWithout(talk.words, gone),
    pieces,
    out: talk.out.filter((text) => !gone.has(text)),
    changed: talk.changed.filter((text) => !gone.has(text))
  }
}

/** The ticket this piece goes on; undefined when it gets one of its own. */
export const ticketOf = ({ ticket, apart }: TalkPiece): PieceTicket | undefined =>
  apart ? undefined : ticket

export const saidText = ({ said }: TalkPiece): string => said.join(' ')

/** What the tracker gets: the words as they were said, and when it is done. */
export function pieceText(piece: TalkPiece, language: string): string {
  const done = piece.done
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => `- [ ] ${line.trim()}`)
  return [
    saidText(piece),
    done.length > 0 ? `## ${doneHeading(language)}\n\n${done.join('\n')}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
}
