import { z } from 'zod'
import { askUnfold } from '../connection/unfold-client'
import { getConsentState } from '@/diagnostics/telemetry/telemetry'

export const binding = z.object({
  id: z.string(),
  workspace: z.string(),
  generation: z.string(),
  profile: z.string(),
  worktree: z.string(),
  instance: z.string(),
  host: z.string(),
  server: z.string()
})
export type Binding = z.infer<typeof binding>
export const status = z.object({
  version: z.literal(1),
  personal: z
    .object({
      protocol: z.literal(1),
      registered: z.boolean(),
      mobileSharing: z.literal(1).optional(),
      hosts: z.array(z.object({ kind: z.enum(['local', 'kubernetes']), seen: z.number() }))
    })
    .optional()
    .catch(undefined),
  generation: z.string().optional(),
  page: z.string().url(),
  offers: z.array(z.object({ team: z.string(), model: z.string() })),
  chats: z.array(
    z.object({
      session: z.string(),
      chat: z.string(),
      agent: z.string(),
      team: z.string(),
      model: z.string(),
      sequence: z.number(),
      revision: z.number(),
      pending: z.string().optional(),
      requested: z.boolean().optional()
    })
  )
})
export type Status = z.infer<typeof status>
export const conversation = z.object({
  access: z.string().optional(),
  shareRevision: z.number().optional(),
  portable: z.boolean().optional(),
  chat: z.string(),
  revision: z.number(),
  model: z.string(),
  entries: z.array(
    z.object({ id: z.string(), kind: z.string(), text: z.string(), partial: z.boolean() })
  ),
  messages: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      state: z.string(),
      error: z.string().optional(),
      revision: z.number()
    })
  )
})
export type Conversation = z.infer<typeof conversation>
export function request(
  link: Pick<Binding, 'workspace' | 'id'> & Partial<Pick<Binding, 'generation' | 'server'>>,
  op: string,
  fields: Record<string, unknown> = {}
) {
  return askUnfold('desktop-chats', {
    ...fields,
    version: 1,
    op,
    workspace: link.workspace,
    id: link.id,
    server: link.server,
    generation: link.generation
  })
}
export async function analytics() {
  return (await getConsentState().catch(() => null))?.effective === 'enabled'
}
const key = 'unfold-linked-chat-workspaces-v1'
export function bindings(): Binding[] {
  try {
    return z.array(binding).parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}
export function keep(link: Binding, enabled: boolean) {
  const others = bindings().filter(
    (b) => b.profile !== link.profile || b.worktree !== link.worktree
  )
  localStorage.setItem(key, JSON.stringify(enabled ? [...others, link] : others))
}
export async function opaque(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}
export function matches(link: Binding, value: Status) {
  return link.generation === value.generation && link.server === value.page
}
