import { distinctLabels, sessionSubject } from '../agents/agent-list-row-text'
import { expect, it } from 'vitest'
import { instruction, personalSessions } from './project-session'
import { checkTicket, projectApi, projectOrigin } from './unfold-projects'

it('binds browser approval to the chosen HTTPS server and the exact device ticket', () => {
  const origin = projectOrigin('https://work.example/')
  expect(origin).toBe('https://work.example')
  expect(projectApi(origin, origin, '1')).toBe('https://work.example/android/v1')
  expect(projectApi(origin, origin, '0')).toBe(origin)
  expect(projectApi(origin, 'https://other.example', '1')).toBe(origin)
  for (const address of [
    'http://work.example',
    'https://other@work.example',
    'https://work.example/private'
  ]) {
    expect(() => projectOrigin(address)).toThrow()
  }
  const ticket = {
    code: 'abcdefghijkl',
    userCode: 'BCDF-GHJK',
    secret: 'x'.repeat(43),
    interval: 2,
    expiresIn: 600,
    url: 'https://work.example/api/auth/oidc?editor=abcdefghijkl'
  }
  expect(checkTicket(origin, ticket).userCode).toBe('BCDF-GHJK')
  expect(() =>
    checkTicket(origin, { ...ticket, url: ticket.url.replace('work.example', 'elsewhere.example') })
  ).toThrow()
  expect(() => checkTicket(origin, { ...ticket, code: 'mnopqrstuvwx' })).toThrow()
})

it('binds an instruction to the displayed project and execution generation and rejects busy sessions', () => {
  const row = {
    chat: 'one',
    holder: 'mac',
    epoch: 2,
    phase: 'active',
    delivery: 'idle',
    agent: 'codex',
    synced: 20,
    kind: 'local'
  }
  const session = personalSessions.parse({ protocol: 1, sessions: [row] }).sessions[0]!
  expect(instruction('p', session, 'operation', ' review ')).toEqual({
    version: 1,
    op: 'portable',
    protocol: 1,
    action: 'steer',
    id: 'p',
    epoch: 2,
    holder: 'mac',
    chat: 'one',
    operation: 'operation',
    text: 'review'
  })
  expect(instruction('p', { ...session, access: 'current' }, 'operation', 'review').access).toBe(
    'current'
  )
  expect(() =>
    instruction('p', { ...session, phase: 'restoring' }, 'operation', 'review')
  ).toThrow()
  expect(() =>
    instruction('p', { ...session, delivery: 'claimed' }, 'operation', 'review')
  ).toThrow()
  expect(() => personalSessions.parse({ protocol: 1, sessions: [{ ...row, epoch: 0 }] })).toThrow()
})

it('names working sessions by their subject and shows each location once', () => {
  const agent = {
    paneKey: 'chat:1',
    parentPaneKey: null,
    state: 'working' as const,
    agentType: 'codex',
    conversationName: ' Unfold + Ploeg ',
    displayName: 'Unfold + Ploeg',
    prompt: 'Check the release',
    taskTitle: 'Repair the Android navigation',
    lastAssistantMessage: null,
    toolName: null,
    toolInput: null,
    interrupted: false,
    stateStartedAt: 1,
    updatedAt: 2
  }
  const project = 'Unfold + Ploeg'
  expect(sessionSubject(agent, project, project)).toBe(agent.taskTitle)
  expect(sessionSubject({ ...agent, conversationName: 'Release notes' }, project, project)).toBe(
    'Release notes'
  )
  expect(sessionSubject({ ...agent, taskTitle: null }, project, project)).toBe(agent.prompt)
  expect(distinctLabels(project, ' unfold + ploeg ', null, 'main', 'Main')).toEqual([
    project,
    'main'
  ])
})
