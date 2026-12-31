import { useCallback, useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { useShallow } from '@/store/shallow'
import { errorMessage } from '#shared/errors/error-message'
import type { UnfoldInput, UnfoldOutput, UnfoldRequestName } from '#shared/unfold/unfold-bridge'
import { askUnfold } from './unfold-client'

type Answer = { output?: unknown; problem?: string }

const useAnswers = create<{ byKey: Readonly<Record<string, Answer>> }>(() => ({ byKey: {} }))
const reading = new Map<string, Promise<void>>()

const keyOf = (name: string, input: unknown): string => `${name} ${JSON.stringify(input)}`

const keep = (key: string, answer: Answer): void =>
  useAnswers.setState(({ byKey }) => ({ byKey: { ...byKey, [key]: answer } }))

/** Puts an answer in place that arrived another way, such as a push or what a change gave back. */
export function keepAnswer<K extends UnfoldRequestName>(
  name: K,
  input: UnfoldInput<K>,
  output: UnfoldOutput<K>
): void {
  keep(keyOf(name, input), { output })
}

/** Reads an answer again and puts it in place for everything that shows it. */
export async function readAnswer<K extends UnfoldRequestName>(
  name: K,
  input: UnfoldInput<K>
): Promise<UnfoldOutput<K>> {
  const key = keyOf(name, input)
  await readOnce(key, name, input)
  const { output, problem } = useAnswers.getState().byKey[key] ?? {}
  if (problem) {
    throw new Error(problem)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the key holds `name`, so only its own output is kept under it.
  return output as UnfoldOutput<K>
}

/** The answer that is there already, without asking for it. */
export function useKeptAnswer<K extends UnfoldRequestName>(
  name: K,
  input: UnfoldInput<K> | null
): UnfoldOutput<K> | undefined {
  const key = input === null ? null : keyOf(name, input)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the key holds `name`, so only its own output is kept under it.
  return useAnswers(({ byKey }) => (key === null ? undefined : byKey[key]?.output)) as
    | UnfoldOutput<K>
    | undefined
}

/** The answers that are there already, one for every input. */
export function useKeptAnswers<K extends UnfoldRequestName>(
  name: K,
  inputs: readonly UnfoldInput<K>[]
): (UnfoldOutput<K> | undefined)[] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every key holds `name`, so only its own output is kept under it.
  return useAnswers(
    useShallow(({ byKey }) => inputs.map((input) => byKey[keyOf(name, input)]?.output))
  ) as (UnfoldOutput<K> | undefined)[]
}

/** The first answer that is there already and fits. */
export function useFittingAnswer<K extends UnfoldRequestName>(
  name: K,
  fits: (output: UnfoldOutput<K>) => boolean
): UnfoldOutput<K> | undefined {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only what is kept under `name` is looked at.
  return useAnswers(({ byKey }) =>
    Object.entries(byKey)
      .filter(([key, { output }]) => output && key.startsWith(`${name} `))
      .map(([, { output }]) => output as UnfoldOutput<K>)
      .find(fits)
  )
}

async function read(key: string, name: UnfoldRequestName, input: unknown): Promise<void> {
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: `input` was built with `name`'s own input type by keyOf's callers.
    const ask = askUnfold as (name: UnfoldRequestName, input: unknown) => Promise<unknown>
    keep(key, { output: await ask(name, input) })
  } catch (error) {
    // What was read before stays on screen under the problem.
    keep(key, { ...useAnswers.getState().byKey[key], problem: errorMessage(error) })
  } finally {
    reading.delete(key)
  }
}

/** Whoever asks while it is being read waits for that answer. */
async function readOnce(key: string, name: UnfoldRequestName, input: unknown): Promise<void> {
  const running = reading.get(key) ?? read(key, name, input)
  reading.set(key, running)
  await running
}

export type UnfoldRead<K extends UnfoldRequestName> = {
  output: UnfoldOutput<K> | undefined
  problem: string
  again: () => Promise<void>
}

/**
 * One answer of Unfold, shared by everything that shows it. The last answer stands while a newer one
 * is read: on mount, when `revision` changes, and on `again`. A null input asks nothing.
 */
export function useUnfoldAnswer<K extends UnfoldRequestName>(
  name: K,
  input: UnfoldInput<K> | null,
  revision = ''
): UnfoldRead<K> {
  const key = input === null ? null : keyOf(name, input)
  const answer = useAnswers(({ byKey }) => (key === null ? undefined : byKey[key]))
  const again = useCallback(async () => {
    if (key === null) {
      return
    }
    const written = key.slice(name.length + 1)
    // A request that takes nothing has no JSON of its own.
    const asked: unknown = written === 'undefined' ? undefined : JSON.parse(written)
    await readOnce(key, name, asked)
  }, [key, name])
  useEffect(() => {
    void again()
  }, [again, revision])
  return useMemo(
    () => ({
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the key holds `name`, so only its own output is kept under it.
      output: answer?.output as UnfoldOutput<K> | undefined,
      problem: answer?.problem ?? '',
      again
    }),
    [answer, again]
  )
}
