import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { resolveWorkspaceTextAgent } from '#shared/source-control/ai/generation/commit-message-agent-spec'
import {
  resolveSidecarCliModel,
  resolveSidecarLowEffort
} from '../native-chat/prompt-suggestions/prompt-suggestion-sidecar-cli-env'
import { runGenerationRequest } from '../text-generation/agent-generation-request'
import {
  prepareLocalCommitMessageAgentEnv,
  type CommitMessageAgentEnvironmentResolvers
} from '../text-generation/execution/commit-message-agent-environment'
import { spawnSourceControlAgent } from '../text-generation/execution/source-control-agent-launch'

export type SmallModelDeps = {
  getSettings: () => GlobalSettings
  agentEnvResolvers?: CommitMessageAgentEnvironmentResolvers
}

export type SmallModelAnswer =
  | { ok: true; text: string }
  /** `no-agent`: none of these agents can write a text of its own. */
  | { ok: false; reason: 'no-agent' | 'failed'; message: string }

type Question = {
  /** The first of these that can write a text does it. */
  agents: readonly string[]
  instruction: string
  prompt: string
  /** What it makes, for a message about what went wrong. */
  makes: string
}

/** One turn of the user's own agent, without tools and outside the project, so that it reads and changes nothing there. */
export async function askSmallModel(
  { agents, instruction, prompt, makes }: Question,
  { getSettings, agentEnvResolvers }: SmallModelDeps
): Promise<SmallModelAnswer> {
  const settings = getSettings()
  const [able] = agents.flatMap((agent) => {
    const agentId = resolveWorkspaceTextAgent(agent, settings.disabledTuiAgents)
    const model = agentId && resolveSidecarCliModel(agentId, undefined, settings)
    return agentId && model ? [{ agentId, model }] : []
  })
  if (!able) {
    return { ok: false, reason: 'no-agent', message: '' }
  }
  const { agentId, model } = able
  const prepared = await prepareLocalCommitMessageAgentEnv(agentId, agentEnvResolvers)
  if (!prepared.ok) {
    return { ok: false, reason: 'failed', message: prepared.error }
  }
  const thinkingLevel = resolveSidecarLowEffort(agentId, model)
  const command = settings.agentCmdOverrides?.[agentId]?.trim()
  const takesInstruction = agentId === 'claude'
  const result = await runGenerationRequest({
    params: {
      agentId,
      model,
      ...(thinkingLevel ? { thinkingLevel } : {}),
      ...(command ? { agentCommandOverride: command } : {})
    },
    prompt: takesInstruction ? prompt : `${instruction}\n\n${prompt}`,
    ...(takesInstruction ? { systemPrompt: instruction } : {}),
    target: {
      kind: 'local',
      cwd: tmpdir(),
      laneId: `unfold-text:${randomUUID()}`,
      ...(prepared.env ? { env: prepared.env } : {})
    },
    // The one text task that runs an agent without any of its tools.
    operation: 'prompt-suggestion',
    spawnAgent: spawnSourceControlAgent
  })
  return result.success
    ? { ok: true, text: result.rawOutput }
    : { ok: false, reason: 'failed', message: result.error.replace('prompt suggestion', makes) }
}

/** The JSON object in an answer, or null when there is none in it. */
export function jsonIn(answer: string): unknown {
  try {
    const value: unknown = JSON.parse(
      answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)
    )
    return value
  } catch {
    return null
  }
}
