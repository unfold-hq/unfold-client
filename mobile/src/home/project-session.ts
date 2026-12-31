import { z } from 'zod'
import { askService } from '../account/service-request'
import { AccessLost, projectApi, type Credential } from './unfold-projects'

const identifier = z.string().min(1).max(160)
const session = z.object({
  chat: identifier,
  holder: identifier,
  access: identifier.optional(),
  epoch: z.number().int().positive(),
  phase: z.enum(['active', 'stopping', 'restoring']),
  delivery: z.enum(['idle', 'waiting', 'claimed', 'blocked']),
  agent: identifier,
  synced: z.number().nonnegative(),
  kind: z.enum(['local', 'kubernetes'])
})
export type PersonalSession = z.infer<typeof session>
export const personalSessions = z.object({ protocol: z.literal(1), sessions: z.array(session) })

const detail = z.object({
  project: z.object({
    id: identifier,
    tenant: identifier,
    goal: z.string(),
    brief: z.string(),
    targets: z.array(z.string()),
    team: z.string()
  }),
  work: z.array(
    z.object({ id: identifier, title: z.string(), state: z.string(), repository: z.string() })
  ),
  workError: z.string(),
  started: z.number()
})

export function instruction(id: string, row: PersonalSession, operation: string, input: string) {
  const text = input.trim()
  if (row.phase !== 'active' || row.delivery !== 'idle' || !text || text.length > 12000) {
    throw new Error('Instruction unavailable.')
  }
  return {
    version: 1,
    op: 'portable',
    protocol: 1,
    action: 'steer',
    id,
    chat: row.chat,
    holder: row.holder,
    ...(row.access ? { access: row.access } : {}),
    epoch: row.epoch,
    operation,
    text
  }
}

export class ProjectUnavailable extends Error {}

function verify(status: number | null) {
  if (status === 401) {
    throw new AccessLost()
  }
  if (status === 403 || status === 404) {
    throw new ProjectUnavailable()
  }
}

async function portable(account: Credential, body: object, signal: AbortSignal) {
  const reply = await askService(projectApi(account.origin) + '/api/desktop-chats', {
    signal,
    accessToken: account.token,
    unfoldRequest: true,
    body
  })
  return reply
}

export async function inspectProject(
  account: Credential,
  project: { id: string; tenant: string },
  signal: AbortSignal
) {
  const { id, tenant } = project
  const result = await askService(
    projectApi(account.origin) + '/api/client-projects/' + encodeURIComponent(id),
    {
      accessToken: account.token,
      signal
    }
  )
  verify(result.status)
  if (result.status !== 200) {
    throw new Error('Project unavailable.')
  }
  const data = detail.parse(result.body)
  if (data.project.id !== id || data.project.tenant !== tenant) {
    throw new ProjectUnavailable()
  }
  const reply = await portable(
    account,
    { version: 1, op: 'portable', protocol: 1, action: 'sessions', id },
    signal
  )
  if (reply.status !== 404) {
    verify(reply.status)
  }
  const parsed = personalSessions.safeParse(reply.body)
  return {
    ...data,
    sessions: reply.status === 200 && parsed.success ? parsed.data.sessions : undefined
  }
}

export async function sendInstruction(
  account: Credential,
  body: ReturnType<typeof instruction>,
  signal: AbortSignal
) {
  const reply = await portable(account, body, signal)
  verify(reply.status)
  if (reply.status === 409) {
    return 'conflict'
  }
  const receipt = z
    .object({
      appliedEpoch: z.number(),
      pending: z.string().optional(),
      holder: identifier,
      epoch: z.number()
    })
    .safeParse(reply.body)
  if (reply.status !== 200 || !receipt.success) {
    return 'unknown'
  }
  if (
    receipt.data.appliedEpoch !== body.epoch ||
    receipt.data.epoch !== body.epoch ||
    receipt.data.holder !== body.holder ||
    receipt.data.pending !== body.operation
  ) {
    return 'unknown'
  }
  return 'received'
}

const history = z.object({
  truncated: z.boolean(),
  entries: z.array(
    z.object({
      id: identifier,
      kind: z.enum(['prompt', 'reply']),
      text: z.string(),
      partial: z.boolean()
    })
  ),
  messages: z.array(z.object({ id: identifier, state: z.string(), text: z.string() }))
})

export async function readSession(
  account: Credential,
  id: string,
  row: PersonalSession,
  signal: AbortSignal
) {
  if (!row.access) {
    throw new ProjectUnavailable()
  }
  const reply = await portable(
    account,
    {
      version: 1,
      op: 'portable',
      protocol: 1,
      action: 'history',
      id,
      chat: row.chat,
      holder: row.holder,
      access: row.access
    },
    signal
  )
  verify(reply.status)
  if (reply.status !== 200) {
    throw new Error('History unavailable.')
  }
  return history.parse(reply.body)
}
