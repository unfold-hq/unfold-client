import { expect, test } from 'vitest'
import { readLeadResult } from './project-consultation'

const common = { agent: 'codex', question: 'What is left?' } as const
const chat = { title: 'Review', text: 'Checks passed. Review pending.' }
const pick = { index: 0, focus: 'Who needs to review?', reason: 'Review status' }

test('the model cannot add an unknown recipient or charge one chat twice', () => {
  const input = { ...common, kind: 'plan', chats: [chat] } as const
  const parse = (picks: unknown[]) =>
    readLeadResult({ ...input, chats: [chat] }, JSON.stringify({ picks }))
  expect(parse([pick])).toEqual({ kind: 'plan', picks: [pick] })
  expect(parse([pick, pick])).toEqual({ kind: 'unavailable' })
  expect(parse([{ ...pick, index: 1 }])).toEqual({ kind: 'unavailable' })
})

test('fabricated evidence and references to missing replies stay out of an answer', () => {
  const consult = { ...common, kind: 'consult', chat, focus: pick.focus } as const
  const parse = (quote: string) =>
    readLeadResult(consult, JSON.stringify({ answer: 'Pending', quote }))
  expect(parse('Review pending.').kind).toBe('reply')
  expect(parse('Approved.').kind).toBe('unavailable')
  const combine = (answer: string) =>
    readLeadResult(
      { ...common, kind: 'combine', replies: [chat, chat] },
      JSON.stringify({ answer })
    )
  expect(combine('Pending [1] [2]').kind).toBe('summary')
  expect(combine('Pending [1] [3]').kind).toBe('unavailable')
})

test('organization plans cannot invent project targets or rename closed chats', () => {
  const parse = (edits: unknown[], handoff?: unknown) =>
    readLeadResult(
      {
        ...common,
        kind: 'guide',
        history: [],
        folders: ['Work / Design'],
        chats: [{ ...chat, state: 'idle', folder: '', canRename: false }]
      },
      JSON.stringify({ answer: 'Review this', edits, handoff })
    )
  const handoff = { index: 0, prompt: 'Please review' }
  expect(parse([], handoff)).toMatchObject({ kind: 'guide', handoff })
  expect(parse([], { ...handoff, index: 1 })).toEqual({ kind: 'unavailable' })
  expect(parse([], { ...handoff, sessionId: 'outside' })).toEqual({ kind: 'unavailable' })
  const move = { index: 0, folder: 'Work / Design' }
  expect(parse([move]).kind).toBe('guide')
  for (const edits of [
    [move, move],
    [{ ...move, index: 1 }],
    [{ ...move, title: 'Another chat' }],
    [{ ...move, folder: '../Private' }],
    [{ ...move, sessionId: 'outside' }]
  ]) {
    expect(parse(edits)).toEqual({ kind: 'unavailable' })
  }
})

test('routing cannot manufacture instructions, repeat a fragment or target the originating chat', () => {
  const parse = (index: number, fragment: string) =>
    readLeadResult(
      {
        ...common,
        kind: 'route',
        question: 'Stay here. Fix login. Stay here.',
        chats: [chat, chat],
        source: 0
      },
      JSON.stringify({ action: 'forward', index, fragment })
    )
  expect(parse(1, 'Fix login.')).toEqual({ kind: 'forward', index: 1, fragment: 'Fix login.' })
  for (const result of [
    parse(0, 'Fix login.'),
    parse(2, 'Fix login.'),
    parse(1, 'Stay here.'),
    parse(1, 'login.'),
    parse(1, 'Fix'),
    parse(1, 'Delete login.')
  ]) {
    expect(result.kind).toBe('unavailable')
  }
})

test('proposed routes cannot drop conditions, inject text, or retarget unknown chats', () => {
  const guide = {
    ...common,
    kind: 'guide' as const,
    folders: [],
    history: [],
    chats: [{ ...chat, state: 'unverifiable', folder: '', canRename: false }]
  }
  const parse = (question: string, parts: unknown[], facts: unknown[] = []) =>
    readLeadResult({ ...guide, question }, JSON.stringify({ answer: 'Review', parts, facts }))
  const work = { text: 'Test export.', to: 0, reason: 'Previous test' }
  const here = { text: 'An idea.', to: 'here' }
  const prompt = 'An idea. Test export.'
  expect(parse(prompt, [here, work])).toMatchObject({ kind: 'guide', parts: [here, work] })
  for (const invalid of [
    [work],
    [work, here],
    [here, { ...work, to: 5 }],
    [here, { ...work, text: 'Deploy.' }],
    [here, work, work]
  ]) {
    expect(parse(prompt, invalid)).toMatchObject({ kind: 'guide', parts: [] })
  }
  expect(
    parse('Test export. Wacht tot mijn akkoord.', [
      work,
      { text: 'Wacht tot mijn akkoord.', to: 'here' }
    ])
  ).toMatchObject({ kind: 'guide', parts: [] })
  expect(parse('Do not test export.', [{ text: 'Do not test export.', to: 0 }])).toMatchObject({
    kind: 'guide',
    parts: []
  })
  const fact = { index: 0, statement: 'Review needed', quote: 'Review pending.' }
  expect(
    parse(prompt, [], [fact, { ...fact, quote: 'Fabricated' }, { ...fact, index: 9 }])
  ).toMatchObject({ kind: 'guide', facts: [fact] })
})
