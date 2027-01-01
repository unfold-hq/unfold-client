import { z } from 'zod'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import {
  claudeModelVersion,
  compareVersions,
  namesRelease
} from '#shared/agent-session/options/model-catalog/legacy-agent-models'
import { compareAppVersions } from '#shared/app-lifecycle/identity/app-version'
import type {
  AGENT_CLI_MODEL_REQUIREMENT_AGENTS,
  AgentCliModelRequirement,
  AgentCliUpdateAgent
} from '#shared/agent-launch/installation/agent-cli-update'
import bundled from './agent-cli-model-requirements.json'

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

const versionSchema = lazyZodSchema(() => z.string().regex(/^\d+\.\d+\.\d+$/))

// Released apps ask for `minVersion`; this app reads the maker's own `runsFrom`, null when there is none,
// and `listedFrom`, the first CLI that lists the model by itself.
const modelSchema = lazyZodSchema(() =>
  z.object({
    agent: z.string(),
    id: z.string().regex(/^[A-Za-z0-9._-]{1,128}$/),
    name: z.string().regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]{1,100}$/u),
    runsFrom: versionSchema.nullable(),
    listedFrom: versionSchema.optional(),
    family: z.string().default(''),
    section: z.string().optional(),
    efforts: z
      .array(z.unknown())
      .transform((levels) => EFFORTS.filter((level) => levels.includes(level)))
      .optional()
      .catch(undefined)
  })
)
export type PublishedModel = z.infer<typeof modelSchema> & { version: number[] }
export type AgentCliModelRequirementList = {
  models: PublishedModel[]
  newestFirst: PublishedModel[]
  /** The highest version any listed model needs. */
  needs: Record<(typeof AGENT_CLI_MODEL_REQUIREMENT_AGENTS)[number], string>
  signature: string
  /** Always `toISOString()`'s form, so text order is time order; empty without such a date. */
  updatedAt: string
}

/** Only rows that can add a Claude model or ask for a version; a file without one is refused. */
function parseList(value: unknown): AgentCliModelRequirementList {
  const { updatedAt, models: rows } = z
    .object({ updatedAt: z.iso.datetime({ precision: 3 }).catch(''), models: z.array(z.unknown()) })
    .parse(value)
  const models = rows.flatMap((row) => {
    const model = modelSchema.safeParse(row).data
    const claude = model?.agent === 'claude' ? claudeModelVersion(model.id) : null
    const usable = claude
      ? claude.family === model?.family &&
        namesRelease(model.name, `${claude.family} ${claude.version.join('.').replace(/\.0$/, '')}`)
      : model?.agent === 'codex' && model.runsFrom
    return model && usable ? [{ ...model, version: claude?.version ?? [] }] : []
  })
  if (models.length === 0) {
    throw new Error('model list has no usable row')
  }
  const highest = (agent: string) =>
    models
      .map((row) => (row.agent === agent && row.runsFrom) || '0.0.0')
      .reduce((a, b) => (compareAppVersions(a, b) < 0 ? b : a))
  return {
    models,
    needs: { claude: highest('claude'), codex: highest('codex') },
    newestFirst: models.toSorted((a, b) => compareVersions(b.version, a.version)),
    signature: JSON.stringify(models, (key, value) => (key === 'version' ? undefined : value)),
    updatedAt
  }
}

const BUNDLED_LIST = parseList(bundled)

export const settledModelRequirements = async (): Promise<AgentCliModelRequirementList> =>
  BUNDLED_LIST

export const knownModelRequirements = (): AgentCliModelRequirementList => BUNDLED_LIST

export function refreshModelRequirementsInBackground(): void {}

async function currentList(): Promise<AgentCliModelRequirementList> {
  return BUNDLED_LIST
}

export async function refreshModelRequirementsOnDemand(): Promise<{
  list: AgentCliModelRequirementList
  changed: boolean
}> {
  return { list: BUNDLED_LIST, changed: false }
}

export const splitModelsNeedingCliUpdate = (
  list: AgentCliModelRequirementList,
  agent: AgentCliUpdateAgent,
  installed: string,
  latest: string
): { reachable: AgentCliModelRequirement[]; channelLagged: AgentCliModelRequirement[] } => {
  const reachable: AgentCliModelRequirement[] = []
  const channelLagged: AgentCliModelRequirement[] = []
  for (const { agent: a, id, name, runsFrom: minVersion } of list.models) {
    if (a === agent && minVersion && compareAppVersions(installed, minVersion) < 0) {
      ;(compareAppVersions(latest, minVersion) >= 0 ? reachable : channelLagged).push({
        id,
        name,
        minVersion
      })
    }
  }
  return { reachable, channelLagged }
}

export const readSplitModelsNeedingCliUpdate = async (
  agent: AgentCliUpdateAgent,
  installed: string,
  latest: string,
  list?: AgentCliModelRequirementList
) => splitModelsNeedingCliUpdate(list ?? (await currentList()), agent, installed, latest)
