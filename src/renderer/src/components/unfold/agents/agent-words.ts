import { create } from 'zustand'
import { errorMessage } from '#shared/errors/error-message'
import type { LookLine, SayTo, WorkLook } from '#shared/unfold/unfold-contract'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import { askUnfold } from '../connection/unfold-client'
import { readAnswer } from '../connection/use-unfold-answer'

type Sent = { id: string; at: number; text: string; underway: boolean }

export type AgentWords = {
  draft: string
  /** What the person said from here, also where Unfold's own record does not show it yet. */
  sent: readonly Sent[]
  busy: boolean
  /** What became of the last words, told for a moment. */
  passedOn: SayTo
  /** Why the last words did not arrive. */
  problem: string
}

const TOLD_MS = 8000

const NOTHING: AgentWords = { draft: '', sent: [], busy: false, passedOn: '', problem: '' }

const useWords = create<{ byId: Readonly<Record<string, AgentWords>> }>(() => ({ byId: {} }))

const wordsOf = (id: string): AgentWords => useWords.getState().byId[id] ?? NOTHING

const keep = (id: string, words: Partial<AgentWords>): void =>
  useWords.setState(({ byId }) => ({
    byId: { ...byId, [id]: { ...(byId[id] ?? NOTHING), ...words } }
  }))

export function useAgentWords(id: string): AgentWords {
  return useWords(({ byId }) => byId[id] ?? NOTHING)
}

export const writeToAgent = (id: string, draft: string): void => keep(id, { draft, problem: '' })

/**
 * Passes words on to the agents. They stand in the talk at once, and come back into the field when they
 * did not arrive. True when they did.
 */
export async function sayToAgent(
  { id, say, question }: Pick<WorkLook, 'id' | 'say' | 'question'>,
  text: string
): Promise<boolean> {
  const words = text.trim()
  if (!words || wordsOf(id).busy) {
    return false
  }
  const one: Sent = {
    id: createNonSecureContextUuid(),
    at: Date.now(),
    text: words,
    underway: true
  }
  const typed = wordsOf(id).draft.trim() === words
  keep(id, {
    busy: true,
    problem: '',
    passedOn: '',
    sent: [...wordsOf(id).sent, one],
    ...(typed ? { draft: '' } : {})
  })
  try {
    await askUnfold('work-say', { id, text: words, questionId: question?.id ?? '' })
    keep(id, {
      busy: false,
      passedOn: say,
      sent: wordsOf(id).sent.map((other) => (other === one ? { ...one, underway: false } : other))
    })
    setTimeout(() => {
      if (wordsOf(id).sent.at(-1)?.id === one.id) {
        keep(id, { passedOn: '' })
      }
    }, TOLD_MS)
    await readAnswer('work-look', { id }).catch(() => undefined)
    return true
  } catch (error) {
    keep(id, {
      busy: false,
      problem: errorMessage(error),
      sent: wordsOf(id).sent.filter((other) => other !== one),
      ...(typed ? { draft: wordsOf(id).draft || words } : {})
    })
    return false
  }
}

/** What happened, with the person's own words where Unfold's record does not have them. */
export function linesWithWords(look: WorkLook, words: AgentWords): LookLine[] {
  const known = look.lines.filter(({ kind, by }) => kind === 'told' && !by).map(({ text }) => text)
  const missing = words.sent.filter(({ text }) => {
    const at = known.indexOf(text)
    if (at === -1) {
      return true
    }
    known.splice(at, 1)
    return false
  })
  return missing.length === 0
    ? look.lines
    : [
        ...look.lines,
        ...missing.map(({ id, at, text, underway }): LookLine => ({
          id,
          at,
          kind: 'told',
          by: '',
          did: '',
          text,
          tone: 'neutral',
          running: underway,
          lines: null
        }))
      ].toSorted((a, b) => a.at - b.at)
}
