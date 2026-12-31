import { z } from 'zod'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { WriteTicketArgs, WrittenTicket } from '#shared/unfold/ticket-sheet'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { askSmallModel, type SmallModelDeps } from './ask-small-model'
import { readTicket, TICKET_INSTRUCTION, ticketPrompt } from './ticket-writing'

const argsSchema = lazyZodSchema(() => {
  const lines = z.array(z.string().max(4_000)).max(200)
  return z
    .object({
      agent: z.string().min(1).max(64),
      chat: z
        .array(z.object({ by: z.enum(['user', 'agent']), text: z.string() }))
        .min(1)
        .max(2_000),
      title: z.string().max(400),
      soFar: z.object({ why: lines, found: lines, done: lines, left: lines }).strict(),
      own: lines,
      out: lines
    })
    .strict()
})

async function writeTicket(
  { agent, chat, ...sheet }: WriteTicketArgs,
  deps: SmallModelDeps
): Promise<WrittenTicket> {
  const answer = await askSmallModel(
    {
      agents: [agent],
      instruction: TICKET_INSTRUCTION,
      prompt: ticketPrompt({ chat, ...sheet }),
      makes: 'ticket'
    },
    deps
  )
  if (!answer.ok) {
    return answer
  }
  const ticket = readTicket(answer.text, chat.length)
  return ticket ? { ok: true, ...ticket } : { ok: false, reason: 'failed', message: '' }
}

export function registerTicketWriterHandlers(deps: SmallModelDeps, ipc: IpcHandleRegistrar): void {
  ipc.handle('unfold:write-ticket', (_event, args: unknown) =>
    writeTicket(argsSchema.parse(args), deps)
  )
}
