import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { NativeChatMessage } from '#shared/native-chat/native-chat-types'
import {
  SHEET_PARTS,
  type ChatLine,
  type SheetLine,
  type SheetPart,
  type TicketSheet,
  type WriteTicketArgs,
  type WrittenLine,
  type WrittenTicket
} from '#shared/unfold/ticket-sheet'
import { asideTicket } from '../aside/aside-ticket'

const NO_LINES: TicketSheet['lines'] = { why: [], found: [], done: [], left: [] }

/** Unfold reads when a ticket is done from these words, so they follow the ticket and not the app. */
const HEADINGS: Record<string, Record<SheetPart, string>> = {
  en: { why: 'Why', found: 'Found', done: 'Done when', left: 'Left to do' },
  nl: { why: 'Waarom', found: 'Gevonden', done: 'Klaar wanneer', left: 'Nog te doen' }
}

export const headingsOf = ({ language }: TicketSheet): Record<SheetPart, string> =>
  HEADINGS[language.slice(0, 2)] ?? HEADINGS.en

export const doneHeading = (language: string): string =>
  (HEADINGS[language.slice(0, 2)] ?? HEADINGS.en).done

export const emptySheet = (): TicketSheet => ({
  title: '',
  language: '',
  lines: NO_LINES,
  out: [],
  upTo: '',
  at: Date.now()
})

export type NumberedChat = { ids: readonly string[]; lines: readonly ChatLine[] }

/** What was said in the chat, without what the agent did in between. */
export function numberedChat(messages: readonly NativeChatMessage[]): NumberedChat {
  const said = messages.flatMap(({ id, role, blocks }) => {
    const text = blocks
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n\n')
      .trim()
    return text && (role === 'user' || role === 'assistant')
      ? [{ id, line: { by: role === 'user' ? ('user' as const) : ('agent' as const), text } }]
      : []
  })
  return { ids: said.map(({ id }) => id), lines: said.map(({ line }) => line) }
}

const textsOf = (lines: readonly SheetLine[]): readonly string[] => lines.map(({ text }) => text)

export function writingOf(
  agent: string,
  chat: NumberedChat,
  { title, lines, out }: TicketSheet
): WriteTicketArgs {
  const written = (part: SheetPart): readonly string[] =>
    textsOf(lines[part].filter(({ own }) => !own))
  return {
    agent,
    chat: chat.lines,
    title,
    soFar: {
      why: written('why'),
      found: written('found'),
      done: written('done'),
      left: written('left')
    },
    own: SHEET_PARTS.flatMap((part) => textsOf(lines[part].filter(({ own }) => own))),
    out
  }
}

/** A line that stays keeps its place in the chat, so that it does not move on the screen either. */
function linesFrom(
  before: readonly SheetLine[],
  written: readonly WrittenLine[],
  chat: NumberedChat,
  out: ReadonlySet<string>
): readonly SheetLine[] {
  const own = before.filter((line) => line.own)
  const ownTexts = new Set(textsOf(own))
  const fresh = written
    .filter(({ text }) => !out.has(text) && !ownTexts.has(text))
    .map(({ text, from }): SheetLine => {
      const same = before.find((line) => line.text === text && !line.own)
      const source = from === null ? undefined : chat.ids[from - 1]
      return same ?? { id: createNonSecureContextUuid(), text, ...(source ? { from: source } : {}) }
    })
  return [...fresh, ...own]
}

/** The sheet with what the agent wrote: what the user wrote stays, and what they took out stays out. */
export function withWritten(
  sheet: TicketSheet,
  written: Extract<WrittenTicket, { ok: true }>,
  chat: NumberedChat,
  upTo: string
): TicketSheet {
  const out = new Set(sheet.out)
  const lines = (part: SheetPart): readonly SheetLine[] =>
    linesFrom(sheet.lines[part], written.lines[part], chat, out)
  return {
    ...sheet,
    title: sheet.ownTitle ? sheet.title : written.title || sheet.title,
    language: written.language || sheet.language,
    lines: { why: lines('why'), found: lines('found'), done: lines('done'), left: lines('left') },
    upTo,
    at: Date.now()
  }
}

/** The user's first message as a ticket, for a chat whose agent can't write one. */
export function sheetByHand(sheet: TicketSheet, chat: NumberedChat, upTo: string): TicketSheet {
  const at = chat.lines.findIndex(({ by }) => by === 'user')
  const first = chat.lines[at]
  if (!first || sheet.upTo) {
    return { ...sheet, upTo }
  }
  const { title, text } = asideTicket(first.text)
  return {
    ...sheet,
    title: sheet.title || title,
    lines: {
      ...sheet.lines,
      why: [
        ...sheet.lines.why,
        { id: createNonSecureContextUuid(), text: text || title, from: chat.ids[at], own: true }
      ]
    },
    upTo
  }
}

export function withLine(
  sheet: TicketSheet,
  part: SheetPart,
  id: string | null,
  words: string
): TicketSheet {
  const text = words.trim()
  const lines = sheet.lines[part]
  const before = lines.find((line) => line.id === id)
  if (!text || before?.text === text) {
    return sheet
  }
  const line: SheetLine = { ...before, id: id ?? createNonSecureContextUuid(), text, own: true }
  return {
    ...sheet,
    lines: {
      ...sheet.lines,
      [part]: before ? lines.map((one) => (one.id === id ? line : one)) : [...lines, line]
    },
    // Its first wording would come back beside the new one.
    out: before && !before.own ? [...sheet.out, before.text] : sheet.out
  }
}

export function withoutLine(sheet: TicketSheet, part: SheetPart, id: string): TicketSheet {
  const gone = sheet.lines[part].find((line) => line.id === id)
  return {
    ...sheet,
    lines: { ...sheet.lines, [part]: sheet.lines[part].filter((line) => line.id !== id) },
    out: gone && !gone.own ? [...sheet.out, gone.text] : sheet.out
  }
}

/** What an agent needs before it can go on with it. */
export const missingOf = ({ title, lines }: TicketSheet): readonly ('title' | 'why' | 'done')[] => [
  ...(title.trim() ? [] : ['title' as const]),
  ...(lines.why.length > 0 ? [] : ['why' as const]),
  ...(lines.done.length > 0 ? [] : ['done' as const])
]

const indented = (text: string): string => text.replace(/\n/g, '\n  ')

/** The sheet as the text of its ticket. `goesAlong` says where the work so far is. */
export function ticketText(sheet: TicketSheet, goesAlong: string): string {
  const headings = headingsOf(sheet)
  return [
    ...SHEET_PARTS.filter((part) => sheet.lines[part].length > 0).map((part) =>
      [
        `## ${headings[part]}`,
        '',
        ...sheet.lines[part].map(
          ({ text }) => `- ${part === 'done' ? '[ ] ' : ''}${indented(text)}`
        )
      ].join('\n')
    ),
    goesAlong
  ]
    .filter(Boolean)
    .join('\n\n')
}
