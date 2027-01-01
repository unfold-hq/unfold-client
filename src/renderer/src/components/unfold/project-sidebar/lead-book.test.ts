import { test, expect } from 'vitest'
import {
  blankBook,
  changed,
  job,
  packet,
  ready,
  receipt,
  sameDestination,
  type Job,
  type Destination
} from './lead-book'
import { directRequest } from './lead-request'
const target: Destination = {
  key: 'a',
  host: 'local',
  agent: 'codex',
  session: 'session',
  workspace: 'web',
  label: 'Export'
}
const other = { ...target, session: 'session-2', key: 'b' }
test('an uncertain send survives restart and cannot accidentally run twice', () => {
  const first: Job = {
    ...job('Check export', target),
    state: 'uncertain',
    sentAt: 1,
    resource: ' Test slot '
  }
  const book = JSON.parse(JSON.stringify({ ...blankBook(), jobs: [first] }))
  expect(ready(book, book.jobs[0])).toBe(false)
  expect(ready(book, job('Check export', target))).toBe(false)
  expect(ready(book, { ...job('Retry', other), resource: 'test slot' })).toBe(false)
  expect(ready(book, job('Test', other))).toBe(true)
  expect(ready({ ...book, limit: 1 }, job('Test', other))).toBe(false)
})
test('receipt binds both the original text and selected version to the user turn', () => {
  const row = job('Check export', target)
  row.context = [{ key: 'a', title: 'Spec', revision: 1, text: 'Use CSV' }]
  const text = packet(row)
  const lines = [
    { by: 'agent', text },
    { by: 'user', text },
    { by: 'agent', text: 'Failed' },
    { by: 'user', text: 'Unrelated' },
    { by: 'agent', text: 'Passed' }
  ]
  expect(receipt(row, lines)).toEqual({ reply: 'Failed' })
  expect(receipt(row, [lines[0]])).toBeUndefined()
  expect(receipt({ ...row, context: [] }, lines)).toBeUndefined()
  expect(receipt({ ...row, text: 'Release' }, lines)).toBeUndefined()
})
test('a stale version, duplicate title or new host cannot inherit a destination', () => {
  const rows = [
    { line: target, title: 'Export' },
    { line: other, title: 'Export' }
  ]
  expect(directRequest('Stuur naar Export: Test', rows)?.line).toBeUndefined()
  expect(directRequest('Tell Export: Test', rows.slice(0, 1))?.line).toBe(target)
  expect(sameDestination(target, { ...target, label: 'Renamed' })).toBe(true)
  expect(sameDestination(target, { ...target, host: 'remote' })).toBe(false)
  expect(sameDestination(target, other)).toBe(false)
  const input = { key: 'spec', note: 'spec', title: 'Specification', revision: 1 }
  const v = { at: 1, text: 'a', inputs: [] }
  expect(changed([input], [{ id: 'spec', title: 'Spec', versions: [v, v] }], [])).toEqual([input])
  expect(changed([input], [], [])).toEqual([input])
})
test('only checked dependencies can release a draft, within the estimated total and with explicit tool confirmation', () => {
  const first: Job = { ...job('Test', target), state: 'verified', sentAt: 1, estimate: '1,10' }
  const book = { ...blankBook(), jobs: [first], budget: '1.40' }
  const next = { ...job('Document', other), after: first.id, estimate: '0.30' }
  expect(ready(book, next)).toBe(true)
  expect(ready(book, { ...next, estimate: '0.31' })).toBe(false)
  expect(ready(book, { ...next, estimate: '' })).toBe(false)
  expect(ready(book, { ...next, requirement: 'Browser' })).toBeFalsy()
  expect(ready(book, { ...next, requirement: 'Browser', confirmed: true })).toBe(true)
  expect(ready({ ...book, jobs: [{ ...first, state: 'closed' }] }, next)).toBe(false)
  expect(ready({ ...book, jobs: [] }, next)).toBe(false)
})
