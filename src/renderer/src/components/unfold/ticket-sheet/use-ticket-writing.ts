import { useEffect } from 'react'
import { create } from 'zustand'
import type { WrittenTicket } from '#shared/unfold/ticket-sheet'
import type { OpenChat } from './open-chats'
import { numberedChat, sheetByHand, withWritten, writingOf } from './sheet'
import { keepSheet, readSheet, useSheet } from './sheets'
import { whyNot } from './why-not'

/** The chat rests this long before it is written down, so that a quick next message counts too. */
const REST_MS = 700

export type Writing = {
  upTo: string
  state: 'writing' | 'failed' | 'by-hand'
  message: string
}

const useWritings = create<{ bySession: Readonly<Record<string, Writing>> }>(() => ({
  bySession: {}
}))

const running = new Map<string, Promise<void>>()

const settle = (sessionId: string, writing: Writing | null): void =>
  useWritings.setState(({ bySession }) => {
    const { [sessionId]: _before, ...others } = bySession
    return { bySession: writing ? { ...others, [sessionId]: writing } : others }
  })

async function write({ sessionId, agent, messages, upTo }: OpenChat): Promise<void> {
  const chat = numberedChat(messages())
  if (chat.lines.length === 0) {
    return
  }
  settle(sessionId, { upTo, state: 'writing', message: '' })
  const answer: WrittenTicket = await (
    window.api.unfold?.writeTicket(writingOf(agent, chat, readSheet(sessionId))) ??
    Promise.resolve({ ok: false as const, reason: 'no-agent' as const, message: '' })
  ).catch((error: unknown) => ({
    ok: false,
    reason: 'failed',
    message: whyNot(error)
  }))
  // The user may have written in it in the meantime.
  const sheet = readSheet(sessionId)
  if (answer.ok) {
    keepSheet(sessionId, withWritten(sheet, answer, chat, upTo))
    settle(sessionId, null)
  } else if (answer.reason === 'no-agent') {
    keepSheet(sessionId, sheetByHand(sheet, chat, upTo))
    settle(sessionId, { upTo, state: 'by-hand', message: '' })
  } else {
    settle(sessionId, { upTo, state: 'failed', message: answer.message })
  }
}

/** Puts down what the chat came to. One at a time for each chat: whoever asks while it writes waits for that. */
export async function writeTicket(chat: OpenChat): Promise<void> {
  const { sessionId } = chat
  const now = running.get(sessionId) ?? write(chat).finally(() => running.delete(sessionId))
  running.set(sessionId, now)
  await now
}

/** Keeps the sheet up with the chat for as long as it is on the screen. */
export function useTicketWriting(chat: OpenChat): Writing | null {
  const { sessionId, working, upTo } = chat
  const written = useSheet(sessionId).upTo
  const writing = useWritings(({ bySession }) => bySession[sessionId] ?? null)
  const behind = upTo !== '' && upTo !== written && !working
  const busy = writing?.state === 'writing'
  const gaveUp = writing?.state === 'failed' && writing.upTo === upTo
  useEffect(() => {
    if (!behind || busy || gaveUp) {
      return
    }
    const soon = setTimeout(() => void writeTicket(chat), REST_MS)
    return () => clearTimeout(soon)
  }, [chat, behind, busy, gaveUp])
  return writing
}
