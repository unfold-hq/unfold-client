import { z } from 'zod'
import { cleanCloudServiceOrigin } from '../../../src/shared/network/cloud-service-url'
import { askService } from '../account/service-request'

export function projectOrigin(input: string) {
  const origin = cleanCloudServiceOrigin(input, false)
  if (!origin || new URL(input.trim()).username || new URL(input.trim()).password) {
    throw new Error('Enter an HTTPS origin without credentials.')
  }
  return origin
}

function configuredProjects() {
  const input = process.env.EXPO_PUBLIC_UNFOLD_PROJECTS_ORIGIN
  if (!input) {
    return undefined
  }
  try {
    return projectOrigin(input)
  } catch {
    return undefined
  }
}

export const projectsOrigin = configuredProjects()
export function projectApi(
  origin: string,
  configured = projectsOrigin,
  gateway = process.env.EXPO_PUBLIC_UNFOLD_ANDROID_GATEWAY
) {
  return gateway === '1' && origin === configured ? origin + '/android/v1' : origin
}

const ticket = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{12}$/),
  userCode: z.string().regex(/^[A-Z]{4}-[A-Z]{4}$/),
  secret: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  interval: z.number().int().min(1).max(60),
  expiresIn: z.number().positive().max(600),
  url: z.string()
})
const token = z.string().regex(/^vle_[A-Za-z0-9_-]{43}$/)
export const credential = z.object({ origin: z.string().transform(projectOrigin), token })
export type Credential = z.infer<typeof credential>

export function checkTicket(origin: string, value: unknown) {
  const result = ticket.parse(value)
  if (result.url !== origin + '/api/auth/oidc?editor=' + result.code) {
    throw new Error('Unexpected approval address.')
  }
  return result
}

export async function begin(input: string, signal: AbortSignal) {
  const origin = projectOrigin(input)
  const response = await askService(projectApi(origin) + '/api/auth/editor', {
    body: { client: 'android' },
    signal
  })
  if (response.status !== 200) {
    throw new Error('Cannot start sign-in.')
  }
  const request = checkTicket(origin, response.body)
  return { ...request, origin, deadline: Date.now() + request.expiresIn * 1000 }
}

export async function approved(request: Awaited<ReturnType<typeof begin>>, signal: AbortSignal) {
  while (!signal.aborted && Date.now() < request.deadline) {
    await new Promise((resolve) => setTimeout(resolve, request.interval * 1000))
    if (signal.aborted || Date.now() >= request.deadline) {
      break
    }
    const response = await askService(
      projectApi(request.origin) + '/api/auth/editor/' + request.code,
      {
        body: { secret: request.secret },
        signal
      }
    )
    if (response.status === 202 || response.status === 429 || response.status === null) {
      continue
    }
    if (response.status !== 200) {
      break
    }
    const ready = z.object({ status: z.literal('ready'), token }).parse(response.body)
    return { origin: request.origin, token: ready.token }
  }
  throw new Error('Approval expired or denied.')
}

const projects = z.object({
  tenants: z.array(
    z.object({
      tenant: z.string(),
      projects: z.array(z.object({ id: z.string().min(1), name: z.string() }))
    })
  )
})
const directory = z.object({
  protocol: z.literal(1),
  hosts: z.array(
    z.object({ project: z.string(), kind: z.enum(['local', 'kubernetes']), seen: z.number() })
  )
})

async function personalHosts(account: Credential, signal: AbortSignal) {
  const response = await askService(projectApi(account.origin) + '/api/desktop-chats', {
    signal,
    accessToken: account.token,
    unfoldRequest: true,
    body: { version: 1, op: 'portable', protocol: 1, action: 'directory' }
  })
  if (response.status === 401) {
    throw new AccessLost('Access expired.')
  }
  if (response.status === 403) {
    throw new Error('Project access refused.')
  }
  const parsed = directory.safeParse(response.body)
  return response.status === 200 && parsed.success ? parsed.data.hosts : []
}

export class AccessLost extends Error {}
export async function listProjects(account: Credential, signal: AbortSignal) {
  const reply = await askService(projectApi(account.origin) + '/api/client-projects', {
    accessToken: account.token,
    signal
  })
  if (reply.status === 401) {
    throw new AccessLost('Access expired.')
  }
  if (reply.status !== 200) {
    throw new Error('Cannot read projects.')
  }
  const hosts = await personalHosts(account, signal)
  return projects.parse(reply.body).tenants.flatMap((group) =>
    group.projects.map((project) => ({
      ...project,
      tenant: group.tenant,
      hosts: hosts.filter((host) => host.project === project.id)
    }))
  )
}

export async function forget(account: Credential) {
  const response = await askService(projectApi(account.origin) + '/api/logout', {
    accessToken: account.token,
    unfoldRequest: true,
    body: {}
  })
  if (response.status !== 200 && response.status !== 401) {
    throw new Error('Cannot confirm remote sign-out.')
  }
}
