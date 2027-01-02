import { accessChanges, missingLines, missingTools, schedule } from './lead-admission'
import { test, expect } from 'vitest'
import {
  blankBook,
  prepareAssignments,
  changed,
  job,
  packet,
  ready,
  receipt,
  sameDestination,
  type Job,
  type Destination
} from './lead-book'
import { assignmentTexts, matchingTitles, statusQuestion } from './lead-intent'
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

test('a condition cannot be dropped from the edited assignment or bypassed by retargeting', () => {
  const original = job('Test de export. Wacht tot mijn akkoord.', target)
  expect(ready(blankBook(), original)).toBe(true)
  expect(ready(blankBook(), { ...original, text: 'Test de export.', to: 'new' })).toBe(false)
  expect(
    ready(blankBook(), {
      ...job('Run the tests only after approval', other),
      text: 'Run the tests'
    })
  ).toBe(false)
})

test('two drafts in one selection cannot both consume the last shared slot or reservation', () => {
  const a = { ...job('Export', target), estimate: '0.50', rank: 3, selected: true }
  const b = {
    ...job('Preview', other),
    estimate: '0.60',
    rank: 1,
    selected: true,
    resource: 'Preview'
  }
  const c = {
    ...job('Review', { ...target, session: 'third' }),
    estimate: '0.40',
    rank: 2,
    selected: true
  }
  const book = { ...blankBook(), jobs: [a, b, c] }
  expect(schedule(book).map((p) => [p.row.text, p.admitted, p.total])).toEqual([
    ['Preview', true, 60],
    ['Review', true, 100],
    ['Export', false, 150]
  ])
  expect(schedule({ ...book, limit: 3, budget: '1.49' })[2].over).toBe(true)
  expect(schedule({ ...book, jobs: [b, { ...c, resource: ' preview ' }] })[1].admitted).toBe(false)
  expect(schedule({ ...book, budget: '1', jobs: [{ ...a, estimate: '' }] })[0]).toMatchObject({
    admitted: false,
    total: null
  })
  expect(ready(book, { ...a, joined: b.id })).toBe(false)
})

test('an omitted rule, different authority or disconnected tool cannot pass the original check', () => {
  const access = { modes: ['mode=ask'], tools: ['deploy.read'], folder: '/work', epoch: 'e1' }
  const row = {
    ...job('Test output\nKeep files intact', target),
    access,
    tools: 'deploy.read',
    browser: true
  }
  expect(missingLines(row, packet(row).replace('\nKeep files intact', ''))).toEqual([
    'Keep files intact'
  ])
  expect(missingTools(row, ['deploy.read', 'fake_browser'])).toEqual(['browser_navigate'])
  expect(missingTools(row, ['browser_navigate'])).toEqual(['deploy.read'])
  expect(accessChanges(access, { ...access, modes: ['mode=auto'], epoch: 'e2' })).toEqual([
    'session',
    'mode=ask',
    'mode=auto'
  ])
})

test('only independent, unconditional commands can start chats', () => {
  const first =
    "Let's completely go over and make the best possible implementation of renovate. Look at the different profiles / configs on it."
  expect(assignmentTexts(`${first} Same for semantic releases.`)).toEqual([
    first,
    "Let's completely go over and make the best possible implementation of semantic releases. Look at the different profiles / configs on it."
  ])
  expect(
    assignmentTexts(
      'Review our Renovate setup against the shared profiles and improve it. Do the same for semantic-release.'
    )
  ).toEqual([
    'Review our Renovate setup against the shared profiles and improve it.',
    'Review our semantic-release setup against the shared profiles and improve it.'
  ])
  for (const constraint of [
    ' Wait for my approval.',
    ' Wacht tot mijn akkoord.',
    ' Do not start.',
    ' What would it cost?',
    ' Only brainstorm.',
    ' Maybe.'
  ]) {
    expect(assignmentTexts(`Update Renovate.${constraint}`)).toEqual([])
  }
  expect(assignmentTexts('Should we update Renovate?')).toEqual([])
  expect(statusQuestion('What’s waiting on me?')).toBe(true)
  expect(
    matchingTitles('Update semantic releases.', [
      'Renovate',
      'semantic-release',
      'Release workflow'
    ])
  ).toEqual({ exact: [1], related: [2] })
})

test('repeating a split request cannot send the accepted or uncertain parts twice', () => {
  const jobs: Job[] = [
    { ...job('Update rules.', target), state: 'accepted' },
    { ...job('Review config.', 'new'), state: 'uncertain' }
  ]
  const batch = prepareAssignments({ ...blankBook(), jobs }, [
    job('Update rules.', 'new'),
    job('Review config.'),
    job('Check release.', 'new')
  ])
  expect(batch.added.map((j) => j.text)).toEqual(['Check release.'])
  expect(batch.jobs).toHaveLength(3)
})
